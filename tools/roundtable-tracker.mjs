// Node entry for the shared tracker rules.
// The implementation lives in tools/roundtable/tracker-rules.js so the page,
// server, workbook export, and API history summaries all use the same code.
import rules from './roundtable/tracker-rules.js';

export const {
  MAX_TRACKER_DAYS, MAX_TRACKER_NOTES, round2, positiveNumber, isValidDateKey,
  normalizeTrackerEntry, entryHasData, totalsOf, summarizeHistory, combineTrackers
} = rules;
