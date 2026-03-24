require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const cron = require('node-cron');
const app = express();
const PORT = process.env.PORT || 4200;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, '../public')));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/intel', require('./routes/intel'));
app.use('/api/swarm', require('./routes/swarm'));

// Scout agent endpoint (public status, action requires auth)
const scout = require('./agents/scout');
const { requireSovereign } = require('./routes/auth');
const db = require('./db');

app.get('/api/scout/status', requireSovereign, (req, res) => {
  res.json(scout.getState());
});
app.post('/api/scout/run', requireSovereign, (req, res) => {
  res.json({ message: 'Scout sweep initiated' });
  scout.runScout().catch(console.error);
});

// Activity log
app.get('/api/activity', requireSovereign, async (req, res) => {
  const logs = await db.getRecentLogs(50);
  res.json({ logs });
});

// Health check (public)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'DOMINION ONLINE',
    version: '1.0.0',
    codename: 'SOVEREIGN',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()) + 's'
  });
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Cron: Scout runs every 6 hours
cron.schedule('0 */6 * * *', () => {
  console.log('[CRON] Scheduled scout sweep starting...');
  scout.runScout().catch(console.error);
});

app.listen(PORT, () => {
  console.log(`
  ██████╗  ██████╗ ███╗   ███╗██╗███╗   ██╗██╗ ██████╗ ███╗   ██╗
  ██╔══██╗██╔═══██╗████╗ ████║██║████╗  ██║██║██╔═══██╗████╗  ██║
  ██║  ██║██║   ██║██╔████╔██║██║██╔██╗ ██║██║██║   ██║██╔██╗ ██║
  ██║  ██║██║   ██║██║╚██╔╝██║██║██║╚██╗██║██║██║   ██║██║╚██╗██║
  ██████╔╝╚██████╔╝██║ ╚═╝ ██║██║██║ ╚████║██║╚██████╔╝██║ ╚████║
  ╚═════╝  ╚═════╝ ╚═╝     ╚═╝╚═╝╚═╝  ╚═══╝╚═╝ ╚═════╝ ╚═╝  ╚═══╝
  SOVEREIGN INTELLIGENCE HUB v1.0 — Port ${PORT}
  `);
  db.logActivity('BOOT', `DOMINION online on port ${PORT}`);
});
