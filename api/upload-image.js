// api/upload-image.js (Vercel Serverless Function)
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Optional: Verify admin passcode from header
  if (req.headers['x-admin-key'] !== process.env.ADMIN_PASSCODE) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { filename, contentBase64 } = req.body;
  const repo = process.env.GITHUB_REPO; // e.g. ahteshamneet-gif/Neet-mcq
  const branch = process.env.GITHUB_BRANCH || 'main';
  const token = process.env.GITHUB_PAT; // Hidden securely in Vercel!

  const url = `https://api.github.com/repos/${repo}/contents/neet-images/${filename}`;

  const ghRes = await fetch(url, {
    method: 'PUT',
    headers: {
      'Authorization': `token ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: `Upload ${filename} via Neet Micro Learning Admin`,
      content: contentBase64,
      branch,
    }),
  });

  const data = await ghRes.json();
  if (!ghRes.ok) return res.status(ghRes.status).json(data);

  const rawUrl = `https://raw.githubusercontent.com/${repo}/${branch}/neet-images/${filename}`;
  return res.status(200).json({ url: rawUrl });
}
