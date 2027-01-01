import crypto from 'crypto';

const ALLOWED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const expectedPass = process.env.ADMIN_PASSCODE;
  if (expectedPass) {
    const validToken = crypto
      .createHash('sha256')
      .update(`nml-admin:${expectedPass}`)
      .digest('hex');
    const authHeader = req.headers['x-admin-token'] || req.headers['x-admin-key'];
    if (authHeader !== validToken && authHeader !== expectedPass) {
      return res.status(401).json({ error: 'Your admin session expired. Please unlock the Admin Panel again.' });
    }
  }

  const { filename, contentBase64, mimeType } = req.body || {};
  if (!filename || !contentBase64) {
    return res.status(400).json({ error: 'Missing image file data.' });
  }

  const ext = String(filename).split('.').pop().toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) || (mimeType && !/^image\/(png|jpeg|webp)$/i.test(mimeType))) {
    return res.status(400).json({ error: 'Only PNG, JPG, JPEG, or WebP images are allowed.' });
  }

  const approxBytes = Math.ceil((contentBase64.length * 3) / 4);
  if (approxBytes > MAX_BYTES) {
    return res.status(413).json({ error: 'Image is too large. Maximum allowed size is 5 MB.' });
  }

  const repo = (process.env.GITHUB_REPO || 'ahteshamneet-gif/Neet-mcq').trim();
  const branch = (process.env.GITHUB_BRANCH || 'main').trim();
  const folder = (process.env.GITHUB_FOLDER || 'neet-images').trim().replace(/^\/+|\/+$/g, '');
  const token = (process.env.GITHUB_PAT || '').trim();

  if (!token) {
    return res.status(500).json({
      error: 'GITHUB_PAT is missing in Vercel Environment Variables. Add it and Redeploy, or use "Upload to Supabase" instead.'
    });
  }

  const baseName = String(filename)
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 40) || 'diagram';
  const uniqueId = crypto.randomBytes(4).toString('hex');
  const uniqueName = `${Date.now()}_${uniqueId}_${baseName}.${ext}`;
  const path = `${folder}/${uniqueName}`;
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${path}`;

  try {
    const ghRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: `Upload ${uniqueName} via Neet Micro Learning Admin`,
        content: contentBase64,
        branch
      })
    });

    const data = await ghRes.json().catch(() => ({}));
    if (!ghRes.ok) {
      const msg = (data.message || '').toLowerCase();
      let friendly = data.message || `GitHub upload failed (HTTP ${ghRes.status}).`;
      if (msg.includes('resource not accessible by personal access token')) {
        friendly = 'GitHub token lacks write permission. In GitHub token settings, select repository "' + repo + '" and set Contents permission to "Read and write", then update GITHUB_PAT in Vercel and Redeploy.';
      } else if (ghRes.status === 401 || msg.includes('bad credentials')) {
        friendly = 'GitHub token is invalid or expired. Generate a new token, update GITHUB_PAT in Vercel, and Redeploy.';
      } else if (ghRes.status === 404) {
        friendly = `Repository "${repo}" or branch "${branch}" was not found (or token cannot see it). Check GITHUB_REPO and GITHUB_BRANCH in Vercel.`;
      }
      return res.status(ghRes.status).json({ error: friendly });
    }

    const rawUrl = `https://raw.githubusercontent.com/${repo}/${branch}/${path}`;
    return res.status(200).json({ url: rawUrl, path, filename: uniqueName });
  } catch (err) {
    return res.status(500).json({ error: 'Network error while uploading to GitHub: ' + (err.message || 'Unknown error') });
  }
}
