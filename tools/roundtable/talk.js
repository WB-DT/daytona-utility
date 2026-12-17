// Table talk: newest-first feed rendering, day dividers, reply labels, and the archive.
(function (RT) {
  'use strict';

  const {
    API_BASE, AGENT_BY_ID, ARCHIVE_PAGE, SPEAKER_NAMES, agentName, clockTime,
    dateKeyLocal, el, messageAuthor, messageInitial, reducedMotion, setText, state
  } = RT;
  let storyId = '';
  let storyScope = '';
  let storyOpenSeq = 0;
  let shotTrigger = null;

  function sortNewestFirst(list) {
    const seen = new Set();
    const unique = [];
    (Array.isArray(list) ? list : []).forEach((message, order) => {
      if (!message || typeof message.text !== 'string') return;
      // The server merges same-text copies of one message. Keep every distinct
      // message id so repeated check-ins at later times stay in the feed.
      const key = message.id ? `${message.projectId || ''}|${message.id}` : '';
      if (key) {
        if (seen.has(key)) return;
        seen.add(key);
      }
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

  function screenshotUrl(message, src) {
    const appId = message.projectId || state.appId;
    if (!appId || appId === 'all' || !src) return '';
    return `${API_BASE}/api/media?app=${encodeURIComponent(appId)}&path=${encodeURIComponent(src)}&v=${storyOpenSeq}`;
  }

  function showStoryFrame(slot, message, shots) {
    const frame = el.talkBoard.querySelector(`.talk-frame[data-shot="${slot}"]`);
    if (!frame) return;
    const shot = shots && shots[slot];
    const img = frame.querySelector('[data-shot-img]');
    const caption = frame.querySelector('[data-shot-caption]');
    const error = frame.querySelector('[data-shot-error]');
    const openButton = frame.querySelector('[data-shot-open]');
    const zoom = frame.querySelector('.talk-frame-zoom');
    const label = slot === 'before' ? 'Before' : 'After';
    const text = shot && shot.alt ? shot.alt : `${label} the update`;
    setText(caption, text);
    const url = shot ? screenshotUrl(message, shot.src) : '';
    if (url) {
      const current = img.getAttribute('src') || '';
      if (current !== url) {
        frame.classList.remove('is-missing');
        error.hidden = true;
        error.textContent = '';
        img.setAttribute('src', url);
      } else if (frame.classList.contains('is-missing')) {
        img.hidden = true;
        openButton.disabled = true;
        zoom.hidden = true;
        return;
      }
      img.alt = text;
      img.hidden = false;
      openButton.disabled = false;
      openButton.setAttribute('aria-label', `Open full size: ${text}`);
      zoom.hidden = false;
      return;
    }
    frame.classList.remove('is-missing');
    img.removeAttribute('src');
    img.alt = '';
    img.hidden = true;
    openButton.disabled = true;
    openButton.removeAttribute('aria-label');
    zoom.hidden = true;
    error.hidden = false;
    error.textContent = shot ? `${label} screenshot is not available.` : `No ${slot} screenshot is attached.`;
  }

  function closeShotDialog() {
    if (el.shotDialog && el.shotDialog.open) el.shotDialog.close();
  }

  function openShotDialog(trigger) {
    const frame = trigger && trigger.closest ? trigger.closest('.talk-frame') : null;
    if (!frame || !el.shotDialog || frame.classList.contains('is-missing')) return;
    const img = frame.querySelector('[data-shot-img]');
    const src = img.getAttribute('src');
    if (!src || img.hidden || !img.naturalWidth) return;
    const label = frame.dataset.shot === 'before' ? 'Before' : 'After';
    shotTrigger = trigger;
    setText(el.shotDialogTitle, `${label} screenshot`);
    el.shotDialogImg.setAttribute('src', src);
    el.shotDialogImg.alt = img.alt || `${label} screenshot`;
    const caption = frame.querySelector('[data-shot-caption]').textContent || '';
    setText(el.shotDialogCaption, caption);
    el.shotDialogCaption.hidden = !caption;
    el.shotDialog.showModal();
  }

  function renderStoryboard(message, resetScroll = false) {
    if (!message) return;
    const shots = message.screenshots || {};
    setText(el.talkBoardAvatar, messageInitial(message));
    if (el.talkBoardAvatar.dataset.agent !== message.agent) el.talkBoardAvatar.dataset.agent = message.agent;
    setText(el.talkBoardBy, messageAuthor(message));
    if (el.talkBoardBy) el.talkBoardBy.title = message.session ? `Session ${message.session}` : '';
    const projectLabel = [message.projectName, message.role].filter(Boolean).join(' · ');
    setText(el.talkBoardProject, projectLabel);
    el.talkBoardProject.hidden = !projectLabel;
    setText(el.talkBoardTime, message.ts ? clockTime(message.ts) : '');
    if (message.ts) el.talkBoardTime.title = new Date(message.ts).toLocaleString();
    setText(el.talkBoardText, message.text);
    showStoryFrame('before', message, shots);
    showStoryFrame('after', message, shots);
    el.talkBoardEmpty.hidden = Boolean(shots.before || shots.after);
    if (resetScroll) el.talkBoard.scrollTop = 0;
  }

  function openStoryboard(messageId) {
    const message = state.messages.find(item => item.id === messageId);
    if (!message) return;
    storyId = message.id;
    storyScope = state.appId || '';
    storyOpenSeq += 1;
    el.talkBoard.querySelectorAll('.talk-frame').forEach(frame => {
      frame.classList.remove('is-missing');
      const img = frame.querySelector('[data-shot-img]');
      if (img) img.removeAttribute('src');
    });
    renderStoryboard(message, true);
    el.talkPanel.hidden = true;
    el.talkBoard.hidden = false;
    el.talkCard.classList.add('is-storyboard');
    el.talkCard.setAttribute('aria-labelledby', 'talk-board-title');
    el.liveRegion.textContent = `Storyboard for ${messageAuthor(message)}. ${message.text}`;
    if (el.talkBoardBack) el.talkBoardBack.focus({ preventScroll: true });
  }

  function closeStoryboard(returnFocus = true) {
    if (!el.talkBoard || el.talkBoard.hidden) {
      storyId = '';
      storyScope = '';
      return;
    }
    const hadFocus = el.talkBoard.contains(document.activeElement) || Boolean(el.shotDialog && el.shotDialog.open);
    const targetId = storyId;
    storyId = '';
    storyScope = '';
    if (el.shotDialog && el.shotDialog.open) {
      shotTrigger = null;
      el.shotDialog.close();
    }
    el.talkBoard.hidden = true;
    el.talkPanel.hidden = false;
    el.talkCard.classList.remove('is-storyboard');
    el.talkCard.setAttribute('aria-labelledby', 'talk-title');
    if (!returnFocus && !hadFocus) return;
    const items = [...el.talkList.querySelectorAll('.talk-item')];
    const target = items.find(item => item.dataset.messageId === targetId) || items[0] || el.liveToggle;
    if (target) target.focus({ preventScroll: false });
  }

  function syncStoryboard() {
    if (!storyId) return;
    const message = state.messages.find(item => item.id === storyId);
    const scopeChanged = (state.appId || '') !== storyScope;
    if (!message || scopeChanged || el.talkBoard.hidden) {
      closeStoryboard(false);
      return;
    }
    renderStoryboard(message, false);
  }

  function initTalkBoard() {
    if (!el.talkBoard || !el.talkBoardBack) return;
    el.talkBoardBack.addEventListener('click', () => closeStoryboard(true));
    el.talkBoard.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || el.talkBoard.hidden) return;
      event.preventDefault();
      closeStoryboard(true);
    });
    el.talkBoard.querySelectorAll('[data-shot-open]').forEach(button => {
      button.addEventListener('click', () => openShotDialog(button));
    });
    if (el.shotDialog) {
      el.shotDialogClose.addEventListener('click', closeShotDialog);
      el.shotDialog.addEventListener('click', event => { if (event.target === el.shotDialog) closeShotDialog(); });
      el.shotDialog.addEventListener('close', () => {
        const trigger = shotTrigger;
        shotTrigger = null;
        if (trigger && !trigger.disabled && trigger.isConnected) trigger.focus({ preventScroll: false });
        else if (!el.talkBoard.hidden && el.talkBoardBack) el.talkBoardBack.focus({ preventScroll: true });
      });
    }
    el.talkBoard.querySelectorAll('.talk-frame').forEach(frame => {
      const img = frame.querySelector('[data-shot-img]');
      img.addEventListener('error', () => {
        if (!img.getAttribute('src')) return;
        img.hidden = true;
        frame.classList.add('is-missing');
        const openButton = frame.querySelector('[data-shot-open]');
        if (openButton) openButton.disabled = true;
        const zoom = frame.querySelector('.talk-frame-zoom');
        if (zoom) zoom.hidden = true;
        const error = frame.querySelector('[data-shot-error]');
        if (error) {
          error.hidden = false;
          error.textContent = `${frame.dataset.shot === 'before' ? 'Before' : 'After'} screenshot could not load. Close and reopen to try again.`;
        }
      });
    });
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
      syncStoryboard();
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
      if (index > 0 && messages[index - 1].agent === message.agent && (messages[index - 1].author || '') === (message.author || '') && (messages[index - 1].session || '') === (message.session || '')) button.classList.add('is-followup');
      const timeLabel = message.ts ? clockTime(message.ts) : '';
      const shots = message.screenshots || {};
      const shotCount = (shots.before ? 1 : 0) + (shots.after ? 1 : 0);

      const avatar = document.createElement('span');
      avatar.className = 'talk-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = messageInitial(message);

      const body = document.createElement('span');
      const meta = document.createElement('span');
      meta.className = 'talk-meta';
      const name = document.createElement('span');
      name.className = 'talk-name';
      name.textContent = messageAuthor(message);
      if (message.session) name.title = `Session ${message.session}`;
      const time = document.createElement('span');
      time.className = 'talk-time';
      time.textContent = timeLabel;
      if (message.ts) time.title = new Date(message.ts).toLocaleString();
      meta.append(name);
      if (message.role) {
        const role = document.createElement('span');
        role.className = 'talk-role';
        role.textContent = message.role;
        meta.append(role);
      }
      if (message.projectName) {
        const project = document.createElement('span');
        project.className = 'talk-project';
        project.textContent = message.projectName;
        meta.append(project);
      }
      meta.append(time);
      if (shotCount) {
        const badge = document.createElement('span');
        badge.className = 'talk-shots';
        badge.textContent = shotCount === 2 ? 'Before + after' : (shots.before ? 'Before' : 'After');
        meta.append(badge);
      }
      button.title = shotCount ? 'Open the before and after storyboard' : 'Open storyboard';
      button.setAttribute('aria-controls', 'talk-board');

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
      button.addEventListener('click', () => {
        RT.selectMessage(index);
        RT.openStoryboard(message.id);
      });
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
    syncStoryboard();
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


  Object.assign(RT, { sortNewestFirst, renderFeed, revealOlder, updateActiveTalkItem, openStoryboard, closeStoryboard, initTalkBoard });
})(window.RoundTable);
