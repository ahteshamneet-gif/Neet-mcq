// api/admin-auth.js
import crypto from 'crypto';

export default function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const expected = process.env.ADMIN_PASSCODE;
  if (!expected) {
    return res.status(500).json({ error: 'ADMIN_PASSCODE is not set in Vercel Environment Variables.' });
  }
  const { passcode } = req.body || {};
  if (!passcode || passcode !== expected) {
    return res.status(401).json({ error: 'Invalid admin passcode. Access denied.' });
  }
  // Return a deterministic session token signed with the passcode
  const token = crypto.createHash('sha256').update(`nml-admin:${expected}`).digest('hex');
  return res.status(200).json({ ok: true, token });
}
