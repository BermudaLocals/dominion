/**
 * DOMINION BULK LOADER
 * Upgraded Moltbook: Streams agent keys to SwarmNet in 5,000-unit batches
 * Non-blocking, background process with live status tracking
 */
const axios = require('axios');
const db = require('../db');

let state = {
  running: false,
  started_at: null,
  stopped_at: null,
  total_agents: 0,
  processed: 0,
  failed: 0,
  batches_sent: 0,
  last_batch_at: null,
  last_error: null,
  cycle: 0
};

async function loadAgents(agents, batchSize = 5000, swarmnetUrl) {
  if (state.running) { console.log('[DOMINION] Loader already running'); return; }
  state = { running: true, started_at: new Date().toISOString(), stopped_at: null,
            total_agents: agents.length, processed: 0, failed: 0,
            batches_sent: 0, last_batch_at: null, last_error: null, cycle: 0 };
  db.memStore.swarmStats.active_since = state.started_at;
  console.log(`[DOMINION] Starting bulk load: ${agents.length} agents → batches of ${batchSize}`);
  await db.logActivity('LOADER_START', `${agents.length} agents queued in batches of ${batchSize}`);

  while (state.running) {
    state.cycle++;
    console.log(`[DOMINION] Cycle ${state.cycle} — processing ${agents.length} agents`);
    let i = 0;
    while (i < agents.length && state.running) {
      const batch = agents.slice(i, i + batchSize);
      await sendBatch(batch, swarmnetUrl);
      i += batchSize;
      if (state.running && i < agents.length) {
        await sleep(2000); // brief pause between batches
      }
    }
    if (!state.running) break;
    console.log(`[DOMINION] Cycle ${state.cycle} complete. Cooling down 300s...`);
    await db.logActivity('LOADER_CYCLE', `Cycle ${state.cycle} done. ${state.processed} processed, ${state.failed} failed`);
    await sleep(300000); // 5 min between cycles
  }
  state.stopped_at = new Date().toISOString();
  await db.logActivity('LOADER_STOP', `Stopped after ${state.cycle} cycles`);
  console.log('[DOMINION] Loader stopped');
}

async function sendBatch(batch, swarmnetUrl) {
  const url = `${swarmnetUrl}/api/agents/bulk-load`;
  try {
    await axios.post(url, batch, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 30000
    });
    state.processed += batch.length;
    state.batches_sent++;
    state.last_batch_at = new Date().toISOString();
    db.memStore.swarmStats.total_sent += batch.length;
    db.memStore.swarmStats.total_batches++;
    console.log(`[DOMINION] ⚡ Batch sent: ${batch.length} agents | Total: ${state.processed}`);
  } catch(e) {
    state.failed += batch.length;
    state.last_error = e.message;
    console.warn(`[DOMINION] ⚠️  Batch failed: ${e.message}. Cooling 60s...`);
    await sleep(60000);
  }
}

function stop() { state.running = false; }
function getStatus() { return { ...state }; }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

module.exports = { loadAgents, stop, getStatus };
