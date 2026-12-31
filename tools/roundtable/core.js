// Core constants, shared state, DOM references, and pure formatting helpers.
// No rendering or network calls live here.
(function (RT) {
  'use strict';

  const AGENTS = [
    { id: 'newbie', name: 'Newbie', role: 'First-time user' },
    { id: 'power', name: 'Power', role: 'Keyboard and speed' },
    { id: 'chaos', name: 'Chaos', role: 'Edge cases' },
    { id: 'a11y', name: 'A11y', role: 'Accessibility' },
    { id: 'mobile', name: 'Mobile', role: 'Phone and touch' },
    { id: 'debug', name: 'Debug', role: 'Tracing and checks' }
  ];
  const AGENT_BY_ID = new Map(AGENTS.map(agent => [agent.id, agent]));
  const API_BASE = location.protocol === 'file:' ? 'http://127.0.0.1:4417' : '';
  const PUBLISHED_BRANCH = 'roundtable-updates';
  const GITHUB_PAGES = /github\.io$/i.test(location.hostname || '');
  const PUBLISHED_POLL_MS = 45000;
  const SNAPSHOT_STALE_MS = 15 * 60 * 1000;
  // Online snapshots live on the roundtable-updates branch, not on main.
  function publishedUrl(path) {
    const clean = String(path || '').replace(/^\/+/, '');
    const owner = (location.hostname || '').split('.')[0];
    const repo = (location.pathname || '').split('/').filter(Boolean)[0] || '';
    if (GITHUB_PAGES && owner && repo) {
      return `https://raw.githubusercontent.com/${owner}/${repo}/${PUBLISHED_BRANCH}/roundtable-published/${clean}`;
    }
    return `./roundtable-published/${clean}`;
  }
  function snapshotStatus(meta, now = Date.now()) {
    const publishedAt = meta && typeof meta.publishedAt === 'string' ? meta.publishedAt : '';
    const date = new Date(publishedAt);
    if (!publishedAt || Number.isNaN(date.getTime())) {
      return { publishedAt: '', label: 'Snapshot publish time unavailable', title: '', stale: true };
    }
    const label = `Published ${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    return {
      publishedAt: date.toISOString(),
      label,
      title: date.toLocaleString(),
      stale: Math.max(0, now - date.getTime()) > SNAPSHOT_STALE_MS
    };
  }
  const trackerRules = window.RoundTableTracker || {};
  const talkFilterRules = window.RoundTableTalkFilters || {};
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const INITIAL_WINDOW = 4;
  const ARCHIVE_PAGE = 20;
  const LIVE_FRESH_MS = 10 * 60 * 1000;
  const SPEAKER_NAMES = { table: 'Table', runner: 'Runner', buffy: 'Buffy' };
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const TRACKER_METRICS = [
    { key: 'work', label: 'Work items', color: '#3F8F6B', input: 'mWork' },
    { key: 'bugFixes', label: 'Bug fixes', color: '#E4634B', input: 'mBugFixes' },
    { key: 'aiIntegrations', label: 'AI integrations', color: '#5367C7', input: 'mAiIntegrations' },
    { key: 'checks', label: 'Checks passed', color: '#D99A22', input: 'mChecks' }
  ];

  const state = {
    paused: false,
    offline: false,
    pollMs: GITHUB_PAGES ? PUBLISHED_POLL_MS : 1500,
    pollTimer: null,
    appId: null,
    apps: [],
    app: null,
    messages: [],
    feedSignature: '',
    hubNotes: [],
    filterHubNotes: [],
    filterHubExtraIds: [],
    filterHubMatchCount: 0,
    filterHubHasMore: false,
    filterHubNextBefore: '',
    filterViewActive: false,
    filterHubError: '',
    hubSenders: [],
    hubProjectCounts: null,
    hubIncomingIds: [],
    hubNotesCursor: '',
    hubNotesTotal: 0,
    hubNotesHasMore: false,
    hubNotesLoading: false,
    hubNotesLoadPromise: null,
    hubNotesFullLoadPromise: null,
    hubNotesError: '',
    switcherKey: '',
    newIds: new Set(),
    visibleCount: INITIAL_WINDOW,
    talkFilters: { query: '', project: 'all', sender: 'all', type: 'all' },
    activeIndex: -1,
    override: null,
    bubbleAgent: null,
    tracker: { schema: 1, currency: 'USD', days: {} },
    botNames: {},
    trackerRenderSignature: '',
    trackerMonth: monthKeyLocal(),
    trackerDay: '',
    trackerDialogDate: null,
    trackerDialogApp: null,
    trackerDialogSeq: 0,
    trackerDialogBase: null,
    trackerSaving: false,
    pollSeq: 0,
    snapshotPublishedAt: '',
    hordeSignature: '',
    appStatsSignature: '',
    logPathShown: ''
  };

  const el = {
    appSwitcher: document.getElementById('app-switcher'),
    appName: document.getElementById('app-name'),
    appSub: document.getElementById('app-sub'),
    liveToggle: document.getElementById('live-toggle'),
    liveLabel: document.getElementById('live-label'),
    roomBadge: document.getElementById('room-badge'),
    roomSubtitle: document.getElementById('room-subtitle'),
    tableCount: document.getElementById('table-count'),
    tableSub: document.getElementById('table-sub'),
    seats: document.getElementById('seats'),
    scene: document.getElementById('scene'),
    bubble: document.getElementById('speech-bubble'),
    bubbleName: document.getElementById('bubble-name'),
    bubbleText: document.getElementById('bubble-text'),
    bubbleMeta: document.getElementById('bubble-meta'),
    watchDetail: document.getElementById('watch-detail'),
    eventNote: document.getElementById('event-note'),
    talkCard: document.getElementById('table-talk'),
    talkPanel: document.getElementById('talk-panel'),
    talkFilters: document.getElementById('talk-filters'),
    talkSearch: document.getElementById('talk-search'),
    talkFilterProject: document.getElementById('talk-filter-project'),
    talkFilterSender: document.getElementById('talk-filter-sender'),
    talkFilterClear: document.getElementById('talk-filter-clear'),
    talkFilterSummary: document.getElementById('talk-filter-summary'),
    talkList: document.getElementById('talk-list'),
    talkNew: document.getElementById('talk-new'),
    talkNewBoard: document.getElementById('talk-new-board'),
    talkEmpty: document.getElementById('talk-empty'),
    talkFootnote: document.getElementById('talk-footnote'),
    talkBoard: document.getElementById('talk-board'),
    talkBoardBack: document.getElementById('talk-board-back'),
    talkBoardAvatar: document.getElementById('talk-board-avatar'),
    talkBoardBy: document.getElementById('talk-board-by'),
    talkBoardProject: document.getElementById('talk-board-project'),
    talkBoardTime: document.getElementById('talk-board-time'),
    talkBoardText: document.getElementById('talk-board-text'),
    talkBoardEmpty: document.getElementById('talk-board-empty'),
    shotDialog: document.getElementById('shot-dialog'),
    shotDialogImg: document.getElementById('shot-dialog-img'),
    shotDialogTitle: document.getElementById('shot-dialog-title'),
    shotDialogCaption: document.getElementById('shot-dialog-caption'),
    shotDialogClose: document.getElementById('shot-dialog-close'),
    pollMeta: document.getElementById('poll-meta'),
    liveRegion: document.getElementById('live-region'),
    banner: document.getElementById('server-banner'),
    snapshotMeta: document.getElementById('snapshot-meta'),
    snapshotBanner: document.getElementById('snapshot-banner'),
    trackerMonth: document.getElementById('tracker-month'),
    trackerPrev: document.getElementById('tracker-prev'),
    trackerNext: document.getElementById('tracker-next'),
    trackerThisMonth: document.getElementById('tracker-this-month'),
    trackerLog: document.getElementById('tracker-log'),
    trackerSub: document.getElementById('tracker-sub'),
    trackerExport: document.getElementById('tracker-export'),
    trackerExportAll: document.getElementById('tracker-export-all'),
    trackerDayFilter: document.getElementById('tracker-day-filter'),
    trackerKpis: document.getElementById('tracker-kpis'),
    roomTitle: document.getElementById('room-title'),
    hordeRoster: document.getElementById('horde-roster'),
    hordeTitle: document.getElementById('horde-title'),
    hordeGroups: document.getElementById('horde-groups'),
    hordeCount: document.getElementById('horde-count'),
    hordeSub: document.getElementById('horde-sub'),
    appStatsCard: document.getElementById('app-stats-card'),
    appStatsSub: document.getElementById('app-stats-sub'),
    appStatsTotal: document.getElementById('app-stats-total'),
    appStatsBody: document.getElementById('app-stats-body'),
    appStatsFoot: document.getElementById('app-stats-foot'),
    trackerTbody: document.getElementById('tracker-tbody'),
    trackerCaption: document.getElementById('tracker-caption'),
    trackerDailyTitle: document.getElementById('tracker-daily-title'),
    trackerDailyNote: document.getElementById('tracker-daily-note'),
    trackerHint: document.getElementById('tracker-hint'),
    trackerStatus: document.getElementById('tracker-status'),
    trackerPath: document.getElementById('tracker-path'),
    chartSavings: document.getElementById('chart-savings'),
    chartSavingsNote: document.getElementById('chart-savings-note'),
    chartActivity: document.getElementById('chart-activity'),
    chartActivityNote: document.getElementById('chart-activity-note'),
    chartMix: document.getElementById('chart-mix'),
    chartMixNote: document.getElementById('chart-mix-note'),
    dayDialog: document.getElementById('day-dialog'),
    dayForm: document.getElementById('day-form'),
    dayProjectField: document.getElementById('day-project-field'),
    dayProject: document.getElementById('mProject'),
    dayDialogTitle: document.getElementById('day-dialog-title'),
    dayDialogDate: document.getElementById('day-dialog-date'),
    dayError: document.getElementById('day-dialog-error'),
    dayClear: document.getElementById('day-clear'),
    dayCancel: document.getElementById('day-cancel'),
    daySave: document.getElementById('day-save')
  };


  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function relativeTime(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    const diff = Date.now() - date.getTime();
    if (!Number.isFinite(diff)) return '';
    if (diff < 60000) return 'just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)} hr ago`;
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  function liveUpdateFresh(live, windowMs = LIVE_FRESH_MS) {
    if (!live || !live.ts) return false;
    const ts = Date.parse(live.ts);
    if (!Number.isFinite(ts)) return false;
    const age = Date.now() - ts;
    return age >= -5000 && age <= windowMs;
  }

  function clockTime(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function agentName(id) {
    return AGENT_BY_ID.get(id)?.name || SPEAKER_NAMES[id] || state.botNames[id] || 'Team';
  }

  function agentInitial(id) {
    if (id === 'table') return '•';
    if (id === 'runner') return 'R';
    if (id === 'buffy') return 'B';
    return agentName(id).slice(0, 1);
  }

  function messageAuthor(message) {
    const author = String(message?.author || '').trim();
    return author || agentName(message?.agent);
  }

  function messageInitial(message) {
    const author = String(message?.author || '').trim();
    return author ? author.charAt(0).toUpperCase() : agentInitial(message?.agent);
  }

  function pad2(value) { return String(value).padStart(2, '0'); }
  function dateKeyLocal(date = new Date()) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function monthKeyLocal(date = new Date()) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
  }

  function isMonthKey(value) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || '')); }
  function parseMonthKey(key) { const [year, month] = String(key).split('-').map(Number); return { year, month }; }
  function monthLabel(key) {
    const { year, month } = parseMonthKey(key);
    return new Date(year, month - 1, 1).toLocaleDateString([], { month: 'long', year: 'numeric' });
  }

  function shiftMonth(key, delta) {
    const { year, month } = parseMonthKey(key);
    return monthKeyLocal(new Date(year, month - 1 + delta, 1));
  }

  function longDateLabel(key) {
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }

  function shortDateLabel(key) {
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  function monthDayList(key) {
    const { year, month } = parseMonthKey(key);
    const total = new Date(year, month, 0).getDate();
    const days = [];
    for (let day = 1; day <= total; day += 1) {
      const date = new Date(year, month - 1, day);
      days.push({
        key: `${year}-${pad2(month)}-${pad2(day)}`,
        day,
        weekdayShort: date.toLocaleDateString([], { weekday: 'short' }),
        weekdayLong: date.toLocaleDateString([], { weekday: 'long' }),
        shortLabel: date.toLocaleDateString([], { month: 'short', day: 'numeric' })
      });
    }
    return days;
  }

  function safeNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
  }

  function round2(value) { return trackerRules.round2(safeNumber(value)); }
  function formatMoney(value) {
    const number = safeNumber(value);
    return number.toLocaleString('en-US', {
      style: 'currency', currency: 'USD',
      minimumFractionDigits: number % 1 ? 2 : 0, maximumFractionDigits: 2
    });
  }

  function formatHours(value) {
    return `${safeNumber(value).toLocaleString('en-US', { maximumFractionDigits: 2 })} h`;
  }

  function formatCount(value) { return Math.round(safeNumber(value)).toLocaleString('en-US'); }

  function emptyTracker() { return { schema: 1, currency: 'USD', days: {} }; }
  function trackerFor(app) {
    return app && app.tracker && typeof app.tracker === 'object' ? app.tracker : emptyTracker();
  }

  function hubNoteTag(note) {
    return String(note && note.project ? note.project : '').trim();
  }

  function currentHubScope() {
    if (!state.appId || state.appId === 'all') return { id: 'all', name: 'All projects' };
    const app = (Array.isArray(state.apps) ? state.apps : []).find(item => item.id === state.appId)
      || (state.app && state.app.id === state.appId ? state.app : null);
    return { id: state.appId, name: String(app && app.name ? app.name : state.appId) };
  }

  function hubProjectKey(value) {
    return talkFilterRules.normalizeKey(value);
  }

  function hubProjectTagMatches(tag, projectId, projectName = '') {
    return talkFilterRules.projectTagMatches(tag, projectId, projectName);
  }

  function hubProjectForTag(tag, apps = state.apps) {
    return talkFilterRules.projectForTag(tag, apps);
  }

  function hubNoteInScope(note, scope = currentHubScope()) {
    const tag = hubNoteTag(note);
    if (!tag || !scope) return true;
    return talkFilterRules.projectMatchesScope(tag, scope.id, scope.name);
  }

  function hubNotesInScope(notes, scope = currentHubScope()) {
    return (Array.isArray(notes) ? notes : []).filter(note => note && hubNoteInScope(note, scope));
  }

  function hubProjectLabel(tag, apps = state.apps) {
    return talkFilterRules.projectLabel(tag, apps);
  }

  function hubScopeTotalCount() {
    const scope = currentHubScope();
    const id = hubProjectKey(scope.id);
    if (!id || id === 'all' || id === 'team-hub') return state.hubNotesTotal;
    const counts = state.hubProjectCounts;
    if (!counts || typeof counts !== 'object') return null;
    let total = Math.max(0, Number(counts.untagged) || 0);
    (Array.isArray(counts.tags) ? counts.tags : []).forEach(item => {
      if (hubProjectTagMatches(item && item.tag, id, scope.name)) total += Math.max(0, Number(item.count) || 0);
    });
    return total;
  }

  function hubScopeLoadedCount(scope = currentHubScope()) {
    return hubNotesInScope(state.hubNotes, scope).length;
  }

  function hubScopeHasMore() {
    if (!state.hubNotesHasMore) return false;
    const total = hubScopeTotalCount();
    if (total === null) return true;
    return hubScopeLoadedCount() < total;
  }

  // Guarded DOM setters keep idle polls from replacing identical text nodes
  // or attributes. They also keep keyboard focus stable.
  function setText(node, value) {
    if (!node) return;
    const next = String(value ?? '');
    if (node.textContent !== next) node.textContent = next;
  }

  function setAttr(node, name, value) {
    if (!node) return;
    const next = String(value);
    if (node.getAttribute(name) !== next) node.setAttribute(name, next);
  }

  function setClass(node, value) {
    if (node && node.className !== value) node.className = value;
  }

  Object.assign(RT, {
    AGENTS, AGENT_BY_ID, API_BASE, PUBLISHED_BRANCH, PUBLISHED_POLL_MS, SNAPSHOT_STALE_MS, GITHUB_PAGES, publishedUrl, snapshotStatus, reducedMotion, INITIAL_WINDOW, ARCHIVE_PAGE, LIVE_FRESH_MS,
    SPEAKER_NAMES, SVG_NS, TRACKER_METRICS, trackerRules, talkFilterRules, state, el,
    clamp, relativeTime, liveUpdateFresh, clockTime, agentName, agentInitial, messageAuthor, messageInitial, dateKeyLocal, monthKeyLocal, isMonthKey, monthLabel, shiftMonth, longDateLabel, shortDateLabel, monthDayList, round2, formatMoney, formatHours, formatCount, emptyTracker, trackerFor,
    hubNoteTag, hubProjectKey, hubProjectTagMatches, hubProjectForTag, currentHubScope, hubNoteInScope, hubNotesInScope, hubProjectLabel, hubScopeTotalCount, hubScopeHasMore,
    setText, setAttr, setClass
  });
})(window.RoundTable = window.RoundTable || {});
