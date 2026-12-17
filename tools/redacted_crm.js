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
  var FILTER_IDS = [
    'filter-multilist', 'filter-followup', 'filter-no-followup', 'filter-nonotes',
    'filter-hasnotes', 'filter-norecent', 'filter-sent-only', 'filter-hidesent',
    'filter-noemails', 'filter-emailed-7d', 'filter-has-intro', 'filter-florida',
    'filter-massachusetts', 'filter-mgrnotes'
  ];

  function updateQuickViewUI(active) {
    $all('.crm-qv').forEach(function (button) {
      var on = button.getAttribute('data-crm-view') === active;
      if (button.classList.contains('is-active') !== on) button.classList.toggle('is-active', on);
      if (button.getAttribute('aria-pressed') !== String(on)) button.setAttribute('aria-pressed', String(on));
    });
  }

  function syncQuickViewFromFilters() {
    var checked = FILTER_IDS.filter(function (id) {
      var box = document.getElementById(id);
      return box && box.checked;
    });
    var actionChecked = $all('.filter-action-chk').some(function (box) { return box.checked; });
    var active = '';
    if (!checked.length && !actionChecked) {
      active = 'all';
    } else if (!actionChecked) {
      Object.keys(QUICK_VIEWS).forEach(function (view) {
        var ids = QUICK_VIEWS[view];
        if (ids && ids.length === checked.length && ids.every(function (id) { return checked.indexOf(id) >= 0; })) active = view;
      });
    }
    updateQuickViewUI(active);
  }

  function applyQuickView(view) {
    if (!Object.prototype.hasOwnProperty.call(QUICK_VIEWS, view)) return;
    if (view === 'all' && typeof window.clearAllFilters === 'function') {
      window.clearAllFilters();
    } else {
      FILTER_IDS.forEach(function (id) {
        var box = document.getElementById(id);
        if (box) box.checked = false;
      });
      $all('.filter-action-chk').forEach(function (box) { box.checked = false; });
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

  function syncCallFlow() {
    var flow = document.getElementById('crm-callflow');
    if (!flow) return;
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
    button.addEventListener('click', function (event) {
      event.stopPropagation();
      var open = document.body.classList.toggle('crm-tools-open');
      button.setAttribute('aria-expanded', String(open));
      if (open) {
        var rect = button.getBoundingClientRect();
        var width = Math.min(330, window.innerWidth - 24);
        panel.style.setProperty('left', Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) + 'px', 'important');
        panel.style.setProperty('top', Math.round(rect.bottom + 8) + 'px', 'important');
      }
    });
    document.addEventListener('click', function (event) {
      if (!document.body.classList.contains('crm-tools-open')) return;
      if (panel.contains(event.target) || button.contains(event.target)) return;
      document.body.classList.remove('crm-tools-open');
      button.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || !document.body.classList.contains('crm-tools-open')) return;
      document.body.classList.remove('crm-tools-open');
      button.setAttribute('aria-expanded', 'false');
      button.focus();
    });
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
      bar.setAttribute('aria-label', 'Quick account views');
      bar.innerHTML =
        '<div class="crm-qv-tabs" role="group" aria-label="Quick views">' +
          '<button type="button" class="crm-qv is-active" data-crm-view="all" aria-pressed="true">All accounts</button>' +
          '<button type="button" class="crm-qv" data-crm-view="followup" aria-pressed="false">Follow-ups</button>' +
          '<button type="button" class="crm-qv" data-crm-view="nonotes" aria-pressed="false">Needs a note</button>' +
          '<button type="button" class="crm-qv" data-crm-view="recent-email" aria-pressed="false">Recent emails</button>' +
          '<button type="button" class="crm-qv" data-crm-view="intro" aria-pressed="false">Intros</button>' +
        '</div>' +
        '<button type="button" class="crm-filter-toggle" id="crm-filter-toggle" aria-expanded="false">All filters</button>';
      toolbar.appendChild(bar);
      if (filterBar) toolbar.appendChild(filterBar);
      $all('.crm-qv', bar).forEach(function (button) {
        button.addEventListener('click', function () { applyQuickView(button.getAttribute('data-crm-view')); });
      });
      var toggle = $('#crm-filter-toggle', bar);
      if (toggle) {
        toggle.addEventListener('click', function () {
          var open = document.body.classList.toggle('crm-filters-open');
          toggle.setAttribute('aria-expanded', String(open));
          toggle.textContent = open ? 'Hide filters' : 'All filters';
        });
      }
    }

    if (filterBar && filterBar.parentElement !== toolbar) toolbar.appendChild(filterBar);

    var firstPill = document.getElementById('filter-multilist');
    if (firstPill) {
      var group = firstPill.closest('div');
      if (group) group.classList.add('crm-advanced-filters');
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

    var galleryLabel = document.querySelector('#gallery-normal-content > .flex span');
    if (galleryLabel && galleryLabel.firstChild && /Account List/i.test(galleryLabel.firstChild.nodeValue || '')) {
      galleryLabel.firstChild.nodeValue = galleryLabel.firstChild.nodeValue.replace(/Account List/i, 'Accounts');
    }
    var historyLabel = document.querySelector('.history-title-line .text-xs');
    if (historyLabel && /History Feed/i.test(historyLabel.textContent || '')) historyLabel.textContent = 'Activity timeline';
    var search = document.getElementById('search-bar');
    if (search) search.setAttribute('placeholder', 'Search accounts, contacts, account no... (/');
  }

  function bindEvents() {
    installBrandGuards();
    bindStepActions();
    bindToolsMenu();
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
        syncQuickViewFromFilters();
        return result;
      };
      wrapped.__crmFilterWrapped = true;
      window[name] = wrapped;
    });
    document.addEventListener('change', function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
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
    syncQuickViewFromFilters();
    scheduleSync();
    setInterval(function () {
      var main = document.getElementById('main-app-container');
      if (main && getComputedStyle(main).display !== 'none') {
        scheduleSync();
        syncQuickViewFromFilters();
      }
    }, 900);
    document.documentElement.setAttribute('data-crm-ready', 'true');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
