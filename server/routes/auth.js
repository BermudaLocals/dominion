const router = require('express').Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// SOVEREIGN GATE: Only ONE operator can enter.
// Password is hashed at startup from SOVEREIGN_PASSWORD env var.
const SOVEREIGN_ID = process.env.SOVEREIGN_ID || 'sovereign';
const SOVEREIGN_HASH = bcrypt.hashSync(process.env.SOVEREIGN_PASSWORD || 'empire2026', 10);
const JWT_SECRET = process.env.JWT_SECRET || 'dominion-empire-secret-key-2026';

// Middleware: verify sovereign token
const requireSovereign = (req, res, next) => {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Sovereign access required' });
  try {
    const payload = jwt.verify(auth.slice(7), JWT_SECRET);
    if (payload.role !== 'sovereign') return res.status(403).json({ error: 'Not sovereign' });
    req.sovereign = payload;
    next();
  } catch(e) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// POST /api/auth/login — sovereign only
router.post('/login', async (req, res) => {
  const { id, password } = req.body;
  if (id !== SOVEREIGN_ID) return res.status(403).json({ error: 'Unknown operator' });
  const valid = await bcrypt.compare(password, SOVEREIGN_HASH);
  if (!valid) return res.status(403).json({ error: 'Access denied' });
  const token = jwt.sign({ id, role: 'sovereign', ts: Date.now() }, JWT_SECRET, { expiresIn: '12h' });
  res.json({ token, expires_in: '12h', role: 'sovereign' });
});

// GET /api/auth/verify
router.get('/verify', requireSovereign, (req, res) => {
  res.json({ valid: true, operator: req.sovereign.id, role: 'sovereign' });
});

module.exports = router;
module.exports.requireSovereign = requireSovereign;
