// Watcher inbox: new fix-request events from the local watcher.
(function (RT) {
  'use strict';

  const { API_BASE, clockTime, relativeTime, setText } = RT;
  const isGitHubPages = /github\.io$/i.test(location.hostname || '');
  const EVENT_LABELS = { new: 'New', updated: 'Updated', reopened: 'Reopened' };
  const SEVERITY_LABELS = { high: 'High', medium: 'Medium', low: 'Low' };
  let initialized = false;
  let renderSignature = '';
  let marking = false;
  let displayedLastKey = '';
  let errorShownAt = 0;
  let els = {};

  function makeNode(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function showError(message) {
    if (!els.error) return;
    setText(els.error, message || '');
    els.error.hidden = !message;
    if (message) errorShownAt = Date.now();
  }

  function eventLabel(value) {
    return EVENT_LABELS[String(value || 'new').toLowerCase()] || 'Event';
  }

  function severityLabel(value) {
    return SEVERITY_LABELS[String(value || 'medium').toLowerCase()] || 'Medium';
  }

  function inboxSignature(inbox) {
    return JSON.stringify({
      total: inbox?.total || 0,
      unread: inbox?.unread || 0,
      lastKey: inbox?.lastKey || '',
      unreadEvents: Array.isArray(inbox?.unreadEvents) ? inbox.unreadEvents : []
    });
  }

  function renderEvent(entry) {
    const request = entry?.request && typeof entry.request === 'object' ? entry.request : {};
    const event = String(entry?.event || 'new').toLowerCase();
    const severity = String(request.severity || 'medium').toLowerCase();
    const status = String(request.status || 'open').toLowerCase();
    const item = makeNode('li', `watcher-inbox-item is-${event}`);
    item.dataset.event = event;
    item.dataset.severity = severity;
    if (request.id) item.dataset.requestId = request.id;

    const head = makeNode('div', 'watcher-inbox-item-head');
    head.append(makeNode('span', `watcher-inbox-event is-${event}`, eventLabel(event)));
    head.append(makeNode('span', `watcher-inbox-severity is-${severity}`, severityLabel(severity)));
    head.append(makeNode('strong', 'watcher-inbox-title', request.title || 'Untitled request'));
    head.append(makeNode('span', `watcher-inbox-state is-${status}`, status === 'in_progress' ? 'In progress' : status === 'done' ? 'Done' : 'Open'));
    item.append(head);

    const metaParts = [];
    if (request.app) metaParts.push(request.app);
    if (request.from) metaParts.push(`from ${request.from}`);
    const when = relativeTime(entry?.detectedAt) || clockTime(entry?.detectedAt);
    if (when) metaParts.push(when);
    if (request.id) metaParts.push(`#${request.id}`);
    if (metaParts.length) item.append(makeNode('p', 'watcher-inbox-meta', metaParts.join(' · ')));
    if (request.details) item.append(makeNode('p', 'watcher-inbox-details', request.details));
    return item;
  }

  function renderInbox(inbox) {
    if (!els.root) return;
    displayedLastKey = typeof inbox?.lastKey === 'string' ? inbox.lastKey : '';
    const unreadEvents = Array.isArray(inbox?.unreadEvents) ? inbox.unreadEvents : [];
    const unread = Number.isFinite(Number(inbox?.unread)) ? Number(inbox.unread) : unreadEvents.length;
    setText(els.status, unread > 0 ? `${unread} new event${unread === 1 ? '' : 's'}` : 'No new events');
    if (els.status) els.status.classList.toggle('is-new', unread > 0);
    if (els.mark) {
      els.mark.hidden = unread === 0;
      els.mark.disabled = marking;
    }
    if (els.wrap) els.wrap.hidden = unreadEvents.length === 0;
    if (els.empty) {
      const totalEvents = Number.isFinite(Number(inbox?.total)) ? Number(inbox.total) : 0;
      setText(els.empty, unreadEvents.length === 0 && totalEvents > 0
        ? `No new watcher events. ${totalEvents} event${totalEvents === 1 ? '' : 's'} recorded so far.`
        : 'No new watcher events. New fix requests and status changes show here.');
      els.empty.hidden = unreadEvents.length > 0;
    }
    if (els.more) {
      const hiddenCount = Math.max(0, unread - unreadEvents.length);
      setText(els.more, hiddenCount > 0 ? `Showing the latest ${unreadEvents.length} of ${unread} new events. Run node tools/team-hub.mjs inbox --all to see every event.` : '');
      els.more.hidden = hiddenCount === 0;
    }
    if (els.list) {
      els.list.replaceChildren();
      const visible = [...unreadEvents].reverse();
      for (const entry of visible) els.list.append(renderEvent(entry));
    }
  }

  function updateWatcherInbox(payload) {
    const inbox = payload && payload.fixRequestInbox;
    if (!inbox || typeof inbox !== 'object') return;
    if (!els.error?.hidden && errorShownAt && Date.now() - errorShownAt > 1500) showError('');
    const nextSignature = inboxSignature(inbox);
    if (nextSignature === renderSignature) return;
    renderSignature = nextSignature;
    renderInbox(inbox);
  }

  async function markAllRead() {
    if (isGitHubPages) return;
    if (marking) return;
    showError('');
    marking = true;
    const markKey = displayedLastKey;
    if (els.mark) els.mark.disabled = true;
    try {
      const response = await fetch(`${API_BASE}/api/fix-request-inbox`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'mark-read', ...(markKey ? { lastKey: markKey } : {}) })
      });
      let payload = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (!response.ok) throw new Error(payload?.error || `Server returned ${response.status}`);
      if (payload?.fixRequestInbox) {
        renderSignature = '';
        updateWatcherInbox({ fixRequestInbox: payload.fixRequestInbox });
      }
    } catch (error) {
      showError(`Could not mark watcher events read: ${error?.message || 'server unavailable'}.`);
    } finally {
      marking = false;
      if (els.mark) els.mark.disabled = false;
    }
  }

  function initWatcherInbox() {
    if (initialized) return;
    initialized = true;
    els = {
      root: document.getElementById('watcher-inbox'),
      status: document.getElementById('watcher-inbox-status'),
      mark: document.getElementById('watcher-inbox-mark-read'),
      wrap: document.getElementById('watcher-inbox-wrap'),
      list: document.getElementById('watcher-inbox-list'),
      more: document.getElementById('watcher-inbox-more'),
      empty: document.getElementById('watcher-inbox-empty'),
      error: document.getElementById('watcher-inbox-error')
    };
    if (!els.root) return;
    els.mark?.addEventListener('click', markAllRead);
  }

  Object.assign(RT, { initWatcherInbox, updateWatcherInbox });
})(window.RoundTable);
