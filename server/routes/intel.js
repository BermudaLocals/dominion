const router = require('express').Router();
const { requireSovereign } = require('./auth');
const db = require('../db');

// GET /api/intel — list all discovered strategies
router.get('/', requireSovereign, async (req, res) => {
  const { status, limit = 50 } = req.query;
  const rows = await db.getStrategies(status, parseInt(limit));
  res.json({ count: rows.length, strategies: rows });
});

// GET /api/intel/:id — get single strategy
router.get('/:id', requireSovereign, async (req, res) => {
  const row = await db.getStrategyById(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(row);
});

// POST /api/intel/activate/:id — sovereign activates a strategy
router.post('/activate/:id', requireSovereign, async (req, res) => {
  const updated = await db.updateStrategyStatus(req.params.id, 'active');
  res.json({ message: 'Strategy ACTIVATED', strategy: updated });
});

// POST /api/intel/retire/:id — retire a strategy
router.post('/retire/:id', requireSovereign, async (req, res) => {
  const updated = await db.updateStrategyStatus(req.params.id, 'retired');
  res.json({ message: 'Strategy retired', strategy: updated });
});

// POST /api/intel/inject — manually inject a strategy
router.post('/inject', requireSovereign, async (req, res) => {
  const { name, source_url, description, category, roi_estimate, entry_barrier, agents_needed } = req.body;
  const row = await db.insertStrategy({
    name, source_url, description, category,
    roi_estimate: roi_estimate || 'Unknown',
    entry_barrier: entry_barrier || 'Low',
    agents_needed: agents_needed || 1,
    status: 'pending', discovered_by: 'sovereign'
  });
  res.json({ message: 'Strategy injected', strategy: row });
});

// GET /api/intel/stats/summary — dashboard stats
router.get('/stats/summary', requireSovereign, async (req, res) => {
  const stats = await db.getStats();
  res.json(stats);
});

module.exports = router;
