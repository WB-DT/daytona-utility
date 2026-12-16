// Table talk: newest-first feed rendering, day dividers, reply labels, and the archive.
(function (RT) {
  'use strict';

  const {
    AGENT_BY_ID, ARCHIVE_PAGE, SPEAKER_NAMES, agentInitial, agentName, clockTime,
    dateKeyLocal, el, reducedMotion, state
  } = RT;

  function sortNewestFirst(list) {
    const seen = new Set();
    const unique = [];
    (Array.isArray(list) ? list : []).forEach((message, order) => {
      if (!message || typeof message.text !== 'string') return;
      const key = `${message.projectId || ''}|${message.text.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9]+/g, ' ').trim()}`;
      if (!key || seen.has(key)) return;
      seen.add(key);
      unique.push({ message, order });
    });
    const timeOf = message => {
      const value = message.ts ? Date.parse(message.ts) : NaN;
      return Number.isFinite(value) ? value : -Infinity;
    };
    unique.sort((a, b) => {
      const ta = timeOf(a.message);
      const tb = timeOf(b.message);
      if (ta === tb) return a.order - b.order;
      if (ta === -Infinity) return 1;
      if (tb === -Infinity) return -1;
      return tb - ta;
    });
    return unique.map(item => item.message);
  }

  function talkDayLabel(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const key = dateKeyLocal(date);
    const today = new Date();
    if (key === dateKeyLocal(today)) return 'Today';
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    if (key === dateKeyLocal(yesterday)) return 'Yesterday';
    return date.toLocaleDateString([], {
      weekday: 'long', month: 'long', day: 'numeric',
      ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {})
    });
  }

  function replyTargetName(message, messages) {
    if (!message || !message.replyTo) return '';
    const targetId = String(message.replyTo);
    const knownAgent = AGENT_BY_ID.has(targetId) || SPEAKER_NAMES[targetId];
    const targetMessage = messages.find(item => item.id === targetId || item.id.endsWith(`:${targetId}`));
    const targetAgent = targetMessage?.agent || (knownAgent ? targetId : '');
    if (!targetAgent || targetAgent === message.agent) return '';
    return agentName(targetAgent);
  }

  function renderFeed(mode = 'top') {
    const messages = state.messages;
    const active = document.activeElement;
    const focusedItem = active && active.closest ? active.closest('.talk-item') : null;
    const focusedMessageId = focusedItem ? focusedItem.dataset.messageId : '';
    const focusedMore = Boolean(active && active.id === 'talk-more');
    const visibleBefore = el.talkList.querySelectorAll('.talk-item').length;
    const oldTop = el.talkList.scrollTop;
    const oldHeight = el.talkList.scrollHeight;
    let anchor = null;
    if (mode === 'anchor') {
      const listRect = el.talkList.getBoundingClientRect();
      const existing = [...el.talkList.querySelectorAll('.talk-item')].find(item => item.getBoundingClientRect().bottom > listRect.top + 6);
      if (existing?.dataset.messageId) {
        anchor = {
          id: existing.dataset.messageId,
          offset: existing.getBoundingClientRect().top - listRect.top
        };
      }
    }
    if (!messages.length) {
      el.talkList.replaceChildren();
      el.talkEmpty.hidden = false;
      el.talkEmpty.textContent = state.app
        ? 'No updates yet. New feed notes and live updates will appear here, newest first.'
        : 'Start the local folder server to load the team notes.';
      if (focusedMessageId || focusedMore) el.liveToggle.focus({ preventScroll: true });
      return;
    }
    el.talkEmpty.hidden = true;
    const visibleCount = Math.min(Math.max(1, state.visibleCount), messages.length);
    state.visibleCount = visibleCount;
    const fragment = document.createDocumentFragment();
    let previousDay = '';
    messages.slice(0, visibleCount).forEach((message, index) => {
      const dayKey = message.ts ? dateKeyLocal(new Date(message.ts)) : '';
      if (dayKey && dayKey !== previousDay) {
        const divider = document.createElement('li');
        divider.className = 'talk-day';
        divider.dataset.day = dayKey;
        const dayLabel = document.createElement('span');
        dayLabel.textContent = talkDayLabel(message.ts);
        divider.appendChild(dayLabel);
        fragment.appendChild(divider);
        previousDay = dayKey;
      }
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'talk-item';
      button.dataset.index = String(index);
      button.dataset.messageId = message.id;
      button.dataset.agent = message.agent;
      if (message.projectId) button.dataset.app = message.projectId;
      if (state.newIds.has(message.id)) button.classList.add('is-new');
      if (index > 0 && messages[index - 1].agent === message.agent) button.classList.add('is-followup');
      const timeLabel = message.ts ? clockTime(message.ts) : '';

      const avatar = document.createElement('span');
      avatar.className = 'talk-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = agentInitial(message.agent);

      const body = document.createElement('span');
      const meta = document.createElement('span');
      meta.className = 'talk-meta';
      const name = document.createElement('span');
      name.className = 'talk-name';
      name.textContent = agentName(message.agent);
      const time = document.createElement('span');
      time.className = 'talk-time';
      time.textContent = timeLabel;
      if (message.ts) time.title = new Date(message.ts).toLocaleString();
      if (message.projectName) {
        const project = document.createElement('span');
        project.className = 'talk-project';
        project.textContent = message.projectName;
        meta.append(name, project, time);
      } else {
        meta.append(name, time);
      }

      const text = document.createElement('span');
      text.className = 'talk-text';
      text.textContent = message.text;
      const replyName = replyTargetName(message, messages);
      if (replyName) {
        const reply = document.createElement('span');
        reply.className = 'talk-reply';
        reply.textContent = `Replying to ${replyName}`;
        body.append(meta, reply, text);
      } else {
        body.append(meta, text);
      }
      button.append(avatar, body);
      button.addEventListener('click', () => RT.selectMessage(index));
      li.appendChild(button);
      fragment.appendChild(li);
    });
    const archived = messages.length - visibleCount;
    const sentinel = document.createElement('li');
    sentinel.className = `talk-archive-sentinel${archived ? '' : ' is-end'}`;
    const note = document.createElement('span');
    note.id = 'talk-archive-note';
    note.className = 'talk-archive-note';
    note.textContent = archived
      ? `${archived} older update${archived === 1 ? '' : 's'} archived · scroll down to open`
      : 'Start of conversation';
    sentinel.appendChild(note);
    if (archived > 0) {
      const more = document.createElement('button');
      more.type = 'button';
      more.id = 'talk-more';
      more.className = 'talk-more';
      const nextCount = Math.min(ARCHIVE_PAGE, archived);
      more.textContent = `Load ${nextCount} older update${nextCount === 1 ? '' : 's'}`;
      more.setAttribute('aria-label', `Load ${nextCount} older update${nextCount === 1 ? '' : 's'} from the archive`);
      more.addEventListener('click', revealOlder);
      sentinel.appendChild(more);
    }
    fragment.appendChild(sentinel);
    el.talkList.replaceChildren(fragment);
    if (archived > 0) {
      const needed = el.talkList.clientHeight + 40 - el.talkList.scrollHeight;
      if (needed > 0) sentinel.style.minHeight = `${Math.round(sentinel.getBoundingClientRect().height + needed)}px`;
    }
    if (mode === 'anchor') {
      const anchored = anchor
        ? [...el.talkList.querySelectorAll('.talk-item')].find(item => item.dataset.messageId === anchor.id)
        : null;
      if (anchored) {
        const listRect = el.talkList.getBoundingClientRect();
        const shift = (anchored.getBoundingClientRect().top - listRect.top) - anchor.offset;
        el.talkList.scrollTop = Math.max(0, el.talkList.scrollTop + shift);
      } else {
        el.talkList.scrollTop = oldTop + Math.max(0, el.talkList.scrollHeight - oldHeight);
      }
    } else if (mode === 'keep') el.talkList.scrollTop = oldTop;
    else el.talkList.scrollTop = 0;
    if (focusedMessageId) {
      const sameItem = [...el.talkList.querySelectorAll('.talk-item')].find(item => item.dataset.messageId === focusedMessageId);
      const fallback = sameItem || el.talkList.querySelector('.talk-item') || el.talkList.querySelector('#talk-more');
      if (fallback) fallback.focus({ preventScroll: true });
    } else if (focusedMore) {
      const moreAgain = el.talkList.querySelector('#talk-more');
      const fallback = moreAgain || el.talkList.querySelector(`.talk-item[data-index="${visibleBefore}"]`) || el.talkList.querySelector('.talk-item');
      if (fallback) fallback.focus({ preventScroll: true });
    }
    updateActiveTalkItem(false);
  }

  function revealOlder() {
    if (state.visibleCount >= state.messages.length) return;
    state.visibleCount = Math.min(state.messages.length, state.visibleCount + ARCHIVE_PAGE);
    renderFeed('keep');
  }

  function updateActiveTalkItem(scroll) {
    const items = [...el.talkList.querySelectorAll('.talk-item')];
    items.forEach(item => {
      const index = Number(item.dataset.index);
      const active = !state.override && index === state.activeIndex;
      if (item.classList.contains('is-active') !== active) item.classList.toggle('is-active', active);
      if (active) {
        if (item.getAttribute('aria-current') !== 'true') item.setAttribute('aria-current', 'true');
      } else if (item.hasAttribute('aria-current')) {
        item.removeAttribute('aria-current');
      }
    });
    if (!scroll || state.override) return;
    const active = el.talkList.querySelector(`.talk-item[data-index="${state.activeIndex}"]`);
    if (!active) return;
    const itemRect = active.getBoundingClientRect();
    const listRect = el.talkList.getBoundingClientRect();
    if (itemRect.top < listRect.top || itemRect.bottom > listRect.bottom) {
      el.talkList.scrollTo({
        top: Math.max(0, el.talkList.scrollTop + (itemRect.top - listRect.top) - 8),
        behavior: reducedMotion.matches ? 'auto' : 'smooth'
      });
    }
  }


  Object.assign(RT, { sortNewestFirst, renderFeed, revealOlder, updateActiveTalkItem });
})(window.RoundTable);
