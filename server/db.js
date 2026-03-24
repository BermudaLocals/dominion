const { Pool } = require('pg');

// In-memory fallback when no DB configured
let memStore = { strategies: [], logs: [], swarmStats: { total_sent: 0, total_batches: 0, active_since: null } };
let pool = null;

if (process.env.DATABASE_URL) {
  pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  pool.query(`
    CREATE TABLE IF NOT EXISTS strategies (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      source_url TEXT,
      description TEXT,
      category TEXT DEFAULT 'general',
      roi_estimate TEXT,
      entry_barrier TEXT DEFAULT 'Low',
      agents_needed INTEGER DEFAULT 1,
      status TEXT DEFAULT 'pending',
      discovered_by TEXT DEFAULT 'scout',
      income_generated FLOAT DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS activity_log (
      id SERIAL PRIMARY KEY,
      event TEXT,
      detail TEXT,
      ts TIMESTAMPTZ DEFAULT NOW()
    );
  `).catch(e => console.warn('[DB] Table init error:', e.message));
}

async function getStrategies(status, limit = 50) {
  if (pool) {
    const q = status
      ? 'SELECT * FROM strategies WHERE status=$1 ORDER BY created_at DESC LIMIT $2'
      : 'SELECT * FROM strategies ORDER BY created_at DESC LIMIT $1';
    const params = status ? [status, limit] : [limit];
    const r = await pool.query(q, params);
    return r.rows;
  }
  let rows = memStore.strategies;
  if (status) rows = rows.filter(s => s.status === status);
  return rows.slice(0, limit);
}

async function getStrategyById(id) {
  if (pool) {
    const r = await pool.query('SELECT * FROM strategies WHERE id=$1', [id]);
    return r.rows[0] || null;
  }
  return memStore.strategies.find(s => s.id == id) || null;
}

async function insertStrategy(data) {
  if (pool) {
    const r = await pool.query(
      `INSERT INTO strategies (name,source_url,description,category,roi_estimate,entry_barrier,agents_needed,status,discovered_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [data.name,data.source_url,data.description,data.category,data.roi_estimate,data.entry_barrier,data.agents_needed,data.status,data.discovered_by]
    );
    return r.rows[0];
  }
  const row = { id: Date.now(), ...data, income_generated: 0, created_at: new Date().toISOString() };
  memStore.strategies.push(row);
  return row;
}

async function updateStrategyStatus(id, status) {
  if (pool) {
    const r = await pool.query('UPDATE strategies SET status=$1, updated_at=NOW() WHERE id=$2 RETURNING *', [status, id]);
    return r.rows[0];
  }
  const s = memStore.strategies.find(s => s.id == id);
  if (s) s.status = status;
  return s;
}

async function logActivity(event, detail) {
  if (pool) {
    await pool.query('INSERT INTO activity_log (event,detail) VALUES ($1,$2)', [event, detail]).catch(() => {});
  } else {
    memStore.logs.unshift({ event, detail, ts: new Date().toISOString() });
    if (memStore.logs.length > 200) memStore.logs.length = 200;
  }
}

async function getRecentLogs(limit = 30) {
  if (pool) {
    const r = await pool.query('SELECT * FROM activity_log ORDER BY ts DESC LIMIT $1', [limit]);
    return r.rows;
  }
  return memStore.logs.slice(0, limit);
}

async function getStats() {
  const strategies = await getStrategies(null, 1000);
  const byStatus = strategies.reduce((acc, s) => { acc[s.status] = (acc[s.status]||0)+1; return acc; }, {});
  const logs = await getRecentLogs(5);
  return {
    total_strategies: strategies.length,
    pending: byStatus.pending || 0,
    active: byStatus.active || 0,
    deployed: byStatus.deployed || 0,
    retired: byStatus.retired || 0,
    swarm: memStore.swarmStats,
    recent_activity: logs
  };
}

module.exports = { getStrategies, getStrategyById, insertStrategy, updateStrategyStatus, logActivity, getRecentLogs, getStats, memStore };
