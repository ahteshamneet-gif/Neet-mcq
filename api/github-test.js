import crypto from 'crypto';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  // Verify admin session if ADMIN_PASSCODE is configured
  const expectedPass = process.env.ADMIN_PASSCODE;
  if (expectedPass) {
    const validToken = crypto
      .createHash('sha256')
      .update(`nml-admin:${expectedPass}`)
      .digest('hex');
    const authHeader = req.headers['x-admin-token'] || req.headers['x-admin-key'];
    if (authHeader !== validToken && authHeader !== expectedPass) {
      return res.status(401).json({ error: 'Unauthorized admin session. Unlock Admin Panel first.' });
    }
  }

  const token = (process.env.GITHUB_PAT || '').trim();
  const repo = (process.env.GITHUB_REPO || 'ahteshamneet-gif/Neet-mcq').trim();
  const folder = (process.env.GITHUB_FOLDER || 'images').trim().replace(/^\/+|\/+$/g, '') || 'images';

  const report = {
    tokenSet: Boolean(token),
    tokenLength: token.length,
    tokenPrefix: token ? token.slice(0, 7) + '...' : 'none',
    targetRepo: repo,
    targetFolder: folder,
    accountLogin: null,
    userStatus: null,
    oauthScopes: null,
    repoVisible: false,
    repoStatus: null,
    defaultBranch: null,
    permissions: null,
    acceptedGithubPermissions: null,
    writeTest: 'NOT_RUN',
    writeStatus: null,
    writeError: null,
    deleteTest: 'NOT_RUN',
    summary: ''
  };

  if (!token) {
    report.summary = 'Token set: No (length 0) | Add GITHUB_PAT in Vercel Environment Variables and Redeploy.';
    return res.status(200).json(report);
  }

  const ghHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  // 1. Check GET /user
  try {
    const userRes = await fetch('https://api.github.com/user', { headers: ghHeaders });
    report.userStatus = userRes.status;
    report.oauthScopes = userRes.headers.get('x-oauth-scopes') || null;
    const userData = await userRes.json().catch(() => ({}));
    if (userRes.ok) {
      report.accountLogin = userData.login || 'unknown';
    } else {
      report.accountLogin = `ERROR ${userRes.status}: ${userData.message || 'Unknown'}`;
    }
  } catch (e) {
    report.accountLogin = `NETWORK ERROR: ${e.message}`;
  }

  // 2. Check GET /repos/<owner>/<repo>
  try {
    const repoRes = await fetch(`https://api.github.com/repos/${repo}`, { headers: ghHeaders });
    report.repoStatus = repoRes.status;
    report.acceptedGithubPermissions = repoRes.headers.get('x-accepted-github-permissions') || null;
    const repoData = await repoRes.json().catch(() => ({}));
    if (repoRes.ok) {
      report.repoVisible = true;
      report.defaultBranch = repoData.default_branch || 'main';
      report.permissions = repoData.permissions || null;
    } else {
      report.repoVisible = false;
      report.writeError = `Repo check failed (${repoRes.status}): ${repoData.message || 'Unknown'}`;
    }
  } catch (e) {
    report.writeError = `Repo network error: ${e.message}`;
  }

  // 3. Real write test: create then delete tiny file in <folder>/.token-test-<timestamp>.txt
  const testBranch = (process.env.GITHUB_BRANCH || report.defaultBranch || 'main').trim();
  const testFilename = `.token-test-${Date.now()}.txt`;
  const testPath = `${folder}/${testFilename}`;
  const testUrl = `https://api.github.com/repos/${repo}/contents/${testPath}`;
  const testContent = Buffer.from(`Neet Micro Learning token write test at ${new Date().toISOString()}`).toString('base64');

  if (report.repoVisible) {
    try {
      const putRes = await fetch(testUrl, {
        method: 'PUT',
        headers: { ...ghHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Token write test: ${testFilename}`,
          content: testContent,
          branch: testBranch
        })
      });
      report.writeStatus = putRes.status;
      if (!report.acceptedGithubPermissions) {
        report.acceptedGithubPermissions = putRes.headers.get('x-accepted-github-permissions') || null;
      }
      const putData = await putRes.json().catch(() => ({}));
      if (putRes.ok) {
        report.writeTest = 'PASS';
        const sha = putData.content && putData.content.sha;
        // Clean up immediately
        if (sha) {
          const delRes = await fetch(testUrl, {
            method: 'DELETE',
            headers: { ...ghHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: `Cleanup token test: ${testFilename}`,
              sha,
              branch: testBranch
            })
          });
          report.deleteTest = delRes.ok ? 'PASS' : `FAILED ${delRes.status}`;
        }
      } else {
        report.writeTest = `FAILED ${putRes.status}`;
        report.writeError = putData.message || 'Unknown GitHub error';
      }
    } catch (e) {
      report.writeTest = 'FAILED NETWORK';
      report.writeError = e.message;
    }
  } else {
    report.writeTest = 'SKIPPED (repo not visible)';
  }

  const pushPerm = report.permissions ? (report.permissions.push ? 'Yes' : 'No') : 'Unknown';
  report.summary = [
    `Token set: ${report.tokenSet ? `Yes (len ${report.tokenLength})` : 'No'}`,
    `Account: ${report.accountLogin || 'Unknown'}`,
    `Repo visible: ${report.repoVisible ? 'Yes' : `No (${report.repoStatus})`}`,
    `Branch: ${testBranch}`,
    `Push permission: ${pushPerm}`,
    `Write test: ${report.writeTest}${report.writeError ? ` - ${report.writeError}` : ''}`,
    report.deleteTest !== 'NOT_RUN' ? `Delete cleanup: ${report.deleteTest}` : ''
  ].filter(Boolean).join(' | ');

  return res.status(200).json(report);
}
