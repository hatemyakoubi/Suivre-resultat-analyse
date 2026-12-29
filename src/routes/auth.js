const express = require('express');
const router = express.Router();

const CREDENTIALS = {
  user: { password: 'user', role: 'user', displayName: 'Patient' },
  admin: { password: 'admin', role: 'admin', displayName: 'Administrateur' }
};

router.post('/auth/login', (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  const account = CREDENTIALS[username];
  if (!account || account.password !== password) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  res.json({
    username,
    role: account.role,
    displayName: account.displayName
  });
});

module.exports = router;
