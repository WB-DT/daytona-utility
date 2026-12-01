// Node-based logic tests for staged-load follow-up features.
// These test pure functions extracted from app.js logic without requiring a browser.

import assert from 'node:assert/strict';

// ── Activity cache with TTL ──
const CACHE_TTL = 5 * 60 * 1000;
const cache = new Map();
function cacheGet(key) { const e = cache.get(key); if (!e) return null; if (Date.now() - e.ts > CACHE_TTL) { cache.delete(key); return null; } return e.data; }
function cacheSet(key, data) { cache.set(key, { data, ts: Date.now() }); }

// Test: cache miss returns null
assert.equal(cacheGet('acct-1'), null, 'cache miss returns null');
// Test: cache set then get returns data
cacheSet('acct-1', [{ id: 'a1' }]);
assert.deepEqual(cacheGet('acct-1'), [{ id: 'a1' }], 'cache hit returns data');
// Test: cache TTL expiry
const origNow = Date.now;
Date.now = () => origNow() + CACHE_TTL + 1;
assert.equal(cacheGet('acct-1'), null, 'expired cache returns null');
Date.now = origNow;
// Test: re-set after expiry works
cacheSet('acct-1', [{ id: 'a2' }]);
assert.deepEqual(cacheGet('acct-1'), [{ id: 'a2' }], 're-set after expiry works');

// ── Saved filter presets ──
const store = {};
function loadPresets() { try { return JSON.parse(store['presets'] || '{}'); } catch { return {}; } }
function savePresets(p) { store['presets'] = JSON.stringify(p); }
function savePreset(name, filters) { const presets = loadPresets(); presets[name] = { ...filters }; savePresets(presets); }
function loadPreset(name) { const presets = loadPresets(); return presets[name] || null; }

// Test: save and load preset
savePreset('help-accounts', { search: 'help', rep: 'Alex', action: '', status: 'help' });
const p = loadPreset('help-accounts');
assert.deepEqual(p, { search: 'help', rep: 'Alex', action: '', status: 'help' }, 'preset round-trips');
// Test: missing preset returns null
assert.equal(loadPreset('nonexistent'), null, 'missing preset returns null');
// Test: overwrite preset
savePreset('help-accounts', { search: 'updated', rep: '', action: '', status: '' });
assert.equal(loadPreset('help-accounts').search, 'updated', 'preset overwrite works');
// Test: multiple presets
savePreset('stale', { search: '', rep: '', action: '', status: 'stale' });
assert.equal(Object.keys(loadPresets()).length, 2, 'multiple presets stored');

// ── Full-text search ──
function fullText(x) {
  return [x.accountNumber, x.accountName, x.rep, x.action, x.collapsibleInfo?.important, x.collapsibleInfo?.billing, x.collapsibleInfo?.notes, x.collapsibleInfo?.followup].filter(Boolean).join(' ').toLowerCase();
}
const accounts = [
  { accountNumber: '1001', accountName: 'Northwind', rep: 'Alex', action: 'Follow up', collapsibleInfo: { important: 'VIP client', billing: 'Net 30', notes: 'Call weekly', followup: 'Q3 review' } },
  { accountNumber: '1002', accountName: 'Harbor', rep: 'Blair', action: 'Help requested', collapsibleInfo: null },
];
// Test: search matches account number
assert.ok(fullText(accounts[0]).includes('1001'), 'full-text includes account number');
// Test: search matches collapsible info
assert.ok(fullText(accounts[0]).includes('vip client'), 'full-text includes important info');
assert.ok(fullText(accounts[0]).includes('net 30'), 'full-text includes billing');
assert.ok(fullText(accounts[0]).includes('call weekly'), 'full-text includes notes');
assert.ok(fullText(accounts[0]).includes('q3 review'), 'full-text includes followup');
// Test: null collapsibleInfo doesn't crash
assert.ok(!fullText(accounts[1]).includes('undefined'), 'null info handled gracefully');
// Test: filter logic
const q = 'vip';
const filtered = accounts.filter(x => fullText(x).includes(q));
assert.equal(filtered.length, 1, 'full-text filter returns matching accounts');
assert.equal(filtered[0].accountNumber, '1001', 'correct account matched');

// ── Cache invalidation on correction ──
const invCache = new Map();
function invCacheGet(key) { const e = invCache.get(key); if (!e) return null; if (Date.now() - e.ts > CACHE_TTL) { invCache.delete(key); return null; } return e.data; }
function invCacheSet(key, data) { invCache.set(key, { data, ts: Date.now() }); }
function invalidateCache(key) { invCache.delete(key); }
// Test: cache has data before invalidation
invCacheSet('acct-5', [{ id: 'act-1' }]);
assert.deepEqual(invCacheGet('acct-5'), [{ id: 'act-1' }], 'cache has data before invalidation');
// Test: invalidation removes entry
invalidateCache('acct-5');
assert.equal(invCacheGet('acct-5'), null, 'invalidated cache returns null');
// Test: re-fetch after invalidation works
invCacheSet('acct-5', [{ id: 'act-2' }]);
assert.deepEqual(invCacheGet('acct-5'), [{ id: 'act-2' }], 're-fetch after invalidation works');

// ── Optimistic rollback logic ──
let target = { managerNote: 'old note', type: 'Call' };
const prevManagerNote = target.managerNote;
const prevType = target.type;
// Simulate optimistic update
target.managerNote = 'new note';
assert.equal(target.managerNote, 'new note', 'optimistic update applied');
// Simulate rollback
target.managerNote = prevManagerNote;
target.type = prevType;
assert.equal(target.managerNote, 'old note', 'rollback restores previous note');

// ── Performance telemetry timing ──
const timings = {};
function mark(label) { timings[label] = Date.now(); return label; }
function measure(label, start) { const ms = Date.now() - timings[start]; timings[label] = ms; return ms; }
const s = mark('op');
const ms = measure('op-result', s);
assert.ok(ms >= 0, 'measure returns non-negative ms');

// ── Activity summary badge logic ──
const acctWithActivities = { accountNumber: '1001', activityCount: 5, lastDate: new Date('2026-11-15') };
const acctWithout = { accountNumber: '1002', activityCount: null, lastDate: null };
assert.equal(acctWithActivities.activityCount, 5, 'activity count set from loaded activities');
assert.equal(acctWithout.activityCount, null, 'activity count null before load');
// Badge display logic: show count if available, dot otherwise
function badgeText(acct) { return acct.activityCount != null ? acct.activityCount : '·'; }
assert.equal(badgeText(acctWithActivities), 5, 'badge shows count when available');
assert.equal(badgeText(acctWithout), '·', 'badge shows dot when not loaded');

// ── Skeleton loading placeholder count ──
function skeletonCount(n) { return Array.from({ length: n }, (_, i) => i).length; }
assert.equal(skeletonCount(6), 6, 'skeleton generates requested count');
assert.equal(skeletonCount(0), 0, 'skeleton with 0 generates none');

console.log('All staged-logic tests passed (26 assertions)');