/**
 * DOMINION SCOUT AGENT
 * Crawls public income opportunity sources and feeds Strategy Vault
 * Runs on cron schedule — no dark web, all public/legal sources
 */
const axios = require('axios');
const cheerio = require('cheerio');
const db = require('../db');

// Public, legal sources to monitor for income opportunities
const SCOUT_TARGETS = [
  { url: 'https://www.producthunt.com/topics/artificial-intelligence', category: 'ai_tools', label: 'Product Hunt AI' },
  { url: 'https://trends.google.com/trending/rss?geo=US', category: 'trending', label: 'Google Trends' },
  { url: 'https://www.reddit.com/r/passive_income/.json?limit=10', category: 'passive_income', label: 'Reddit Passive Income', json: true },
  { url: 'https://www.reddit.com/r/AItools/.json?limit=10', category: 'ai_tools', label: 'Reddit AI Tools', json: true },
  { url: 'https://www.reddit.com/r/entrepreneur/.json?limit=10', category: 'entrepreneurship', label: 'Reddit Entrepreneur', json: true },
  { url: 'https://news.ycombinator.com/rss', category: 'tech', label: 'Hacker News' },
];

let scoutState = { running: false, last_run: null, total_found: 0, errors: 0 };

async function runScout() {
  if (scoutState.running) return;
  scoutState.running = true;
  scoutState.last_run = new Date().toISOString();
  console.log('[SCOUT] Starting intelligence sweep...');
  let found = 0;
  for (const target of SCOUT_TARGETS) {
    try {
      const items = target.json ? await scrapeJSON(target) : await scrapeHTML(target);
      for (const item of items.slice(0, 3)) {
        await db.insertStrategy({
          name: item.title.substring(0, 120),
          source_url: item.url || target.url,
          description: item.description || 'Discovered by Scout Agent',
          category: target.category,
          roi_estimate: 'TBD',
          entry_barrier: 'Low',
          agents_needed: 1,
          status: 'pending',
          discovered_by: `scout:${target.label}`
        });
        found++;
      }
      await sleep(1500);
    } catch(e) {
      scoutState.errors++;
      console.warn(`[SCOUT] ${target.label} failed: ${e.message}`);
    }
  }
  scoutState.total_found += found;
  scoutState.running = false;
  await db.logActivity('SCOUT_SWEEP', `Found ${found} new opportunities`);
  console.log(`[SCOUT] Sweep complete. ${found} new strategies queued.`);
}

async function scrapeJSON(target) {
  const r = await axios.get(target.url, { timeout: 10000, headers: { 'User-Agent': 'Mozilla/5.0' } });
  const posts = r.data?.data?.children || [];
  return posts.map(p => ({
    title: p.data?.title || 'Unknown',
    url: `https://reddit.com${p.data?.permalink || ''}`,
    description: p.data?.selftext?.substring(0, 200) || p.data?.url || ''
  })).filter(p => p.title && p.title !== 'Unknown');
}

async function scrapeHTML(target) {
  const r = await axios.get(target.url, { timeout: 10000, headers: { 'User-Agent': 'Mozilla/5.0' } });
  const $ = cheerio.load(r.data);
  const items = [];
  $('item, article, .post, h2 a, h3 a').each((i, el) => {
    if (i >= 5) return;
    const title = $(el).find('title').text() || $(el).text() || $(el).attr('title') || '';
    const link = $(el).find('link').text() || $(el).attr('href') || '';
    if (title.trim().length > 10) items.push({ title: title.trim(), url: link.trim() });
  });
  return items;
}

function getState() { return { ...scoutState }; }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

module.exports = { runScout, getState };
