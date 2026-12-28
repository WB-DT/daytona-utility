// Canonical tracker data rules for the round table.
// One source for the browser page, the local server, the workbook export, and
// API history summaries. Pure functions only: no file system and no DOM.
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RoundTableTracker = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_TRACKER_DAYS = 2000;
  const MAX_TRACKER_NOTES = 2000;

  function round2(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(number * 100) / 100 : 0;
  }

  function positiveNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
  }

  function isValidDateKey(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    if (!match) return false;
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.getUTCFullYear() === Number(match[1])
      && date.getUTCMonth() === Number(match[2]) - 1
      && date.getUTCDate() === Number(match[3]);
  }

  // Normalize one tracker day. Values are nonnegative; counts are integers;
  // hours and savings keep two decimals; notes use LF line endings.
  function normalizeTrackerEntry(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    return {
      work: Math.round(positiveNumber(source.work)),
      bugFixes: Math.round(positiveNumber(source.bugFixes)),
      aiIntegrations: Math.round(positiveNumber(source.aiIntegrations)),
      checks: Math.round(positiveNumber(source.checks)),
      hoursSaved: round2(positiveNumber(source.hoursSaved)),
      costSavings: round2(positiveNumber(source.costSavings)),
      notes: typeof source.notes === 'string' ? source.notes.replace(/\r\n?/g, '\n').trim() : '',
      source: ['count-derived', 'log-derived', 'kept', 'documented'].includes(source.source) ? source.source : ''
    };
  }

  function entryHasData(entry) {
    const source = entry || {};
    return Boolean(
      source.work || source.bugFixes || source.aiIntegrations || source.checks
      || source.hoursSaved || source.costSavings
      || (typeof source.notes === 'string' && source.notes.trim())
    );
  }

  function totalsOf(entries) {
    const totals = {
      work: 0, bugFixes: 0, aiIntegrations: 0, checks: 0,
      hoursSaved: 0, costSavings: 0, daysLogged: 0, activity: 0
    };
    for (const entry of Array.isArray(entries) ? entries : []) {
      const value = normalizeTrackerEntry(entry);
      totals.work += value.work;
      totals.bugFixes += value.bugFixes;
      totals.aiIntegrations += value.aiIntegrations;
      totals.checks += value.checks;
      totals.hoursSaved += value.hoursSaved;
      totals.costSavings += value.costSavings;
      if (entryHasData(value)) totals.daysLogged += 1;
    }
    totals.hoursSaved = round2(totals.hoursSaved);
    totals.costSavings = round2(totals.costSavings);
    totals.activity = totals.work + totals.bugFixes + totals.aiIntegrations + totals.checks;
    return totals;
  }

  // Full-history summary for one app. The UI and the API both read this shape,
  // so the Stats by app table does not need a second aggregation path.
  function summarizeHistory(tracker) {
    const days = tracker && tracker.days && typeof tracker.days === 'object' && !Array.isArray(tracker.days)
      ? tracker.days : {};
    const entries = Object.keys(days)
      .filter(isValidDateKey)
      .sort()
      .map(dateKey => ({ dateKey, ...normalizeTrackerEntry(days[dateKey]) }))
      .filter(entryHasData);
    const totals = totalsOf(entries);
    return {
      daysLogged: totals.daysLogged,
      first: entries[0]?.dateKey || null,
      last: entries[entries.length - 1]?.dateKey || null,
      totals
    };
  }

  // Merge sanitized app trackers into one tracker. Notes are labeled per app.
  function combineTrackers(apps) {
    const days = {};
    let updatedAt = null;
    for (const app of Array.isArray(apps) ? apps : []) {
      const tracker = app?.tracker || {};
      if (typeof tracker.updatedAt === 'string' && (!updatedAt || tracker.updatedAt > updatedAt)) updatedAt = tracker.updatedAt;
      const label = app?.name || app?.id || 'Project';
      for (const [date, rawEntry] of Object.entries(tracker.days || {})) {
        if (!isValidDateKey(date) || !rawEntry || typeof rawEntry !== 'object') continue;
        const entry = normalizeTrackerEntry(rawEntry);
        if (!entryHasData(entry)) continue;
        let target = days[date];
        if (!target) {
          target = { work: 0, bugFixes: 0, aiIntegrations: 0, checks: 0, hoursSaved: 0, costSavings: 0, notes: '', updatedAt: null };
          days[date] = target;
        }
        target.work += entry.work;
        target.bugFixes += entry.bugFixes;
        target.aiIntegrations += entry.aiIntegrations;
        target.checks += entry.checks;
        target.hoursSaved += entry.hoursSaved;
        target.costSavings += entry.costSavings;
        if (entry.notes) {
          const line = `${label}: ${entry.notes}`;
          target.notes = target.notes ? `${target.notes}\n\n${line}` : line;
        }
        if (typeof rawEntry.updatedAt === 'string' && (!target.updatedAt || rawEntry.updatedAt > target.updatedAt)) {
          target.updatedAt = rawEntry.updatedAt;
        }
      }
    }
    const sortedDays = {};
    for (const date of Object.keys(days).sort()) {
      const entry = days[date];
      entry.hoursSaved = round2(entry.hoursSaved);
      entry.costSavings = round2(entry.costSavings);
      if (!entry.notes) delete entry.notes;
      if (!entry.updatedAt) delete entry.updatedAt;
      sortedDays[date] = entry;
    }
    return { schema: 1, currency: 'USD', updatedAt, days: sortedDays };
  }

  return {
    MAX_TRACKER_DAYS, MAX_TRACKER_NOTES, round2, positiveNumber, isValidDateKey,
    normalizeTrackerEntry, entryHasData, totalsOf, summarizeHistory, combineTrackers
  };
});
