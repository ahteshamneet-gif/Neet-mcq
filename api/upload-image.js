export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const expectedKey = process.env.ADMIN_PASSCODE;
    if (expectedKey && req.headers['x-admin-key'] !== expectedKey) {
      return res.status(401).json({ error: 'Invalid Admin Passcode' });
    }

    const { filename, contentBase64 } = req.body || {};
    if (!filename || !contentBase64) {
      return res.status(400).json({ error: 'filename and contentBase64 are required' });
    }

    const repo = process.env.GITHUB_REPO || 'ahteshamneet-gif/Neet-mcq';
    const branch = process.env.GITHUB_BRANCH || 'main';
    const folder = process.env.GITHUB_FOLDER || 'neet-images';
    const token = process.env.GITHUB_PAT;

    if (!token) {
      return res.status(500).json({ error: 'GITHUB_PAT is missing in Vercel Environment Variables' });
    }

    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${folder}/${Date.now()}_${safeName}`;
    const apiUrl = `https://api.github.com/repos/${repo}/contents/${path}`;

    const ghRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: `Upload ${safeName} via Neet Micro Learning Admin`,
        content: contentBase64,
        branch: branch
      })
    });

    const data = await ghRes.json();
    if (!ghRes.ok) {
      return res.status(ghRes.status).json({ error: data.message || 'GitHub upload failed' });
    }

    const rawUrl = `https://raw.githubusercontent.com/${repo}/${branch}/${path}`;
    return res.status(200).json({ url: rawUrl, path: path });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
}
