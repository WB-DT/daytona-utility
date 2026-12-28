// Canonical Table talk filter rules for the round table.
// One source for the browser page and the local server. Pure functions only:
// no file system and no DOM.
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RoundTableTalkFilters = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function normalizeQuery(value) {
    return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function normalizeKey(value) {
    return String(value || '').trim().toLowerCase();
  }

  function projectTagMatches(tag, projectId, projectName = '') {
    const key = normalizeKey(tag);
    if (!key) return false;
    const id = normalizeKey(projectId);
    if (id && key === id) return true;
    const name = normalizeKey(projectName);
    return Boolean(name && key === name);
  }

  function projectForTag(tag, apps = []) {
    if (!normalizeKey(tag)) return null;
    return (Array.isArray(apps) ? apps : [])
      .find(item => item && projectTagMatches(tag, item.id, item.name)) || null;
  }

  function projectLabel(tag, apps = []) {
    const clean = String(tag || '').trim();
    if (!clean) return '';
    const app = projectForTag(clean, apps);
    return app && app.name ? app.name : clean;
  }

  function projectMatchesScope(projectTag, scopeId, scopeName = '') {
    const tag = String(projectTag || '').trim();
    const id = normalizeKey(scopeId);
    if (!tag || !id || id === 'all' || id === 'team-hub') return true;
    return projectTagMatches(tag, id, scopeName);
  }

  function isFixRequestMessage(message) {
    const role = String(message?.role || '');
    if (/fix\s*request/i.test(role)) return true;
    if (message?.kind === 'fix-request' || message?.source === 'fix-request') return true;
    return /\bfix[\s-]?requests?\b/i.test(String(message?.text || ''));
  }

  function isChatMessage(message) {
    return message?.agent === 'team-hub'
      || message?.projectId === 'team-hub'
      || message?.kind === 'team-hub'
      || message?.source === 'team-hub'
      || String(message?.id || '').startsWith('hub:');
  }

  function isScreenshotMessage(message) {
    const shots = message?.screenshots;
    return Boolean(shots && (shots.before || shots.after));
  }

  function messageMatchesType(message, type) {
    const key = normalizeKey(type) || 'all';
    if (key === 'fix') return isFixRequestMessage(message);
    if (key === 'chat') return isChatMessage(message);
    if (key === 'screenshots') return isScreenshotMessage(message);
    return true;
  }

  function messageMatchesQuery(message, query, apps = []) {
    const normalized = normalizeQuery(query);
    if (!normalized) return true;
    const projectTag = message?.projectTag || '';
    const haystack = [
      message?.text ?? '',
      message?.sender ?? '',
      message?.projectName ?? '',
      message?.role ?? '',
      projectTag,
      projectTag ? projectLabel(projectTag, apps) : ''
    ].join('\n').toLowerCase();
    return normalized.split(' ').every(token => haystack.includes(token));
  }

  function messageMatchesProject(message, projectFilter, options = {}) {
    const filterId = normalizeKey(projectFilter);
    if (!filterId || filterId === 'all') return true;
    const projectId = normalizeKey(message?.projectId);
    if (projectId && projectId === filterId) return true;
    const tag = String(message?.projectTag || '').trim();
    if (!tag) return false;
    const customKeys = options.customTagKeys;
    const customKey = customKeys && typeof customKeys.get === 'function' ? customKeys.get(filterId) : '';
    if (customKey) return projectTagMatches(tag, customKey);
    return projectTagMatches(tag, filterId, projectLabel(filterId, options.apps || []));
  }

  function messageMatchesSender(message, senderFilter) {
    const sender = normalizeKey(senderFilter);
    if (!sender || sender === 'all') return true;
    return normalizeKey(message?.sender) === sender;
  }

  function messageMatchesTag(message, tagFilter) {
    const tag = normalizeKey(tagFilter);
    if (!tag) return true;
    return normalizeKey(message?.projectTag) === tag;
  }

  function messageMatchesScope(message, scopeFilter, apps = []) {
    const scope = normalizeKey(scopeFilter);
    if (!scope || scope === 'all' || scope === 'team-hub') return true;
    return projectMatchesScope(message?.projectTag, scope, projectLabel(scope, apps));
  }

  function filterMessageFromHubNote(note) {
    const clean = value => (typeof value === 'string' ? value.trim() : '');
    const tag = clean(note?.project);
    return {
      id: `hub:${note?.id || ''}`,
      text: typeof note?.text === 'string' ? note.text : '',
      sender: clean(note?.from) || 'Chat',
      role: clean(note?.role),
      projectId: 'team-hub',
      projectName: 'Team Hub',
      ...(tag ? { projectTag: tag } : {})
    };
  }

  function messageMatchesFilters(message, filters = {}, options = {}) {
    if (!message || !filters) return true;
    const apps = options.apps || [];
    const query = filters.query !== undefined ? filters.query : filters.q;
    if (!messageMatchesQuery(message, query, apps)) return false;
    if (!messageMatchesProject(message, filters.project, options)) return false;
    if (!messageMatchesTag(message, filters.tag)) return false;
    if (!messageMatchesScope(message, filters.scope, apps)) return false;
    if (!messageMatchesSender(message, filters.sender)) return false;
    return messageMatchesType(message, filters.type);
  }

  function hasActiveFilters(filters = {}) {
    if (!filters) return false;
    const query = filters.query !== undefined ? filters.query : filters.q;
    if (normalizeQuery(query)) return true;
    if (normalizeKey(filters.project) && normalizeKey(filters.project) !== 'all') return true;
    if (normalizeKey(filters.tag)) return true;
    if (normalizeKey(filters.sender) && normalizeKey(filters.sender) !== 'all') return true;
    if (normalizeKey(filters.type) && normalizeKey(filters.type) !== 'all') return true;
    const scope = normalizeKey(filters.scope);
    return Boolean(scope) && scope !== 'all' && scope !== 'team-hub';
  }

  function isRoutineWatcherNote(note) {
    return String(note?.session || '') === 'buffy-watch' || /round-table watcher/i.test(String(note?.role || ''));
  }

  return {
    normalizeQuery, normalizeKey, projectTagMatches, projectForTag, projectLabel, projectMatchesScope,
    filterMessageFromHubNote, messageMatchesFilters, hasActiveFilters, isRoutineWatcherNote
  };
});
