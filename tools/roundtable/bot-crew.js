// Project bot crew and shared Team Hub chats, with each bot's latest response and full list.
(function (RT) {
  'use strict';

  const { clockTime, relativeTime, setText, state } = RT;
  let initialized = false;
  let renderSignature = '';
  const openKeys = new Set();
  let els = {};

  function makeNode(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function statusLabel(status, active = false) {
    if (status === 'live' || active) return 'Reporting now';
    if (status === 'recent') return 'Recent';
    if (status === 'idle') return 'Idle';
    if (status === 'blocked') return 'Blocked';
    return 'Waiting';
  }

  function statusFromResponses(responses, active = false) {
    if (active) return 'live';
    const latest = responses[0];
    if (!latest?.ts) return 'waiting';
    const age = Date.now() - Date.parse(latest.ts);
    if (!Number.isFinite(age)) return 'waiting';
    return age <= 24 * 60 * 60 * 1000 ? 'recent' : 'idle';
  }

  function isActiveStatus(status) {
    return status === 'live' || status === 'recent';
  }

  function normalizeResponses(list) {
    const seen = new Set();
    const out = [];
    [...(Array.isArray(list) ? list : [])]
      .filter(item => item && typeof item.text === 'string' && item.text.trim())
      .sort((a, b) => (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0))
      .forEach(item => {
        // The server merges same-text copies of one message. Dedupe by id only
        // so a bot's repeated check-ins at later times still count.
        const id = String(item.id || '');
        if (id) {
          if (seen.has(id)) return;
          seen.add(id);
        }
        out.push({
          id,
          ts: item.ts || null,
          kind: String(item.kind || 'update'),
          text: item.text.trim(),
          source: String(item.source || '')
        });
      });
    return out.slice(0, 25);
  }

  function makeEntry({ id, name, role, color, active = false, status = '', responses = [], source = 'project' }) {
    const cleanResponses = normalizeResponses(responses);
    const latest = cleanResponses[0] || null;
    const resolvedStatus = status || statusFromResponses(cleanResponses, active);
    return {
      id: String(id || ''),
      name: String(name || id || 'Bot'),
      role: String(role || 'Project bot'),
      color: /^#[0-9a-f]{3,8}$/i.test(String(color || '')) ? color : '#5367C7',
      status: resolvedStatus,
      source,
      latestResponse: latest,
      responseCount: cleanResponses.length,
      responses: cleanResponses
    };
  }

  function buildGroups(payload) {
    const apps = Array.isArray(payload?.apps) ? payload.apps : [];
    const hub = payload?.teamHub || {};
    const allScope = !state.appId || state.appId === 'all';
    const selected = allScope ? null : apps.find(app => app.id === state.appId);
    const scopedApps = allScope ? apps : (selected ? [selected] : []);
    const groups = [];

    scopedApps.forEach(app => {
      const bots = (Array.isArray(app.bots) ? app.bots : []).map(bot => makeEntry({
        id: bot.id,
        name: bot.name,
        role: bot.role,
        color: bot.color,
        status: bot.status,
        responses: bot.responses || (bot.latestResponse ? [bot.latestResponse] : []),
        source: 'project'
      }));
      const activeBots = bots.filter(bot => isActiveStatus(bot.status));
      if (activeBots.length) groups.push({ id: app.id, title: app.name, kind: 'project', bots: activeBots });
    });

    const hubNotes = Array.isArray(hub.notes) ? [...hub.notes] : [];
    const seenHubNoteIds = new Set(hubNotes.map(note => note && note.id).filter(Boolean));
    (Array.isArray(hub.highlights) ? hub.highlights : []).forEach(note => {
      if (!note || !note.id || seenHubNoteIds.has(note.id)) return;
      seenHubNoteIds.add(note.id);
      hubNotes.push(note);
    });
    const sessions = Array.isArray(hub.sessions) ? hub.sessions : [];
    const sessionIds = new Set(sessions.map(session => session.id));
    const hubEntries = sessions.map(session => {
      const lowerLabel = String(session.label || '').toLowerCase();
      const responses = hubNotes
        .filter(note => note.session === session.id || (!note.session && String(note.from || '').toLowerCase() === lowerLabel))
        .map(note => ({ id: note.id, ts: note.ts, kind: 'team-hub', text: note.text, source: 'team-hub' }));
      const rawStatus = String(session.status || '').toLowerCase();
      const sessionStatus = session.active
        ? 'live'
        : (['waiting', 'blocked', 'idle'].includes(rawStatus)
            ? rawStatus
            : statusFromResponses(normalizeResponses(responses)));
      return makeEntry({
        id: session.id,
        name: session.label || session.id,
        role: session.role || 'Team Hub chat',
        color: '#7A5C2E',
        active: Boolean(session.active),
        status: sessionStatus,
        responses,
        source: 'team-hub'
      });
    });

    const unmatchedByFrom = new Map();
    hubNotes.forEach(note => {
      const sessionId = String(note.session || '');
      if (sessionId && sessionIds.has(sessionId)) return;
      const fromLower = String(note.from || '').toLowerCase();
      if (sessions.some(session => String(session.label || '').toLowerCase() === fromLower)) return;
      const from = String(note.from || 'Team Hub bot').trim() || 'Team Hub bot';
      if (!unmatchedByFrom.has(from)) unmatchedByFrom.set(from, []);
      unmatchedByFrom.get(from).push({ id: note.id, ts: note.ts, kind: 'team-hub', text: note.text, source: 'team-hub' });
    });
    unmatchedByFrom.forEach((responses, from) => {
      hubEntries.push(makeEntry({
        id: `hub-from-${from.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
        name: from,
        role: 'Team Hub note',
        color: '#5B6B52',
        responses,
        source: 'team-hub'
      }));
    });

    const activeHubEntries = hubEntries.filter(entry => isActiveStatus(entry.status));
    if (activeHubEntries.length) {
      groups.push({ id: 'team-hub', title: 'Shared Team Hub chats and bots', kind: 'team-hub', bots: activeHubEntries });
    }
    return groups;
  }

  function collectBotNames(payload) {
    const names = {};
    (Array.isArray(payload?.apps) ? payload.apps : []).forEach(app => {
      (Array.isArray(app.bots) ? app.bots : []).forEach(bot => {
        if (bot?.id && bot?.name) names[String(bot.id).toLowerCase()] = String(bot.name);
      });
    });
    (Array.isArray(payload?.teamHub?.sessions) ? payload.teamHub.sessions : []).forEach(session => {
      if (session?.id) names[String(session.id).toLowerCase()] = String(session.label || session.id);
    });
    state.botNames = names;
  }

  function timeLabel(iso) {
    if (!iso) return '';
    return relativeTime(iso) || clockTime(iso) || '';
  }

  function botAvatarSvg() {
    return '<svg class="bot-character" viewBox="0 0 64 64" aria-hidden="true" focusable="false">'
      + '<circle class="bot-character-halo" cx="32" cy="32" r="30" fill="rgba(255,255,255,0.16)"></circle>'
      + '<rect class="bot-character-body" x="18" y="40" width="28" height="16" rx="8" fill="rgba(255,248,236,0.94)"></rect>'
      + '<path d="M25 46h14" fill="none" stroke="#B98B5A" stroke-width="2" stroke-linecap="round" opacity="0.7"></path>'
      + '<rect class="bot-character-head" x="19" y="18" width="26" height="24" rx="11" fill="#FFF8EC"></rect>'
      + '<circle class="bot-character-eye bot-character-eye--left" cx="26" cy="29" r="3.3" fill="#17324A"></circle>'
      + '<circle class="bot-character-eye bot-character-eye--right" cx="38" cy="29" r="3.3" fill="#17324A"></circle>'
      + '<path class="bot-character-smile" d="M26.5 36q5.5 4.2 11 0" fill="none" stroke="#7D3E32" stroke-width="2.2" stroke-linecap="round"></path>'
      + '<line class="bot-character-antenna" x1="32" y1="18" x2="32" y2="10" stroke="#FFF8EC" stroke-width="2.4" stroke-linecap="round"></line>'
      + '<circle class="bot-character-antenna-tip" cx="32" cy="8" r="4" fill="#F2C14E"></circle>'
      + '<path class="bot-character-spark" d="M49 14l1.2 2.8 2.8 1.2-2.8 1.2L49 22l-1.2-2.8-2.8-1.2 2.8-1.2Z" fill="#FFF8EC" opacity="0.85"></path>'
      + '</svg>';
  }

  function responseItem(item) {
    const li = makeNode('li', 'bot-response');
    const head = makeNode('div', 'bot-response-head');
    const kind = makeNode('span', `bot-response-kind is-${item.kind === 'team-hub' ? 'hub' : 'live'}`, item.kind === 'team-hub' ? 'Team Hub' : item.kind);
    const time = makeNode('time', 'bot-response-time', timeLabel(item.ts) || 'time unknown');
    if (item.ts) time.setAttribute('datetime', item.ts);
    if (item.ts) time.title = new Date(item.ts).toLocaleString();
    head.append(kind, time);
    li.append(head, makeNode('p', 'bot-response-text', item.text));
    return li;
  }

  function botLatestText(bot) {
    return bot.latestResponse ? bot.latestResponse.text : 'No response posted yet.';
  }

  function botMetaText(bot) {
    const latestTime = bot.latestResponse?.ts ? timeLabel(bot.latestResponse.ts) : '';
    return `${latestTime ? `Latest ${latestTime}` : 'Waiting for a response'} · ${bot.responseCount} response${bot.responseCount === 1 ? '' : 's'}`;
  }

  function groupMetaText(group) {
    const responseTotal = group.bots.reduce((sum, bot) => sum + bot.responseCount, 0);
    return `${group.bots.length} bot${group.bots.length === 1 ? '' : 's'} · ${responseTotal} response${responseTotal === 1 ? '' : 's'}`;
  }

  function responsesSignature(bot) {
    return JSON.stringify(bot.responses.map(item => [item.id, item.ts, item.kind, item.text]));
  }

  function responseList(bot) {
    if (!bot.responses.length) return makeNode('p', 'bot-no-responses', 'No responses have been logged for this bot yet.');
    const list = makeNode('ol', 'bot-responses');
    list.tabIndex = 0;
    list.setAttribute('aria-label', 'Responses, newest first. Scroll for older responses.');
    bot.responses.forEach(item => list.appendChild(responseItem(item)));
    return list;
  }

  function botCard(bot, group) {
    const key = `${group.kind}:${group.id}:${bot.id}`;
    const details = makeNode('details', 'bot-card');
    details.style.setProperty('--bot-color', bot.color);
    details.dataset.botKey = key;
    details.dataset.botId = bot.id;
    details.dataset.botStatus = bot.status;
    details.dataset.botSource = bot.source;
    details.dataset.responsesSig = responsesSignature(bot);
    details.open = openKeys.has(key);
    details.addEventListener('toggle', () => {
      if (details.open) openKeys.add(key);
      else openKeys.delete(key);
    });

    const summary = makeNode('summary', 'bot-card-summary');
    summary.title = 'Open or close the full response list';

    const avatar = makeNode('span', 'bot-avatar');
    avatar.setAttribute('aria-hidden', 'true');
    avatar.style.setProperty('--bot-color', bot.color);
    avatar.innerHTML = botAvatarSvg();

    const copy = makeNode('span', 'bot-copy');
    const top = makeNode('span', 'bot-name-row');
    top.append(makeNode('strong', 'bot-name', bot.name));
    top.append(makeNode('span', 'bot-role', bot.role));
    top.append(makeNode('span', `bot-state is-${bot.status}`, statusLabel(bot.status)));
    copy.append(top);

    copy.append(makeNode('span', `bot-latest${bot.latestResponse ? '' : ' is-empty'}`, botLatestText(bot)));
    copy.append(makeNode('span', 'bot-meta', botMetaText(bot)));

    summary.append(avatar, copy);
    details.append(summary);

    const body = makeNode('div', 'bot-card-body');
    body.append(makeNode('p', 'bot-card-hint', 'Full response list, newest first.'));
    body.append(responseList(bot));
    details.append(body);
    return details;
  }

  function updateBotCard(details, bot) {
    details.style.setProperty('--bot-color', bot.color);
    details.dataset.botStatus = bot.status;
    details.dataset.botSource = bot.source;
    const summary = details.querySelector('.bot-card-summary');
    if (!summary) return;
    const avatar = summary.querySelector('.bot-avatar');
    if (avatar) avatar.style.setProperty('--bot-color', bot.color);
    setText(summary.querySelector('.bot-name'), bot.name);
    setText(summary.querySelector('.bot-role'), bot.role);
    const state = summary.querySelector('.bot-state');
    if (state) {
      const nextClass = `bot-state is-${bot.status}`;
      if (state.className !== nextClass) state.className = nextClass;
      setText(state, statusLabel(bot.status));
    }
    const latest = summary.querySelector('.bot-latest');
    if (latest) {
      const nextClass = `bot-latest${bot.latestResponse ? '' : ' is-empty'}`;
      if (latest.className !== nextClass) latest.className = nextClass;
      setText(latest, botLatestText(bot));
    }
    setText(summary.querySelector('.bot-meta'), botMetaText(bot));
    const responsesSig = responsesSignature(bot);
    if (details.dataset.responsesSig !== responsesSig) {
      details.dataset.responsesSig = responsesSig;
      const body = details.querySelector('.bot-card-body');
      if (body) {
        const old = body.querySelector('.bot-responses, .bot-no-responses');
        const scrollTop = old && old.classList.contains('bot-responses') ? old.scrollTop : 0;
        const hadFocus = old && document.activeElement === old;
        const next = responseList(bot);
        if (old) old.replaceWith(next);
        if (scrollTop && next.classList.contains('bot-responses')) next.scrollTop = scrollTop;
        if (hadFocus && next.classList.contains('bot-responses')) next.focus({ preventScroll: true });
      }
    }
  }

  function renderGroup(group) {
    const section = makeNode('section', `bot-group bot-group--${group.kind}`);
    section.dataset.botGroup = group.id;
    const head = makeNode('div', 'bot-group-head');
    head.append(makeNode('h3', '', group.title));
    head.append(makeNode('span', 'bot-group-meta', groupMetaText(group)));
    const cards = makeNode('div', 'bot-cards');
    group.bots.forEach(bot => cards.appendChild(botCard(bot, group)));
    section.append(head, cards);
    return section;
  }

  function updateBotCrew(payload) {
    if (!els.root) return;
    collectBotNames(payload);
    const groups = buildGroups(payload);
    const signature = JSON.stringify([
      state.appId || '',
      groups.map(group => [
        group.kind, group.id, group.title,
        group.bots.map(bot => [
          bot.id, bot.name, bot.role, bot.color, bot.status, bot.responseCount,
          bot.latestResponse ? [bot.latestResponse.ts, bot.latestResponse.text] : null,
          bot.responses.map(item => [item.id, item.ts, item.kind, item.text])
        ])
      ])
    ]);
    if (signature === renderSignature) return;
    renderSignature = signature;

    const bots = groups.reduce((sum, group) => sum + group.bots.length, 0);
    const responses = groups.reduce((sum, group) => sum + group.bots.reduce((part, bot) => part + bot.responseCount, 0), 0);
    const active = groups.reduce((sum, group) => sum + group.bots.filter(bot => bot.status === 'live').length, 0);
    const projectGroups = groups.filter(group => group.kind === 'project').length;
    setText(els.count, groups.length
      ? `${projectGroups} active project${projectGroups === 1 ? '' : 's'} · ${bots} bot${bots === 1 ? '' : 's'} · ${responses} response${responses === 1 ? '' : 's'}${active ? ` · ${active} live` : ''}`
      : 'No active projects');
    if (els.sub) {
      setText(els.sub, groups.length
        ? 'Only active projects are shown: a project appears when one of its bots posted in the last 24 hours. Open any bot to read every response in one place.'
        : 'Only active projects are shown: a project appears when one of its bots posted in the last 24 hours. Expand the section to check again.');
    }
    const focused = document.activeElement;
    const focusedKey = focused && focused.closest ? focused.closest('.bot-card')?.dataset.botKey || '' : '';
    const structureKey = JSON.stringify(groups.map(group => [
      group.kind, group.id,
      group.bots.map(bot => `${group.kind}:${group.id}:${bot.id}`)
    ]));
    if (els.groups.dataset.structure !== structureKey) {
      els.groups.dataset.structure = structureKey;
      const fragment = document.createDocumentFragment();
      groups.forEach(group => fragment.appendChild(renderGroup(group)));
      els.groups.replaceChildren(fragment);
    } else {
      // Keep the existing cards and avatars so their animations do not restart
      // when a bot posts a new response. Update only the changed content.
      const sections = [...els.groups.children];
      groups.forEach((group, groupIndex) => {
        const section = sections[groupIndex];
        if (!section) return;
        const head = section.querySelector('.bot-group-head');
        if (head) {
          setText(head.querySelector('h3'), group.title);
          setText(head.querySelector('.bot-group-meta'), groupMetaText(group));
        }
        const cards = [...section.querySelectorAll('.bot-card')];
        group.bots.forEach((bot, botIndex) => {
          const card = cards[botIndex];
          if (card) updateBotCard(card, bot);
        });
      });
    }
    els.empty.hidden = groups.length > 0;
    if (focusedKey && focused && !focused.isConnected && document.activeElement === document.body) {
      const cards = [...els.groups.querySelectorAll('.bot-card')];
      const next = cards.find(card => card.dataset.botKey === focusedKey) || cards[0];
      if (next) {
        const summary = next.querySelector('summary');
        if (summary) summary.focus({ preventScroll: true });
      }
    }
  }

  function setBotCrewOpen(open) {
    const expanded = Boolean(open);
    if (els.body) els.body.hidden = !expanded;
    if (els.toggle) {
      els.toggle.setAttribute('aria-expanded', String(expanded));
      setText(els.toggle, expanded ? 'Hide active bots' : 'Show active bots');
    }
  }

  function initBotCrew() {
    if (initialized) return;
    initialized = true;
    els = {
      root: document.getElementById('bot-crew'),
      sub: document.getElementById('bot-crew-sub'),
      count: document.getElementById('bot-crew-count'),
      toggle: document.getElementById('bot-crew-toggle'),
      body: document.getElementById('bot-crew-body'),
      groups: document.getElementById('bot-crew-groups'),
      empty: document.getElementById('bot-crew-empty')
    };
    if (els.toggle) {
      els.toggle.addEventListener('click', () => setBotCrewOpen(els.body ? els.body.hidden : false));
    }
  }

  Object.assign(RT, { initBotCrew, updateBotCrew });
})(window.RoundTable);
