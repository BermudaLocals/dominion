const router = require('express').Router();
const { requireSovereign } = require('./auth');
const axios = require('axios');
const db = require('../db');
const bulkLoader = require('../agents/bulkLoader');

const SWARMNET_URL = process.env.SWARMNET_URL || 'https://swarmnet-backend-production.up.railway.app';

// GET /api/swarm/status — ping SwarmNet
router.get('/status', requireSovereign, async (req, res) => {
  try {
    const r = await axios.get(`${SWARMNET_URL}/api/health`, { timeout: 8000 });
    res.json({ online: true, swarmnet: r.data, url: SWARMNET_URL });
  } catch(e) {
    res.json({ online: false, error: e.message, url: SWARMNET_URL });
  }
});

// POST /api/swarm/bulk-load — start bulk agent sync to SwarmNet
router.post('/bulk-load', requireSovereign, async (req, res) => {
  const { agents, batch_size = 5000 } = req.body;
  if (!agents || !Array.isArray(agents)) return res.status(400).json({ error: 'agents array required' });
  res.json({ message: 'Bulk load initiated', total: agents.length, batch_size });
  // Run async in background
  bulkLoader.loadAgents(agents, parseInt(batch_size), SWARMNET_URL).catch(console.error);
});

// POST /api/swarm/deploy-strategy — deploy SwarmNet workers for a strategy
router.post('/deploy-strategy', requireSovereign, async (req, res) => {
  const { strategy_id, worker_count = 100 } = req.body;
  const strategy = await db.getStrategyById(strategy_id);
  if (!strategy) return res.status(404).json({ error: 'Strategy not found' });
  try {
    const r = await axios.post(`${SWARMNET_URL}/api/commands`, {
      type: 'DEPLOY_STRATEGY',
      strategy_name: strategy.name,
      worker_count,
      payload: strategy
    }, { timeout: 15000 });
    await db.updateStrategyStatus(strategy_id, 'deployed');
    res.json({ message: 'Workers deployed', workers: worker_count, swarmnet_response: r.data });
  } catch(e) {
    res.status(502).json({ error: 'SwarmNet unreachable', detail: e.message });
  }
});

// GET /api/swarm/loader/status — bulk loader live status
router.get('/loader/status', requireSovereign, (req, res) => {
  res.json(bulkLoader.getStatus());
});

// POST /api/swarm/loader/stop — stop bulk loader
router.post('/loader/stop', requireSovereign, (req, res) => {
  bulkLoader.stop();
  res.json({ message: 'Bulk loader stopped' });
});

module.exports = router;
