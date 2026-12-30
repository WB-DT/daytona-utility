/* Daytona CRM interaction layer for the redacted workspace copy.
   Adds quick views, a call-flow strip, a tools menu and filter disclosure.
   All account, call, note, email, history and modal logic stays in the host app. */
(function () {
  'use strict';

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function clean(value) { return String(value == null ? '' : value).replace(/\s+/g, ' ').trim(); }
  function textOf(selector) {
    var node = $(selector);
    return node ? clean(node.textContent) : '';
  }
  function isPlaceholder(value) {
    var text = clean(value);
    return !text || text === '--' || text === '—' || text === 'Select...';
  }
  function notify(title, detail, type) {
    if (typeof window.showToast === 'function') {
      try {
        if (detail) window.showToast(title, detail, type || 'info');
        else window.showToast(title, type || 'info');
        return;
      } catch (error) { /* fall through */ }
    }
    var host = document.getElementById('toastRegion');
    if (!host) return;
    var node = document.createElement('div');
    node.className = 'toast ' + (type || 'info');
    node.textContent = detail ? title + ' ' + detail : title;
    host.appendChild(node);
    setTimeout(function () { node.remove(); }, 4500);
  }

  var QUICK_VIEWS = {
    all: null,
    followup: ['filter-followup'],
    nonotes: ['filter-nonotes'],
    'recent-email': ['filter-emailed-7d'],
    intro: ['filter-has-intro']
  };
  function updateQuickViewUI(active) {
    $all('.crm-qv').forEach(function (button) {
      var on = button.getAttribute('data-crm-view') === active;
      if (button.classList.contains('is-active') !== on) button.classList.toggle('is-active', on);
      if (button.getAttribute('aria-pressed') !== String(on)) button.setAttribute('aria-pressed', String(on));
    });
  }

  var GALLERY_FILTER_SELECTOR = '.filter-action-chk, #filter-bar-container input[type="checkbox"], #filter-mgrnotes';

  // One owner for "is a gallery filter on": checkboxes plus the search box.
  function checkedGalleryFilters() {
    var boxes = $all(GALLERY_FILTER_SELECTOR).filter(function (box) { return box.checked; });
    return {
      ids: boxes.filter(function (box) { return !box.classList.contains('filter-action-chk'); }).map(function (box) { return box.id; }),
      action: boxes.some(function (box) { return box.classList.contains('filter-action-chk'); })
    };
  }

  function galleryFilterState() {
    var search = document.getElementById('search-bar');
    var query = search ? clean(search.value) : '';
    var checked = checkedGalleryFilters();
    var pills = checked.ids.length > 0 || checked.action;
    return { active: !!query || pills, searchOnly: !!query && !pills, checked: checked };
  }

  function syncQuickViewFromFilters() {
    var checked = galleryFilterState().checked;
    var active = '';
    if (!checked.ids.length && !checked.action) {
      active = 'all';
    } else if (!checked.action && checked.ids.length) {
      Object.keys(QUICK_VIEWS).forEach(function (view) {
        var ids = QUICK_VIEWS[view];
        if (ids && ids.length === checked.ids.length && ids.every(function (id) { return checked.ids.indexOf(id) >= 0; })) active = view;
      });
    }
    updateQuickViewUI(active);
  }

  function buildEmptyState(total, searchOnly) {
    var wrap = document.createElement('div');
    wrap.className = 'crm-empty-state';
    wrap.setAttribute('role', 'status');
    var countText = total > 0 ? 'None of the ' + total + ' accounts match. ' : '';
    wrap.innerHTML =
      '<i class="fas fa-filter" aria-hidden="true"></i>' +
      '<strong>' + (searchOnly ? 'No accounts match this search' : 'No accounts match these filters') + '</strong>' +
      '<span>' + countText + (searchOnly ? 'Try a company, contact or account number.' : 'Clear the filters to see the full list again.') + '</span>' +
      '<button type="button" class="crm-empty-clear">' + (searchOnly ? 'Clear search' : 'Clear filters') + '</button>';
    return wrap;
  }

  // The host prints "(0 of 0 visible)" and a bare "No records found." when a filter hides every
  // account, and "(30 of 36 visible)" when more matches exist than the 30-card page. Replace that
  // with the full picture (shown / matching / total) and a way back when nothing matches.
  function fixGalleryEmptyState() {
    var list = document.getElementById('record-gallery-list');
    if (!list) return;
    if (/Records not loaded/i.test(list.textContent || '')) return;
    var countEl = document.getElementById('gallery-visible-count');
    var filter = galleryFilterState();
    var hasCards = !!list.querySelector('.gallery-item');
    var total = parseInt(clean(textOf('#stat-total')).replace(/[^\d]/g, ''), 10);
    if (isNaN(total)) total = 0;
    if (filter.active && !hasCards) {
      if (!list.querySelector('.crm-empty-state')) {
        list.innerHTML = '';
        list.appendChild(buildEmptyState(total, filter.searchOnly));
      }
      if (countEl) setText(countEl, total > 0 ? '(0 matching of ' + total + ' accounts)' : '(0 matching)');
      return;
    }
    if (filter.active && hasCards && countEl && total > 0) {
      var match = clean(countEl.textContent).match(/^\((\d+) of (\d+) visible\)$/);
      if (match) setText(countEl, '(' + match[1] + ' of ' + match[2] + ' matching \u00b7 ' + total + ' total)');
    }
  }

  function refreshGalleryOutcome() {
    syncQuickViewFromFilters();
    fixGalleryEmptyState();
  }

  function applyQuickView(view) {
    if (!Object.prototype.hasOwnProperty.call(QUICK_VIEWS, view)) return;
    if (view === 'all' && typeof window.clearAllFilters === 'function') {
      window.clearAllFilters();
    } else {
      $all(GALLERY_FILTER_SELECTOR).forEach(function (box) { box.checked = false; });
      (QUICK_VIEWS[view] || []).forEach(function (id) {
        var box = document.getElementById(id);
        if (box) box.checked = true;
      });
      if (typeof window.filterAndSortGallery === 'function') window.filterAndSortGallery();
    }
    updateQuickViewUI(view);
  }

  function scrubBrandText(value) {
    if (typeof value !== 'string') return value;
    return value
      .replace(/Reconnect ACT now\?/g, 'Reconnect now?')
      .replace(/Reconnect ACT/g, 'Reconnect')
      .replace(/used by ACT\?/g, 'used by Daytona CRM?')
      .replace(/\bACT\b/g, 'Daytona CRM');
  }

  function scrubDiagnosticString(value) {
    if (typeof value !== 'string') return value;
    return scrubBrandText(value)
      .replace(/ACT\d+_Email_Assets\.payload\.txt/gi, 'Daytona CRM email assets')
      .replace(/\[redacted\]/gi, '')
      .replace(/ACT(?=[_.-])/g, 'Daytona_CRM')
      .replace(/act(?=[._])/g, 'daytona');
  }

  function scrubDiagnosticValue(value) {
    if (Array.isArray(value)) return value.map(scrubDiagnosticValue);
    if (value && typeof value === 'object') {
      var out = {};
      Object.keys(value).forEach(function (key) {
        out[scrubDiagnosticString(key)] = scrubDiagnosticValue(value[key]);
      });
      return out;
    }
    return scrubDiagnosticString(value);
  }

  function installDiagnosticsGuard() {
    if (typeof window.collectActPerformanceDiagnostics !== 'function' || window.collectActPerformanceDiagnostics.__crmBrandWrapped) return;
    var nativeCollect = window.collectActPerformanceDiagnostics;
    var wrappedCollect = function () {
      return Promise.resolve(nativeCollect.apply(this, arguments)).then(scrubDiagnosticValue);
    };
    wrappedCollect.__crmBrandWrapped = true;
    window.collectActPerformanceDiagnostics = wrappedCollect;
  }

  function installBrandGuards() {
    if (document.documentElement.getAttribute('data-crm-brand-guards') === 'true') return;
    if (typeof window.showToast === 'function' && !window.showToast.__crmBrandWrapped) {
      var nativeToast = window.showToast;
      var wrappedToast = function (title, message, type, actions, lifetime) {
        return nativeToast.call(this, scrubBrandText(title), scrubBrandText(message), type, actions, lifetime);
      };
      wrappedToast.__crmBrandWrapped = true;
      window.showToast = wrappedToast;
    }
    ['confirm', 'alert', 'prompt'].forEach(function (name) {
      var nativeFn = window[name];
      if (typeof nativeFn !== 'function' || nativeFn.__crmBrandWrapped) return;
      var wrapped = function (message) {
        var args = Array.prototype.slice.call(arguments);
        if (typeof args[0] === 'string') args[0] = scrubBrandText(args[0]);
        return nativeFn.apply(window, args);
      };
      wrapped.__crmBrandWrapped = true;
      try { window[name] = wrapped; } catch (error) { /* keep native dialog */ }
    });
    if (typeof HTMLAnchorElement !== 'undefined' && !HTMLAnchorElement.prototype.__crmDownloadRenamed) {
      var nativeAnchorClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        var name = this.getAttribute('download');
        if (name && /^ACT[_-]/i.test(name)) this.setAttribute('download', name.replace(/^ACT/i, 'Daytona_CRM'));
        return nativeAnchorClick.apply(this, arguments);
      };
      HTMLAnchorElement.prototype.__crmDownloadRenamed = true;
    }
    installDiagnosticsGuard();
    document.documentElement.setAttribute('data-crm-brand-guards', 'true');
  }

  function bindClick(selector, handler) {
    var node = $(selector);
    if (!node || node.dataset.crmBound === '1') return;
    node.dataset.crmBound = '1';
    node.addEventListener('click', handler);
  }

  function setText(node, value) {
    if (node && node.textContent !== value) node.textContent = value;
  }

  function setStep(name, state, detail) {
    var step = $('.crm-step[data-crm-step="' + name + '"]');
    if (!step) return;
    if (step.classList.contains('is-done') !== (state === 'done')) step.classList.toggle('is-done', state === 'done');
    if (step.classList.contains('is-active') !== (state === 'active')) step.classList.toggle('is-active', state === 'active');
    var label = $('small', step);
    if (label && detail != null) setText(label, detail);
  }

  // Let the call note grow with its text so a long note stays easy to read.
  function resizeNoteInput() {
    var note = document.getElementById('qb-notes-input');
    if (!note) return;
    var compact = !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches);
    var minHeight = compact ? 104 : 92;
    var maxHeight = 360;
    note.style.setProperty('height', 'auto', 'important');
    var contentHeight = note.scrollHeight;
    var nextHeight = Math.max(minHeight, Math.min(contentHeight, maxHeight));
    note.style.setProperty('height', nextHeight + 'px', 'important');
    note.style.setProperty('min-height', minHeight + 'px', 'important');
    note.style.setProperty('max-height', maxHeight + 'px', 'important');
    note.style.setProperty('overflow-y', contentHeight > maxHeight + 1 ? 'auto' : 'hidden', 'important');
  }

  function syncCallFlow() {
    var flow = document.getElementById('crm-callflow');
    if (!flow) return;
    resizeNoteInput();
    var company = textOf('#acct-company');
    var accountNumber = textOf('#acct-number-header');
    var selected = !!company && !isPlaceholder(company);
    var action = textOf('#form-action-value');
    var phoneInput = document.getElementById('contact-phone-primary');
    var emailInput = document.getElementById('contact-email-most');
    var notesInput = document.getElementById('qb-notes-input');
    var followInput = document.getElementById('follow-up-date');
    var phone = phoneInput ? clean(phoneInput.value) : '';
    var email = emailInput ? clean(emailInput.value) : '';
    var notes = notesInput ? clean(notesInput.value) : '';
    var follow = followInput ? clean(followInput.value) : '';
    var hasPhone = !!phone && phone.replace(/\D/g, '').length >= 7;
    var hasEmail = !!email && email.indexOf('@') > 0;
    var dirty = !!window.hasUnsavedChanges;

    var accountTitle = $('#crm-flow-account');
    var meta = $('#crm-flow-meta');
    var chip = $('#crm-flow-action');
    var saveBtn = $('#crm-save-btn');

    setText(accountTitle, selected ? company : 'Choose an account');
    setText(meta, selected
      ? [accountNumber && !isPlaceholder(accountNumber) ? accountNumber : '', 'Notes, follow-up and save in one flow'].filter(Boolean).join(' · ')
      : 'Pick a record from the list to start the call flow.');
    setText(chip, selected && action && !isPlaceholder(action) ? action : 'No action');
    if (saveBtn) {
      var nextDisabled = !(selected && dirty);
      var nextDirty = !!(selected && dirty);
      var nextTitle = !selected ? 'Select an account first' : (dirty ? 'Save note and field changes' : 'No unsaved changes');
      if (saveBtn.disabled !== nextDisabled) saveBtn.disabled = nextDisabled;
      if (saveBtn.classList.contains('is-dirty') !== nextDirty) saveBtn.classList.toggle('is-dirty', nextDirty);
      if (saveBtn.title !== nextTitle) saveBtn.title = nextTitle;
    }

    setStep('account', selected ? 'done' : 'active', selected ? 'Account selected' : 'Pick from the list');
    if (!selected) {
      setStep('contact', 'pending', 'Phone and email');
      setStep('notes', 'pending', 'Add call notes');
      setStep('next', 'pending', 'Set a follow-up');
      return;
    }
    setStep('contact', hasPhone || hasEmail ? 'done' : 'active', hasPhone ? phone : (hasEmail ? email : 'No phone or email on file'));
    setStep('notes', notes ? 'done' : 'active', notes ? (dirty ? 'Draft ready to save' : 'Note added') : 'Add call notes');
    setStep('next', follow ? 'done' : 'pending', follow ? 'Follow-up ' + follow : 'Set a follow-up');
  }

  var syncQueued = false;
  function scheduleSync() {
    if (syncQueued) return;
    syncQueued = true;
    (window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); })(function () {
      syncQueued = false;
      syncCallFlow();
    });
  }

  function bindStepActions() {
    $all('.crm-step').forEach(function (step) {
      if (step.dataset.crmBound === '1') return;
      step.dataset.crmBound = '1';
      step.addEventListener('click', function () {
        var action = step.getAttribute('data-crm-step');
        if (action === 'account') {
          var search = document.getElementById('search-bar');
          if (search) { search.focus(); search.select && search.select(); }
          var gallery = document.getElementById('record-gallery-list');
          if (gallery && gallery.scrollIntoView) gallery.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          return;
        }
        if (action === 'contact') {
          var phoneInput = document.getElementById('contact-phone-primary');
          var emailInput = document.getElementById('contact-email-most');
          var phone = phoneInput ? clean(phoneInput.value) : '';
          var email = emailInput ? clean(emailInput.value) : '';
          var value = phone && phone.replace(/\D/g, '').length >= 7 ? phone : (email.indexOf('@') > 0 ? email : '');
          if (!value) {
            notify('No contact details', 'This account has no phone number or email on file.', 'warning');
            return;
          }
          var copied = function () { notify('Copied to clipboard', value, 'success'); };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(value).then(copied).catch(function () {
              notify('Contact details', value, 'info');
            });
          } else {
            notify('Contact details', value, 'info');
          }
          return;
        }
        if (action === 'notes') {
          var notesInput = document.getElementById('qb-notes-input');
          if (!notesInput) return;
          if (notesInput.disabled) { notify('Select an account first', 'Pick a record from the list to add notes.', 'warning'); return; }
          if (notesInput.scrollIntoView) notesInput.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          notesInput.focus();
          notesInput.select && notesInput.select();
          return;
        }
        if (action === 'next') {
          var followInput = document.getElementById('follow-up-date');
          if (!followInput) return;
          if (followInput.disabled) { notify('Select an account first', 'Pick a record from the list to schedule a follow-up.', 'warning'); return; }
          if (followInput.scrollIntoView) followInput.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          followInput.focus();
          try { if (typeof followInput.showPicker === 'function') followInput.showPicker(); } catch (error) { /* focus is enough */ }
        }
      });
    });
  }

  function bindToolsMenu() {
    var button = document.getElementById('crm-tools-btn');
    var panel = document.getElementById('topbar-utility-controls');
    if (!button || !panel) return;
    button.setAttribute('aria-haspopup', 'dialog');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Tools');
    function closeTools(returnFocus) {
      document.body.classList.remove('crm-tools-open');
      button.setAttribute('aria-expanded', 'false');
      if (returnFocus) button.focus();
    }
    if (button.dataset.crmToolsBound === '1') return;
    button.dataset.crmToolsBound = '1';
    button.addEventListener('click', function (event) {
      event.stopPropagation();
      var open = document.body.classList.toggle('crm-tools-open');
      button.setAttribute('aria-expanded', String(open));
      if (open) {
        var rect = button.getBoundingClientRect();
        var width = Math.min(330, window.innerWidth - 24);
        panel.style.setProperty('left', Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) + 'px', 'important');
        panel.style.setProperty('top', Math.round(rect.bottom + 8) + 'px', 'important');
        var first = panel.querySelector('input:not([disabled]), button:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (first) setTimeout(function () { if (document.body.classList.contains('crm-tools-open')) first.focus(); }, 0);
      }
    });
    document.addEventListener('click', function (event) {
      if (!document.body.classList.contains('crm-tools-open')) return;
      if (panel.contains(event.target) || button.contains(event.target)) return;
      closeTools(false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || !document.body.classList.contains('crm-tools-open')) return;
      closeTools(true);
    });
  }

  var themeSwitchTimer = null;

  // Mirrors the CSS rule body[data-theme]:not([data-theme="modern"]): every non-modern theme is dark.
  function isDarkTheme() {
    var theme = clean(document.body.getAttribute('data-theme')).toLowerCase();
    return document.body.hasAttribute('data-theme') && theme !== 'modern';
  }

  function syncThemeButton() {
    var button = document.getElementById('theme-toggle-btn');
    if (!button) return;
    var dark = isDarkTheme();
    button.setAttribute('aria-pressed', String(dark));
    button.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    button.title = dark ? 'Switch to light theme' : 'Switch to dark theme';
    var icon = button.querySelector('i');
    if (icon) {
      var next = dark ? 'fas fa-sun' : 'fas fa-moon';
      if (icon.className !== next) icon.className = next;
    }
  }

  function makeMemoryStore() {
    var data = {};
    var store = {
      getItem: function (key) { key = String(key); return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
      setItem: function (key, value) { data[String(key)] = String(value); },
      removeItem: function (key) { delete data[String(key)]; },
      clear: function () { data = {}; },
      key: function (index) { var keys = Object.keys(data); return index >= 0 && index < keys.length ? keys[index] : null; }
    };
    Object.defineProperty(store, 'length', { get: function () { return Object.keys(data).length; } });
    return store;
  }

  // If the browser blocks storage (private mode, full quota, locked-down iframe), the host init
  // reads and writes localStorage without guards and stops before the records load. Add an
  // in-memory fallback to the Storage methods so the workspace still opens; data lasts until
  // the tab closes. Reads and writes that the browser allows still use the native storage.
  function installStorageFallback() {
    if (window.__crmStorageFallback) return;
    window.__crmStorageFallback = true;
    var proto = window.Storage && window.Storage.prototype;
    if (proto && !proto.__crmStoragePatched) {
      try {
        var nativeGet = proto.getItem, nativeSet = proto.setItem, nativeRemove = proto.removeItem, nativeClear = proto.clear;
        var memories = typeof WeakMap === 'function' ? new WeakMap() : null;
        var memoryFor = function (store) {
          if (!memories || !store || typeof store !== 'object') return null;
          var mem = memories.get(store);
          if (!mem) { mem = makeMemoryStore(); memories.set(store, mem); }
          return mem;
        };
        var existingMemory = function (store) { return memories && store && typeof store === 'object' ? memories.get(store) || null : null; };
        proto.getItem = function (key) {
          var value = null;
          try { value = nativeGet.call(this, key); } catch (error) { /* fall through to memory */ }
          if (value !== null && value !== undefined) return value;
          var mem = memoryFor(this);
          return mem ? mem.getItem(key) : null;
        };
        proto.setItem = function (key, value) {
          try { return nativeSet.call(this, key, value); }
          catch (error) { var mem = memoryFor(this); if (mem) mem.setItem(key, value); }
        };
        proto.removeItem = function (key) {
          try { nativeRemove.call(this, key); } catch (error) { /* blocked: clean the memory copy below */ }
          var mem = existingMemory(this);
          if (mem) mem.removeItem(key);
        };
        proto.clear = function () {
          try { nativeClear.call(this); } catch (error) { /* blocked: clean the memory copy below */ }
          var mem = existingMemory(this);
          if (mem) mem.clear();
        };
        proto.__crmStoragePatched = true;
      } catch (error) { /* Storage.prototype is locked; the getter fallback below still runs */ }
    }
    // Some locked-down frames throw on the window.localStorage getter itself; swap in a memory store.
    ['localStorage', 'sessionStorage'].forEach(function (kind) {
      try { window[kind].getItem('__crm_storage_probe__'); return; }
      catch (error) { /* the getter throws: fall through */ }
      var shim = makeMemoryStore();
      try {
        Object.defineProperty(window, kind, { configurable: true, get: function () { return shim; } });
      } catch (error) { /* keep the native store if it cannot be replaced */ }
    });
  }

  // Wraps the host theme APIs. Must run before the host DOMContentLoaded init: if browser
  // storage is blocked, the native loadSavedTheme throws and stops the rest of host setup.
  function wrapThemeStorage() {
    try {
      if (typeof window.loadSavedTheme === 'function' && !window.loadSavedTheme.__crmThemeSafe) {
        var nativeLoadSavedTheme = window.loadSavedTheme;
        var safeLoadSavedTheme = function () {
          try {
            return nativeLoadSavedTheme.apply(this, arguments);
          } catch (error) {
            if (!document.body.hasAttribute('data-theme')) document.body.setAttribute('data-theme', 'modern');
          } finally {
            syncThemeButton();
          }
        };
        safeLoadSavedTheme.__crmThemeSafe = true;
        window.loadSavedTheme = safeLoadSavedTheme;
      }
      if (typeof window.toggleThemeMode === 'function' && !window.toggleThemeMode.__crmThemeWrapped) {
        var nativeToggleThemeMode = window.toggleThemeMode;
        var wrappedToggleThemeMode = function () {
          var current = clean(document.body.getAttribute('data-theme')).toLowerCase();
          // The host toggle only knows midnight <-> modern; any other dark theme goes straight to light.
          if (isDarkTheme() && current !== 'midnight') {
            document.body.setAttribute('data-theme', 'modern');
            try { localStorage.setItem('daytona_user_theme', 'modern'); } catch (error) { /* storage can be blocked */ }
            syncThemeButton();
            return;
          }
          try {
            return nativeToggleThemeMode.apply(this, arguments);
          } catch (error) {
            // Storage can block the saved preference after the theme flips; keep the flip and sync below.
          } finally {
            syncThemeButton();
          }
        };
        wrappedToggleThemeMode.__crmThemeWrapped = true;
        window.toggleThemeMode = wrappedToggleThemeMode;
      }
    } catch (error) { /* host theme APIs are locked; native behavior stays */ }
    syncThemeButton();
  }

  function bindThemeToggle() {
    var button = document.getElementById('theme-toggle-btn');
    if (button && button.dataset.crmThemeBound !== '1') {
      button.dataset.crmThemeBound = '1';
      button.addEventListener('click', function () {
        document.documentElement.classList.add('crm-theme-switching');
        if (themeSwitchTimer) clearTimeout(themeSwitchTimer);
        themeSwitchTimer = setTimeout(function () {
          document.documentElement.classList.remove('crm-theme-switching');
        }, 220);
        setTimeout(syncThemeButton, 0);
      });
    }
    wrapThemeStorage();
  }

  function setFiltersOpen(open) {
    document.body.classList.toggle('crm-filters-open', !!open);
    var toggle = document.getElementById('crm-filter-toggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(!!open));
      toggle.textContent = open ? 'Hide filters' : 'All filters';
      toggle.title = open ? 'Hide the extra filters' : 'Open more filters: follow-up, notes and email';
    }
  }

  function syncSortDropdownWidth() {
    var select = document.getElementById('sort-dropdown');
    if (!select) return;
    var option = select.options[select.selectedIndex];
    var label = option ? option.text : select.value;
    if (!label) return;
    var styles = window.getComputedStyle(select);
    var canvas = syncSortDropdownWidth._canvas || (syncSortDropdownWidth._canvas = document.createElement('canvas'));
    var context = canvas.getContext && canvas.getContext('2d');
    if (!context) return;
    context.font = styles.font || [styles.fontWeight, styles.fontSize, styles.fontFamily].join(' ');
    var textWidth = context.measureText(label).width;
    var padLeft = parseFloat(styles.paddingLeft) || 0;
    var padRight = parseFloat(styles.paddingRight) || 0;
    var border = (parseFloat(styles.borderLeftWidth) || 0) + (parseFloat(styles.borderRightWidth) || 0);
    var minWidth = parseFloat(styles.minWidth) || 0;
    // Native select keeps its arrow inside the box; add 20px of room for it.
    var needed = Math.ceil(textWidth) + padLeft + padRight + border + 20;
    var next = Math.max(minWidth, needed) + 'px';
    if (select.style.getPropertyValue('--crm-sort-width') !== next) select.style.setProperty('--crm-sort-width', next);
  }

  function ensureHeaderLayout(host) {
    var first = host.querySelector(':scope > div:first-child');
    var toolbar = $('.crm-toolbar', host);
    var metrics = document.getElementById('crm-metrics');
    if (!metrics) {
      metrics = document.createElement('div');
      metrics.id = 'crm-metrics';
      metrics.className = 'crm-metrics';
      metrics.setAttribute('aria-label', 'Account metrics');
      host.insertBefore(metrics, toolbar || null);
    }
    if (first) {
      $all(':scope > .stats-pill', first).forEach(function (pill) {
        if (pill.parentElement !== metrics) metrics.appendChild(pill);
      });
    }
    var strip = document.getElementById('header-stats-strip');
    if (strip && strip.parentElement !== metrics) metrics.appendChild(strip);
    var session = document.getElementById('header-session-area');
    var themeButton = document.getElementById('theme-toggle-btn');
    if (session && themeButton && themeButton.parentElement !== session) {
      themeButton.classList.add('crm-theme-btn');
      var reportButton = session.querySelector('button[onclick="window.reportIssue()"]');
      if (reportButton) session.insertBefore(themeButton, reportButton);
      else session.insertBefore(themeButton, session.firstChild);
    }
    var brand = $('.crm-brand', host);
    var quick = document.getElementById('crm-quickviews');
    var filterBar = document.getElementById('filter-bar-container');
    var popover = document.getElementById('topbar-utility-controls');
    if (quick) {
      if (filterBar) {
        if (quick.parentElement !== filterBar) filterBar.insertBefore(quick, filterBar.firstChild);
      } else {
        host.appendChild(quick);
      }
    }
    [brand, metrics, session, toolbar, popover].forEach(function (node) {
      if (node) host.appendChild(node);
    });
    syncSortDropdownWidth();
  }

  function decorate() {
    var host = document.getElementById('header-panel');
    if (!host) return;
    host.classList.add('crm-header');

    var filterBar = document.getElementById('filter-bar-container');
    var toolbar = $('.crm-toolbar', host);
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.className = 'crm-toolbar';
      host.appendChild(toolbar);
    }

    if (!$('#crm-quickviews')) {
      var bar = document.createElement('nav');
      bar.id = 'crm-quickviews';
      bar.className = 'crm-filter-views';
      bar.setAttribute('aria-label', 'Quick account views');
      bar.innerHTML =
        '<span class="crm-qv-label">Views</span>' +
        '<div class="crm-qv-tabs" role="group" aria-label="Quick views">' +
          '<button type="button" class="crm-qv is-active" data-crm-view="all" aria-pressed="true" title="View all accounts and clear filters">All accounts</button>' +
          '<button type="button" class="crm-qv" data-crm-view="followup" aria-pressed="false" title="View accounts due for follow-up">Follow-ups</button>' +
          '<button type="button" class="crm-qv" data-crm-view="nonotes" aria-pressed="false" title="View accounts with no saved notes">Needs a note</button>' +
          '<button type="button" class="crm-qv" data-crm-view="recent-email" aria-pressed="false" title="View accounts emailed in the last 7 days">Recent emails</button>' +
          '<button type="button" class="crm-qv" data-crm-view="intro" aria-pressed="false" title="View accounts with a new intro">Intros</button>' +
        '</div>' +
        '<button type="button" class="crm-filter-toggle" id="crm-filter-toggle" aria-expanded="false" title="Open more filters: follow-up, notes and email">All filters</button>';
      if (filterBar) filterBar.insertBefore(bar, filterBar.firstChild);
      else host.insertBefore(bar, toolbar);
      if (filterBar) toolbar.appendChild(filterBar);
      $all('.crm-qv', bar).forEach(function (button) {
        button.addEventListener('click', function () { applyQuickView(button.getAttribute('data-crm-view')); });
      });
      var tabsWrap = $('.crm-qv-tabs', bar);
      if (tabsWrap) {
        tabsWrap.addEventListener('focusin', function (event) {
          var focused = event.target && event.target.closest ? event.target.closest('.crm-qv') : null;
          if (focused && focused.scrollIntoView) focused.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        });
      }
      var toggle = $('#crm-filter-toggle', bar);
      if (toggle && filterBar) {
        var resetButton = $('#filter-reset-toolbar-btn', filterBar);
        if (resetButton) {
          filterBar.insertBefore(toggle, resetButton);
          resetButton.setAttribute('aria-label', 'Reset filters');
        } else {
          filterBar.appendChild(toggle);
        }
      }
    }

    if (filterBar && filterBar.parentElement !== toolbar) toolbar.appendChild(filterBar);

    var filtersToggle = document.getElementById('crm-filter-toggle');
    if (filtersToggle && filtersToggle.dataset.crmFilterBound !== '1') {
      filtersToggle.dataset.crmFilterBound = '1';
      filtersToggle.addEventListener('click', function () {
        setFiltersOpen(!document.body.classList.contains('crm-filters-open'));
      });
    }

    var firstPill = document.getElementById('filter-multilist');
    if (firstPill) {
      var group = firstPill.closest('div');
      if (group) group.classList.add('crm-advanced-filters');
    }
    var advancedGroup = document.querySelector('.crm-advanced-filters');
    if (advancedGroup) {
      if (!advancedGroup.id) advancedGroup.id = 'crm-advanced-filters';
      if (filtersToggle) filtersToggle.setAttribute('aria-controls', advancedGroup.id);
    }
    if (advancedGroup && advancedGroup.dataset.crmFiltersBound !== '1') {
      advancedGroup.dataset.crmFiltersBound = '1';
      advancedGroup.addEventListener('change', function () {
        if (window.innerWidth <= 560) {
          setFiltersOpen(false);
          if (filtersToggle) filtersToggle.focus();
        }
      });
      document.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape' || !document.body.classList.contains('crm-filters-open')) return;
        var onToggle = filtersToggle && (event.target === filtersToggle || filtersToggle.contains(event.target));
        if (onToggle || (event.target && advancedGroup.contains(event.target))) {
          setFiltersOpen(false);
          if (filtersToggle) filtersToggle.focus();
        }
      });
    }

    if (filterBar && filterBar.dataset.crmResetBound !== '1') {
      filterBar.dataset.crmResetBound = '1';
      filterBar.addEventListener('click', function (event) {
        if (event.target && event.target.closest && event.target.closest('#filter-reset-toolbar-btn, #clear-filters-btn')) setFiltersOpen(false);
      });
    }

    var introsList = document.getElementById('new-intros-list');
    if (introsList && !introsList.hasAttribute('tabindex')) {
      introsList.setAttribute('tabindex', '0');
      introsList.setAttribute('aria-label', 'New intros list');
    }

    var profile = document.getElementById('profile-column');
    if (profile && !document.getElementById('crm-callflow')) {
      var flow = document.createElement('section');
      flow.id = 'crm-callflow';
      flow.setAttribute('aria-label', 'Call flow');
      flow.innerHTML =
        '<div class="crm-flow-head">' +
          '<div class="crm-flow-id">' +
            '<span class="crm-flow-kicker">Active call flow</span>' +
            '<strong id="crm-flow-account">Choose an account</strong>' +
            '<small class="crm-flow-meta" id="crm-flow-meta">Pick a record from the list to start the call flow.</small>' +
          '</div>' +
          '<div class="crm-flow-head-right">' +
            '<span class="crm-flow-chip" id="crm-flow-action">No action</span>' +
            '<button type="button" id="crm-save-btn" disabled title="Select an account first">Save changes</button>' +
          '</div>' +
        '</div>' +
        '<div class="crm-flow-steps" role="group" aria-label="Call steps">' +
          '<button type="button" class="crm-step is-active" data-crm-step="account"><b>1</b><span><strong>Account</strong><small>Pick from the list</small></span></button>' +
          '<button type="button" class="crm-step" data-crm-step="contact"><b>2</b><span><strong>Contact</strong><small>Phone and email</small></span></button>' +
          '<button type="button" class="crm-step" data-crm-step="notes"><b>3</b><span><strong>Log a note</strong><small>Add call notes</small></span></button>' +
          '<button type="button" class="crm-step" data-crm-step="next"><b>4</b><span><strong>Next step</strong><small>Set a follow-up</small></span></button>' +
        '</div>';
      profile.insertBefore(flow, profile.firstChild);
    }

    buildUnifiedForm();

    var expandBtn = document.querySelector('#left-workspace-panel button[onclick*="expandLeftWorkspace"]');
    if (expandBtn && !expandBtn.hasAttribute('aria-label')) expandBtn.setAttribute('aria-label', 'Toggle note box full width');

    var galleryLabel = document.querySelector('#gallery-normal-content > .flex span');
    if (galleryLabel && galleryLabel.firstChild && /Account List/i.test(galleryLabel.firstChild.nodeValue || '')) {
      galleryLabel.firstChild.nodeValue = galleryLabel.firstChild.nodeValue.replace(/Account List/i, 'Accounts');
    }
    var historyLabel = document.querySelector('.history-title-line .text-xs');
    if (historyLabel && /History Feed/i.test(historyLabel.textContent || '')) historyLabel.textContent = 'Activity timeline';
    var reviewBtn = document.querySelector('#history-column #ar-launch');
    if (reviewBtn && !reviewBtn.hasAttribute('aria-label')) reviewBtn.setAttribute('aria-label', 'Open Review Workspace');
    var altBody = document.querySelector('#history-column #alt-address-body');
    if (altBody) {
      if (!altBody.hasAttribute('tabindex')) altBody.setAttribute('tabindex', '0');
      if (!altBody.hasAttribute('role')) altBody.setAttribute('role', 'region');
      if (!altBody.hasAttribute('aria-label')) altBody.setAttribute('aria-label', 'Alternate addresses');
    }
    var search = document.getElementById('search-bar');
    if (search) {
      search.setAttribute('placeholder', 'Search accounts, contacts, account no...');
      search.setAttribute('aria-label', 'Search accounts, contacts, or account number');
    }

    ensureHeaderLayout(host);
    bindThemeToggle();
  }

  // Rebuild the middle column as one visible form: every field keeps its id and host handler,
  // gets a real label, and sits in a single grid with one scroll area.
  function buildUnifiedForm() {
    var host = document.getElementById('profile-column');
    if (!host || host.classList.contains('crm-form-built')) return;
    var ws = host.querySelector('.card.workspace');
    var header = document.getElementById('contact-sticky-header');
    var flow = document.getElementById('crm-callflow');
    var left = document.getElementById('left-workspace-panel');
    var right = document.getElementById('right-workspace-panel');
    if (!ws || !header || !flow || !left || !right) return;
    var wsRow = left.parentElement;

    host.classList.add('crm-form-host');
    ws.classList.add('crm-form-sheet');
    header.classList.add('crm-form-head');
    flow.classList.add('crm-form-flow');
    header.classList.remove('contact-section-collapsed');
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(function () {
        if (header.classList.contains('contact-section-collapsed')) header.classList.remove('contact-section-collapsed');
      }).observe(header, { attributes: true, attributeFilter: ['class'] });
    }

    var headRow = document.getElementById('profile-card-header');
    var actions = headRow ? headRow.querySelector('.crm-form-head-actions') : null;
    if (headRow && !actions) {
      actions = document.createElement('div');
      actions.className = 'crm-form-head-actions';
      headRow.appendChild(actions);
    }
    var flowAction = document.getElementById('crm-flow-action');
    var saveBtn = document.getElementById('crm-save-btn');
    if (actions) {
      if (flowAction) actions.appendChild(flowAction);
      if (saveBtn) actions.appendChild(saveBtn);
    }
    var collapseBtn = header.querySelector('.contact-collapse-btn');
    if (collapseBtn) {
      collapseBtn.hidden = true;
      collapseBtn.setAttribute('aria-hidden', 'true');
      collapseBtn.tabIndex = -1;
    }
    var flowId = flow.querySelector('.crm-flow-id');
    if (flowId) flowId.setAttribute('hidden', '');
    var flowHeadRight = flow.querySelector('.crm-flow-head-right');
    if (flowHeadRight) flowHeadRight.setAttribute('hidden', '');

    function makeField(cls) {
      var el = document.createElement('div');
      el.className = 'crm-field ' + (cls || '');
      return el;
    }

    var body = document.createElement('div');
    body.id = 'crm-form-body';
    body.className = 'crm-form-body';
    ws.insertBefore(body, ws.firstChild);

    // 1. Contact name, phone, email: real labels, moved into the form grid.
    var contactGrid = header.querySelector('.grid.grid-cols-4');
    if (contactGrid) {
      var contactSpec = { 'contact-name-most': 'Contact name', 'contact-phone-primary': 'Phone', 'contact-email-most': 'Email' };
      Array.prototype.slice.call(contactGrid.children).forEach(function (cell) {
        var input = cell.querySelector('input[id]');
        var text = input && contactSpec[input.id];
        if (!text) { cell.hidden = true; header.appendChild(cell); return; }
        var oldLabel = cell.querySelector('label');
        var label = document.createElement('label');
        label.className = 'crm-field-label';
        label.setAttribute('for', input.id);
        label.textContent = text;
        if (oldLabel && oldLabel.parentNode) oldLabel.parentNode.replaceChild(label, oldLabel);
        else cell.insertBefore(label, cell.firstChild);
        input.readOnly = true;
        input.setAttribute('placeholder', '\u2014');
        input.setAttribute('title', 'Click to copy');
        var copyIcon = document.createElement('span');
        copyIcon.className = 'crm-copy-icon';
        copyIcon.setAttribute('aria-hidden', 'true');
        copyIcon.innerHTML = '<i class="fas fa-copy"></i>';
        cell.appendChild(copyIcon);
        input.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            input.click();
          }
        });
        cell.addEventListener('click', function (event) {
          if (event.target !== input) input.click();
        });
        cell.classList.add('crm-field', 'crm-contact-copy', 'crm-readonly-field');
        cell.removeAttribute('style');
        body.appendChild(cell);
      });
      contactGrid.remove();
    }

    // 2. Quick copy bar above the call note.
    var toolbar = document.getElementById('workspace-copy-toolbar');
    if (toolbar) {
      var copyLabelSpan = toolbar.querySelector('.workspace-copy-label span');
      if (copyLabelSpan) copyLabelSpan.textContent = 'Quick copy';
      toolbar.classList.add('crm-form-copy');
      body.appendChild(toolbar);
    }

    // 3. Call note field with a visible label and the save controls.
    var noteField = makeField('crm-span-6 crm-field-note');
    var noteHead = document.createElement('div');
    noteHead.className = 'crm-field-head';
    var noteLabel = document.createElement('label');
    noteLabel.className = 'crm-field-label';
    noteLabel.setAttribute('for', 'qb-notes-input');
    noteLabel.textContent = 'Call note';
    noteHead.appendChild(noteLabel);
    var noteBox = document.getElementById('note-entry-box');
    var templateButton = noteBox ? noteBox.querySelector('button[onclick*="insertTemplate"]') : null;
    var saveControls = document.getElementById('save-controls');
    var noteTools = document.createElement('div');
    noteTools.className = 'crm-note-tools';
    if (templateButton) noteTools.appendChild(templateButton);
    if (saveControls) noteTools.appendChild(saveControls);
    if (noteTools.childNodes.length) noteHead.appendChild(noteTools);
    noteField.appendChild(noteHead);
    if (noteBox) noteField.appendChild(noteBox);
    var noteInput = noteBox ? noteBox.querySelector('#qb-notes-input') : document.getElementById('qb-notes-input');
    if (noteInput) {
      noteInput.setAttribute('placeholder', 'Write a call note...');
      noteInput.setAttribute('aria-label', 'Call note');
    }
    body.appendChild(noteField);

    // 4. Locations, decision maker and competitor fields.
    var detailGrid = left.querySelector('div.grid.grid-cols-4');
    if (detailGrid) {
      Array.prototype.slice.call(detailGrid.children).forEach(function (cell) {
        var label = cell.querySelector(':scope > label');
        if (cell.id === 'competitor-container') {
          var control = document.createElement('div');
          control.className = 'crm-competitor-control';
          var display = document.getElementById('competitor-display');
          var hiddenInput = document.getElementById('input-competitor');
          var dropdown = document.getElementById('competitor-dropdown');
          if (label) {
            label.className = 'crm-field-label';
            label.setAttribute('for', 'competitor-display');
            label.textContent = 'Competitor';
            cell.insertBefore(label, cell.firstChild);
          }
          if (display) control.appendChild(display);
          if (hiddenInput) control.appendChild(hiddenInput);
          if (dropdown) control.appendChild(dropdown);
          cell.appendChild(control);
        } else {
          var input = cell.querySelector('input[id]');
          if (label && input) {
            label.className = 'crm-field-label';
            label.setAttribute('for', input.id);
            label.textContent = input.id === 'input-location' ? 'Locations' : 'Decision maker';
            cell.insertBefore(label, cell.firstChild);
            label.removeAttribute('style');
            input.setAttribute('placeholder', input.id === 'input-location' ? 'Add locations' : 'Add decision maker');
          }
        }
        cell.classList.add('crm-field');
        body.appendChild(cell);
      });
      detailGrid.remove();
    }

    // 5. Follow-up and email template share one row.
    var followBlock = null;
    Array.prototype.slice.call(right.children).forEach(function (child) {
      if (child.querySelector && child.querySelector('#follow-up-date')) followBlock = child;
    });
    if (followBlock) {
      var fDate = document.getElementById('follow-up-date');
      var fTime = document.getElementById('follow-up-time');
      var createBtn = Array.prototype.slice.call(followBlock.querySelectorAll('button')).filter(function (b) {
        return /Create Event/i.test(b.textContent || '');
      })[0];
      followBlock.className = 'crm-field crm-span-3 crm-field-followup';
      followBlock.removeAttribute('style');
      followBlock.textContent = '';
      var fLegend = document.createElement('span');
      fLegend.className = 'crm-field-label';
      fLegend.id = 'crm-followup-label';
      fLegend.textContent = 'Follow-up';
      followBlock.appendChild(fLegend);
      var fRow = document.createElement('div');
      fRow.className = 'crm-followup-row';
      fRow.setAttribute('role', 'group');
      fRow.setAttribute('aria-labelledby', 'crm-followup-label');
      function addSub(input, text) {
        var sub = document.createElement('div');
        sub.className = 'crm-subfield';
        var lab = document.createElement('label');
        lab.className = 'crm-subfield-label';
        lab.setAttribute('for', input.id);
        lab.textContent = text;
        sub.appendChild(lab);
        sub.appendChild(input);
        fRow.appendChild(sub);
      }
      if (fDate) addSub(fDate, 'Date');
      if (fTime) addSub(fTime, 'Time');
      if (createBtn) {
        var actionSub = document.createElement('div');
        actionSub.className = 'crm-subfield crm-subfield-action';
        createBtn.classList.add('crm-create-event');
        actionSub.appendChild(createBtn);
        fRow.appendChild(actionSub);
      }
      followBlock.appendChild(fRow);
      body.appendChild(followBlock);
    }

    var emailCard = document.getElementById('email-template-card');
    if (emailCard) {
      var emailLabel = emailCard.querySelector('label');
      if (emailLabel) {
        emailLabel.className = 'crm-field-label crm-email-label';
        emailLabel.setAttribute('for', 'email-template-dropdown');
        emailLabel.textContent = 'Email template';
      }
      emailCard.classList.add('crm-field', 'crm-span-3', 'crm-field-email');
      body.appendChild(emailCard);
    }

    // 6. Current action strategy: first block in the form, above the contact tiles.
    var strategyBlock = right.firstElementChild;
    if (strategyBlock && strategyBlock.querySelector('.form-wide-container')) {
      strategyBlock.classList.add('crm-field', 'crm-span-6', 'crm-field-strategy');
      var strategySpan = strategyBlock.querySelector('.form-wide-container span');
      if (strategySpan && /action strategy/i.test(strategySpan.textContent || '')) strategySpan.textContent = 'Current action strategy';
      body.insertBefore(strategyBlock, body.firstChild);
    }

    // 7. Quick links, grouped into tools and scripts.
    var quickGrid = document.getElementById('quick-action-grid');
    if (quickGrid) {
      var quickField = makeField('crm-span-6 crm-field-links');
      var quickLabel = document.createElement('span');
      quickLabel.className = 'crm-field-label';
      quickLabel.id = 'crm-quick-links-label';
      quickLabel.textContent = 'Quick links';
      quickField.appendChild(quickLabel);
      var quickButtons = Array.prototype.slice.call(quickGrid.querySelectorAll('.quick-action-btn'));
      var scriptButtons = quickButtons.filter(function (button) {
        return button.id === 'btn-script' || button.id === 'btn-diesel-surcharge-script';
      });
      var toolButtons = quickButtons.filter(function (button) { return scriptButtons.indexOf(button) < 0; });
      quickGrid.textContent = '';
      quickGrid.classList.remove('crm-quick-grid');
      quickGrid.classList.add('crm-quick-groups');
      quickGrid.removeAttribute('style');
      function addQuickGroup(key, labelText, list) {
        var group = document.createElement('div');
        group.className = 'crm-quick-group';
        group.dataset.quickGroup = key;
        var groupLabel = document.createElement('span');
        groupLabel.className = 'crm-quick-group-label';
        groupLabel.id = 'crm-quick-group-' + key;
        groupLabel.textContent = labelText;
        var grid = document.createElement('div');
        grid.className = 'crm-quick-group-grid';
        grid.setAttribute('role', 'group');
        grid.setAttribute('aria-labelledby', groupLabel.id);
        list.forEach(function (button) { grid.appendChild(button); });
        group.appendChild(groupLabel);
        group.appendChild(grid);
        quickGrid.appendChild(group);
      }
      addQuickGroup('tools', 'Tools', toolButtons);
      addQuickGroup('scripts', 'Scripts', scriptButtons);
      quickField.appendChild(quickGrid);
      body.appendChild(quickField);
    }

    // 8. Lead conversion fields (shown for lead records by the host).
    var leadPanel = document.getElementById('lead-workspace-panel');
    if (leadPanel) {
      leadPanel.classList.add('crm-field', 'crm-span-6', 'crm-field-lead');
      var leadLabel = leadPanel.querySelector('label:not(.lead-choice-card)');
      if (leadLabel) leadLabel.setAttribute('for', 'lead-account-number');
      body.appendChild(leadPanel);
    }

    // 9. Form actions at the end of the same form.
    var footer = document.getElementById('workspace-controls-footer');
    if (footer) {
      footer.classList.add('crm-form-footer');
      footer.classList.remove('absolute', 'bottom-0', 'left-0', 'w-full');
      footer.removeAttribute('style');
      body.appendChild(footer);
    }

    var otherInput = document.getElementById('comp-other-text');
    if (otherInput && !otherInput.getAttribute('aria-label')) otherInput.setAttribute('aria-label', 'Other competitor');

    if (wsRow && wsRow !== ws) wsRow.remove();
    left.hidden = true;
    right.hidden = true;
    ws.appendChild(left);
    ws.appendChild(right);
    host.classList.add('crm-form-built');
    if (window.requestAnimationFrame) window.requestAnimationFrame(resizeNoteInput);
    else setTimeout(resizeNoteInput, 0);
  }

  // The host email modal markup has no handlers for Bold, Italic, Underline,
  // Insert Link and Insert Image. Wire those toolbar controls here so the host
  // page stays unchanged outside the crm-redesign blocks.
  var EMAIL_SAVED_RANGE = null;
  var EMAIL_INSERT_RANGE = null;

  function emailEditorNode() { return document.getElementById('email-modal-body'); }

  function emailModalOpen() {
    var modal = document.getElementById('email-modal');
    return !!modal && modal.style.display !== 'none' && !modal.classList.contains('hidden');
  }

  function rangeInsideEmail(editor, range) {
    if (!editor || !range) return false;
    var container = range.commonAncestorContainer;
    if (container && container.nodeType === 3) container = container.parentNode;
    return !!container && (container === editor || editor.contains(container));
  }

  function emailRangeInEditor(editor) {
    var selection = window.getSelection ? window.getSelection() : null;
    if (!selection || !selection.rangeCount) return null;
    var range = selection.getRangeAt(0);
    return rangeInsideEmail(editor, range) ? range.cloneRange() : null;
  }

  function rememberEmailRange() {
    var editor = emailEditorNode();
    if (!editor) return;
    var range = emailRangeInEditor(editor);
    if (range) EMAIL_SAVED_RANGE = range.cloneRange();
  }

  function emailSelectionRange(editor) {
    return emailRangeInEditor(editor) || (rangeInsideEmail(editor, EMAIL_SAVED_RANGE) ? EMAIL_SAVED_RANGE.cloneRange() : null);
  }

  function focusEmailEditorAt(editor, range) {
    editor.focus();
    var selection = window.getSelection ? window.getSelection() : null;
    if (!selection) return null;
    selection.removeAllRanges();
    if (range && rangeInsideEmail(editor, range)) {
      selection.addRange(range);
      return range.cloneRange();
    }
    var end = document.createRange();
    end.selectNodeContents(editor);
    end.collapse(false);
    selection.addRange(end);
    return end.cloneRange();
  }

  function notifyEmailEditorChange(editor) {
    try { editor.dispatchEvent(new Event('input', { bubbles: true })); } catch (error) { /* keep going */ }
  }

  function emailDefaultInsertRange(editor) {
    var range = document.createRange();
    var signature = editor.querySelector('.act-email-signature');
    while (signature && signature.parentNode && signature.parentNode !== editor) signature = signature.parentNode;
    if (signature && signature.parentNode === editor) range.setStartBefore(signature);
    else { range.selectNodeContents(editor); range.collapse(false); }
    return range;
  }

  function updateEmailFormatState() {
    var editor = emailEditorNode();
    var active = { bold: false, italic: false, underline: false };
    if (editor && emailModalOpen() && document.activeElement === editor) {
      ['bold', 'italic', 'underline'].forEach(function (command) {
        try { active[command] = document.queryCommandState(command); } catch (error) { active[command] = false; }
      });
    }
    $all('#email-modal .outlook-tool-btn[data-crm-email-format]').forEach(function (button) {
      var command = button.getAttribute('data-crm-email-format');
      button.setAttribute('aria-pressed', active[command] ? 'true' : 'false');
    });
  }

  function toggleEmailFormat(command) {
    var editor = emailEditorNode();
    if (!editor || !emailModalOpen()) return false;
    focusEmailEditorAt(editor, emailSelectionRange(editor));
    var applied = false;
    try { applied = document.execCommand(command, false, null); } catch (error) { applied = false; }
    rememberEmailRange();
    updateEmailFormatState();
    return applied;
  }

  function normalizeEmailLink(raw) {
    var value = String(raw == null ? '' : raw).trim();
    if (!value || /\s/.test(value)) return '';
    var scheme = value.match(/^(https?:\/\/|mailto:|tel:)(.*)$/i);
    if (scheme) return scheme[2].replace(/^\/+/, '') ? value : '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return '';
    if (value.indexOf('//') === 0) return 'https:' + value;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'mailto:' + value;
    return 'https://' + value;
  }

  function promptEmailLink() {
    var editor = emailEditorNode();
    if (!editor || !emailModalOpen()) return false;
    var range = emailSelectionRange(editor);
    EMAIL_INSERT_RANGE = range ? range.cloneRange() : null;
    var raw = window.prompt('Link URL (web, email or phone):', 'https://');
    if (raw === null) return false;
    var url = normalizeEmailLink(raw);
    if (!url) {
      notify('Enter a valid link', 'Use a web address, email address or phone number.', 'error');
      return false;
    }
    focusEmailEditorAt(editor, range || EMAIL_INSERT_RANGE || emailDefaultInsertRange(editor));
    var selection = window.getSelection ? window.getSelection() : null;
    if (!selection) return false;
    var current = selection.rangeCount ? selection.getRangeAt(0) : null;
    var linked = false;
    if (current && !current.collapsed) {
      try { linked = document.execCommand('createLink', false, url); } catch (error) { linked = false; }
    }
    if (!linked) {
      var target = current && rangeInsideEmail(editor, current) ? current.cloneRange() : emailDefaultInsertRange(editor);
      selection.removeAllRanges();
      selection.addRange(target);
      var anchor = document.createElement('a');
      anchor.setAttribute('href', url);
      if (!target.collapsed) {
        anchor.appendChild(target.extractContents());
      } else {
        anchor.textContent = url.replace(/^mailto:/i, '');
      }
      target.insertNode(anchor);
      var caret = document.createRange();
      if (target.collapsed) {
        var spacer = document.createTextNode(' ');
        anchor.parentNode.insertBefore(spacer, anchor.nextSibling);
        caret.setStartAfter(spacer);
      } else {
        caret.setStartAfter(anchor);
      }
      caret.collapse(true);
      selection.removeAllRanges();
      selection.addRange(caret);
    }
    rememberEmailRange();
    updateEmailFormatState();
    notifyEmailEditorChange(editor);
    return true;
  }

  function ensureEmailImageInput() {
    var input = document.getElementById('crm-email-image-input');
    if (input) return input;
    input = document.createElement('input');
    input.type = 'file';
    input.id = 'crm-email-image-input';
    input.accept = 'image/png,image/jpeg,image/webp,image/gif,image/bmp';
    input.className = 'hidden';
    input.setAttribute('aria-hidden', 'true');
    input.tabIndex = -1;
    input.addEventListener('change', handleEmailImageSelection);
    document.body.appendChild(input);
    return input;
  }

  function readEmailImageFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('read')); };
      reader.onload = function () {
        var dataUrl = String(reader.result || '');
        var image = new Image();
        image.onerror = function () { reject(new Error('decode')); };
        image.onload = function () {
          var width = image.naturalWidth || image.width || 1;
          var height = image.naturalHeight || image.height || 1;
          var maxSide = 1200;
          var scale = Math.min(1, maxSide / width, maxSide / height);
          if (scale === 1 && dataUrl.length <= 1000000) { resolve(dataUrl); return; }
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(width * scale));
          canvas.height = Math.max(1, Math.round(height * scale));
          var context = canvas.getContext('2d');
          if (!context) { resolve(dataUrl); return; }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          if (/^image\/(png|gif)$/i.test(file.type || '')) {
            var png = canvas.toDataURL('image/png');
            resolve(png.length > 1500000 ? canvas.toDataURL('image/jpeg', 0.85) : png);
          } else {
            resolve(canvas.toDataURL('image/jpeg', 0.85));
          }
        };
        image.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function insertEmailImage(editor, dataUrl, alt) {
    var range = rangeInsideEmail(editor, EMAIL_INSERT_RANGE) ? EMAIL_INSERT_RANGE.cloneRange() : emailSelectionRange(editor);
    focusEmailEditorAt(editor, range || emailDefaultInsertRange(editor));
    var selection = window.getSelection ? window.getSelection() : null;
    if (!selection || !selection.rangeCount) return false;
    var target = selection.getRangeAt(0);
    if (!rangeInsideEmail(editor, target)) {
      target = emailDefaultInsertRange(editor);
      selection.removeAllRanges();
      selection.addRange(target);
    }
    if (!target.collapsed) target.deleteContents();
    var image = document.createElement('img');
    image.setAttribute('src', dataUrl);
    image.setAttribute('alt', alt || 'Inserted image');
    image.setAttribute('style', 'max-width:100%;height:auto;');
    target.insertNode(image);
    var caret = document.createRange();
    caret.setStartAfter(image);
    caret.collapse(true);
    selection.removeAllRanges();
    selection.addRange(caret);
    EMAIL_SAVED_RANGE = caret.cloneRange();
    EMAIL_INSERT_RANGE = null;
    updateEmailFormatState();
    notifyEmailEditorChange(editor);
    return true;
  }

  function handleEmailImageSelection(event) {
    var input = event.target;
    var file = input && input.files && input.files[0];
    if (input) input.value = '';
    if (!file) return;
    if (!/^image\/(png|jpe?g|gif|webp|bmp)$/i.test(file.type || '')) {
      notify('Choose an image file', 'Use a PNG, JPG, GIF, WebP or BMP image.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notify('Image too large', 'Choose an image under 10 MB.', 'error');
      return;
    }
    readEmailImageFile(file).then(function (dataUrl) {
      var editor = emailEditorNode();
      if (!dataUrl || !editor || !emailModalOpen()) return;
      insertEmailImage(editor, dataUrl, file.name || 'Inserted image');
    }).catch(function () {
      notify('Could not insert that image', 'Try another image file.', 'error');
    });
  }

  function openEmailImagePicker() {
    var editor = emailEditorNode();
    if (!editor || !emailModalOpen()) return false;
    var range = emailSelectionRange(editor);
    EMAIL_INSERT_RANGE = range ? range.cloneRange() : null;
    var input = ensureEmailImageInput();
    input.value = '';
    input.click();
    return true;
  }

  function runEmailToolbarAction(name) {
    var key = String(name || '').toLowerCase().replace(/[^a-z]/g, '');
    if (key === 'bold' || key === 'italic' || key === 'underline') return toggleEmailFormat(key);
    if (key === 'createlink' || key === 'link' || key === 'insertlink') return promptEmailLink();
    if (key === 'insertimage' || key === 'image') return openEmailImagePicker();
    return false;
  }

  function bindEmailToolbar() {
    var modal = document.getElementById('email-modal');
    var editor = emailEditorNode();
    if (!modal || !editor || modal.dataset.crmEmailToolbar === '1') return;
    modal.dataset.crmEmailToolbar = '1';
    if (typeof window.formatEmailDoc !== 'function') {
      window.formatEmailDoc = function (command) { return runEmailToolbarAction(command); };
    }
    var actions = {
      bold: { kind: 'format', command: 'bold' },
      italic: { kind: 'format', command: 'italic' },
      underline: { kind: 'format', command: 'underline' },
      'insert link': { kind: 'link' },
      'insert image': { kind: 'image' }
    };
    $all('.outlook-tool-btn', modal).forEach(function (button) {
      var title = clean(button.getAttribute('title') || '').toLowerCase();
      var action = actions[title];
      if (!action || button.hasAttribute('onclick')) return;
      button.setAttribute('type', 'button');
      if (!button.hasAttribute('aria-label')) button.setAttribute('aria-label', button.getAttribute('title'));
      if (action.kind === 'format') {
        button.setAttribute('data-crm-email-format', action.command);
        button.setAttribute('aria-pressed', 'false');
      }
      button.addEventListener('mousedown', function (event) {
        event.preventDefault();
        rememberEmailRange();
      });
      button.addEventListener('click', function () {
        if (action.kind === 'format') runEmailToolbarAction(action.command);
        else if (action.kind === 'link') runEmailToolbarAction('createLink');
        else runEmailToolbarAction('insertImage');
      });
    });
    ['keyup', 'mouseup', 'focus', 'input'].forEach(function (type) {
      editor.addEventListener(type, rememberEmailRange);
    });
    document.addEventListener('selectionchange', function () {
      if (!emailModalOpen()) return;
      if (emailRangeInEditor(editor)) rememberEmailRange();
      updateEmailFormatState();
    });
    editor.addEventListener('blur', function () { setTimeout(updateEmailFormatState, 0); });
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(function () {
        if (!emailModalOpen()) EMAIL_INSERT_RANGE = null;
        updateEmailFormatState();
      }).observe(modal, { attributes: true, attributeFilter: ['class', 'style'] });
    }
    ensureEmailImageInput();
  }

  function bindEvents() {
    installBrandGuards();
    bindThemeToggle();
    bindStepActions();
    bindToolsMenu();
    bindEmailToolbar();
    bindClick('#crm-save-btn', function () {
      if (!window.hasUnsavedChanges) { notify('No unsaved changes', 'Edit a note or field before saving.', 'info'); return; }
      if (typeof window.handleCustomSave !== 'function') return;
      var done = window.handleCustomSave();
      if (done && typeof done.finally === 'function') {
        done.finally(function () { setTimeout(syncCallFlow, 150); });
      } else {
        setTimeout(syncCallFlow, 250);
      }
    });

    ['input', 'change'].forEach(function (type) {
      document.addEventListener(type, function (event) {
        var target = event.target;
        if (target && target.closest && target.closest('#qb-notes-input, #follow-up-date, #follow-up-time, #contact-phone-primary, #contact-email-most, #main-app-container')) scheduleSync();
      }, true);
    });

    ['filterAndSortGallery', 'clearAllFilters'].forEach(function (name) {
      var original = window[name];
      if (typeof original !== 'function' || original.__crmFilterWrapped) return;
      var wrapped = function () {
        var result = original.apply(this, arguments);
        refreshGalleryOutcome();
        return result;
      };
      wrapped.__crmFilterWrapped = true;
      window[name] = wrapped;
    });
    document.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.closest || !target.closest('.crm-empty-clear')) return;
      setFiltersOpen(false);
      if (typeof window.clearAllFilters === 'function') window.clearAllFilters();
      // The wrapped clearAllFilters already refreshes; refresh here only if the host API was missing.
      if (!window.clearAllFilters || !window.clearAllFilters.__crmFilterWrapped) refreshGalleryOutcome();
      var search = document.getElementById('search-bar');
      if (search) search.focus();
    });
    document.addEventListener('change', function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      if (target.id === 'sort-dropdown') syncSortDropdownWidth();
      if (target.closest('#filter-bar-container') || target.id === 'filter-mgrnotes') syncQuickViewFromFilters();
    }, true);
    document.addEventListener('click', function (event) {
      var target = event.target;
      if (target && target.closest && target.closest('#filter-reset-toolbar-btn, #clear-filters-btn')) setTimeout(syncQuickViewFromFilters, 60);
    }, true);

    var main = document.getElementById('main-app-container');
    if (main && typeof MutationObserver !== 'undefined') {
      var observer = new MutationObserver(function () {
        scheduleSync();
        var firstPill = document.getElementById('filter-multilist');
        if (firstPill) {
          var group = firstPill.closest('div');
          if (group && !group.classList.contains('crm-advanced-filters')) group.classList.add('crm-advanced-filters');
        }
      });
      observer.observe(main, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled', 'value'] });
    }
  }

  function cleanBodyText() {
    Array.prototype.slice.call(document.body.childNodes).forEach(function (node) {
      if (node.nodeType === 3 && node.nodeValue.indexOf('\\n') >= 0) document.body.removeChild(node);
    });
  }

  function init() {
    if (document.documentElement.getAttribute('data-crm-ready') === 'true') return;
    cleanBodyText();
    decorate();
    bindEvents();
    installBrandGuards();
    refreshGalleryOutcome();
    scheduleSync();
    window.addEventListener('resize', function () { syncSortDropdownWidth(); resizeNoteInput(); });
    setInterval(function () {
      var main = document.getElementById('main-app-container');
      if (main && getComputedStyle(main).display !== 'none') {
        scheduleSync();
        syncSortDropdownWidth();
        refreshGalleryOutcome();
        syncThemeButton();
      }
    }, 900);
    document.documentElement.setAttribute('data-crm-ready', 'true');
  }

  // Install the storage guards during parsing, before the host DOMContentLoaded handler runs.
  try { installStorageFallback(); } catch (error) { /* keep native storage */ }
  try { wrapThemeStorage(); } catch (error) { /* keep native theme APIs */ }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
