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
  const folder = (process.env.GITHUB_FOLDER || 'images').trim().replace(/^\/+|\/+$/g, '') || 'images';
  const token = (process.env.GITHUB_PAT || '').trim();

  if (!token) {
    return res.status(500).json({
      error: 'HTTP 500: GITHUB_PAT is not set in Vercel Environment Variables.'
    });
  }

  const ghHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  // Detect repo's real default branch (fallback to GITHUB_BRANCH env or 'main')
  let branch = (process.env.GITHUB_BRANCH || '').trim();
  if (!branch) {
    try {
      const repoRes = await fetch(`https://api.github.com/repos/${repo}`, { headers: ghHeaders });
      if (repoRes.ok) {
        const repoData = await repoRes.json().catch(() => ({}));
        branch = repoData.default_branch || 'main';
      } else {
        branch = 'main';
      }
    } catch (_) {
      branch = 'main';
    }
  }

  const baseName = String(filename)
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 40) || 'diagram';
  const uniqueId = crypto.randomBytes(6).toString('hex');
  const uniqueName = `${Date.now()}_${uniqueId}_${baseName}.${ext}`;
  const path = `${folder}/${uniqueName}`;
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${path}`;

  try {
    const ghRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: {
        ...ghHeaders,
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
      const rawMsg = data.message || 'Unknown GitHub API error';
      return res.status(ghRes.status).json({
        error: `GitHub HTTP ${ghRes.status}: ${rawMsg}`,
        status: ghRes.status,
        githubMessage: rawMsg,
        repo,
        branch,
        path
      });
    }

    const rawUrl = `https://raw.githubusercontent.com/${repo}/${branch}/${path}`;
    return res.status(200).json({ url: rawUrl, path, branch, filename: uniqueName });
  } catch (err) {
    return res.status(500).json({ error: `Network error uploading to GitHub: ${err.message || 'Unknown'}` });
  }
}
