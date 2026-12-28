/* v527 — demo review loader for a fictional sample performance review.
 * It uses the app's work area and export buttons with made-up demo data.
 * The normal review remains the default path.
 */
(function () {
  'use strict';

  var ASSETS = {
    html: '/demo-review-october-2026-review.html',
    docx: '/demo-review-october-2026-review-final.docx',
    json: '/demo-review-october-2026.json'
  };
  var DOCX_NAME = 'Jordan_Avery_October_2026_Demo_Review.docx';
  var KPI_ALIASES = {
    'outbound calls': 'Outbound',
    'average talk time': 'ACW',
    '% call notes': '% Call Notes',
    'availability per shift': 'Availability',
    'auxiliary accuracy': 'AUX Accuracy',
    'auxiliary accuracy average': 'AUX Accuracy',
    'average break 30 minutes': 'Average Break',
    'average break': 'Average Break',
    'inbound': 'Inbound',
    '% call linking': '% Call Linking',
    'optional-kpi-1': 'Inbound',
    'optional-kpi-2': '% Call Linking'
  };
  var QUALITATIVE_FIELDS = {
    'eom-opportunities-last-month': 'opportunitiesLastMonth',
    'eom-opportunities-month': 'opportunitiesThisMonth',
    'eom-opportunities-year': 'ongoingOpportunities',
    'eom-smart-plan': 'smartActionPlan',
    'eom-best-practices': 'bestPractices',
    'eom-employee-voice': ['employeeVoice'],
    'ext-reviewer-comments': ['statement'],
    'ext-action-plan': 'smartActionPlan',
    'ext-employee-voice': ['employeeVoice']
  };
  var DEMO_RATINGS = { BE: 'below', EE: 'exceeds', ME: 'meets' };
  var state = {
    active: false,
    surface: null,
    frame: null,
    data: null,
    docxBlob: null,
    page: 1,
    originalPrint: null,
    originalExport: null,
    originalGenerate: null,
    installed: false,
    ready: false,
    hidden: [],
    addedOptions: [],
    userEdits: {},
    fieldEdits: {},
    originalLabels: {}
  };
  var $ = function (selector, root) { return (root || document).querySelector(selector); };
  var wait = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };

  function toast(message) {
    if (typeof window.showSuccess === 'function') window.showSuccess(message);
    else if (typeof window.showToast === 'function') window.showToast(message);
  }

  function error(message) {
    if (typeof window.showError === 'function') window.showError(message);
    else console.error('[Demo review]', message);
  }

  function injectStyles() {
    if ($('#demo-review-style-v527')) return;
    var style = document.createElement('style');
    style.id = 'demo-review-style-v527';
    style.textContent = [
      '#btn-load-demo-review{margin-right:6px}',
      '#btn-load-demo-review[aria-pressed="true"]{border-color:#0f766e;color:#0f766e}',
      '#demo-review-surface{display:none;margin-top:16px;border:1px solid var(--border,#cbd5e1);border-radius:16px;overflow:hidden;background:var(--bg-card,#fff);box-shadow:0 16px 38px rgba(15,23,42,.10)}',
      '#demo-review-surface.is-open{display:block}',
      '#demo-review-surface .demo-review-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding:16px 18px;background:linear-gradient(135deg,#0b2748,#163f68);color:#fff}',
      '#demo-review-surface .demo-review-kicker{display:block;color:#93c5fd;font-size:11px;font-weight:800;letter-spacing:.13em;text-transform:uppercase}',
      '#demo-review-surface .demo-review-head strong{display:block;margin-top:4px;font-size:18px;line-height:1.2}',
      '#demo-review-surface .demo-review-head strong span{color:#bfdbfe;font-weight:600}',
      '#demo-review-surface .demo-review-head p{margin:5px 0 0;color:#dbeafe;font-size:12px;line-height:1.45;max-width:620px}',
      '#demo-review-surface .demo-review-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}',
      '#demo-review-surface .demo-review-pages{display:inline-flex;gap:3px;padding:3px;border-radius:9px;background:rgba(255,255,255,.11)}',
      '#demo-review-surface .demo-review-pages button{border:0;border-radius:6px;background:transparent;color:#dbeafe;padding:7px 9px;font:700 11px/1 "Segoe UI",system-ui,sans-serif;cursor:pointer;min-height:32px}',
      '#demo-review-surface .demo-review-pages button.is-active{background:#fff;color:#0b2748}',
      '#demo-review-surface .demo-review-actions .btn{background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.30);color:#fff;min-height:36px;padding:7px 10px}',
      '#demo-review-surface .demo-review-actions .btn:hover{background:rgba(255,255,255,.18)}',
      '#demo-review-surface .demo-review-frame-shell{padding:12px;background:#dbe4ef}',
      '#demo-review-frame{display:block;width:100%;height:840px;border:0;background:#dbe4ef;border-radius:7px}',
      '#demo-review-surface .demo-review-note{margin:0;padding:9px 18px;border-top:1px solid var(--border,#e2e8f0);color:var(--text-muted,#64748b);font-size:11px;line-height:1.45}',
      '#demo-review-surface .demo-review-note strong{color:var(--text-main,#0f172a)}',
      '#panel-3.demo-review-active #page3-connected-kpi-host,',
      '#panel-3.demo-review-active #page3-stable-shell,',
      '#panel-3.demo-review-active #report-controls-container,',
      '#panel-3.demo-review-active #page3-report-controls,',
      '#panel-3.demo-review-active #optional-print-controls,',
      '#panel-3.demo-review-active #docx-delivery-panel,',
      '#panel-3.demo-review-active #page3-print-required{display:none!important}',
      '@media(max-width:760px){#demo-review-surface .demo-review-head{display:block}#demo-review-surface .demo-review-actions{justify-content:flex-start;margin-top:12px}#demo-review-frame{height:620px}#demo-review-surface .demo-review-head p{font-size:12px}}'
    ].join('');
    document.head.appendChild(style);
  }

  function dispatch(el, type) {
    if (!el) return;
    el.dispatchEvent(new Event(type, { bubbles: true }));
  }

  function editRole(node) {
    if (!node || !node.matches) return '';
    if (node.matches('.sbs-kpi-label-input')) return 'label';
    if (node.matches('.sbs-parsed-value-input')) return 'previous';
    if (node.matches('.sbs-parsed-rating')) return 'previousRating';
    if (node.matches('.sbs-current-value')) return 'current';
    if (node.matches('.sbs-current-rating')) return 'currentRating';
    var field = String(node.getAttribute('data-kpi-field') || '').toLowerCase();
    if (field === 'label') return 'label';
    if (/previous.*value|last.*value/.test(field)) return 'previous';
    if (/previous.*rating|last.*rating/.test(field)) return 'previousRating';
    if (/current.*value|this.*value/.test(field)) return 'current';
    if (/current.*rating|this.*rating/.test(field)) return 'currentRating';
    return '';
  }

  function rowLabel(row) {
    if (!row) return '';
    var labelNode = row.querySelector('.sbs-kpi-label-input') || row.querySelector('.sbs-kpi-label') || (row.cells && row.cells[0]);
    var label = labelNode ? (('value' in labelNode ? labelNode.value : '') || labelNode.textContent || '') : '';
    return String(label).trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function rowIdentity(row) {
    if (!row || !row.getAttribute) return '';
    var key = String(row.getAttribute('data-column-key') || '').trim().toLowerCase();
    if (key) return key;
    var label = rowLabel(row);
    if (label) return 'label:' + label;
    var parent = row.parentElement;
    return parent ? 'row:' + Array.prototype.indexOf.call(parent.children, row) : '';
  }

  function kpiRows() {
    return Array.prototype.slice.call(document.querySelectorAll('#panel-2 #page2-sbs-grid tbody tr:not(.sbs-loading-row), #page3-connected-kpi-host tr')).filter(function (row) {
      return row.closest('#panel-2') || row.hasAttribute('data-column-key') || row.querySelector('.sbs-current-value');
    });
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (!el) return false;
    el.value = value == null ? '' : String(value);
    dispatch(el, 'input');
    dispatch(el, 'change');
    return true;
  }

  function ensureOption(id, value) {
    var el = document.getElementById(id);
    if (!el || !value) return;
    var exists = Array.prototype.slice.call(el.options).some(function (candidate) {
      return candidate.value === value || candidate.textContent.trim() === value;
    });
    if (exists) return;
    var option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    state.addedOptions.push([el, option, el.value]);
    el.appendChild(option);
  }

  function setSelectByText(id, matcher) {
    var el = document.getElementById(id);
    if (!el) return false;
    var option = Array.prototype.slice.call(el.options).find(function (candidate) {
      return matcher(candidate.textContent.trim(), candidate.value);
    });
    if (!option) return false;
    el.value = option.value;
    dispatch(el, 'change');
    return true;
  }

  function launcher() {
    var actions = $('#page3-preview-section .page3-section-actions')
      || $('#btn-export-review-docx-top')?.parentElement
      || $('#page3-stable-shell')?.previousElementSibling;
    if (!actions) return;
    var button = $('#btn-load-demo-review');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.id = 'btn-load-demo-review';
      button.className = 'btn btn-secondary';
      button.title = 'Load or reload the fictional October 2026 demo review';
      button.setAttribute('aria-pressed', 'false');
      button.innerHTML = '<i class="fas fa-wand-magic-sparkles" aria-hidden="true"></i> Load demo review';
      actions.insertBefore(button, actions.firstChild);
    }
    button.setAttribute('aria-pressed', String(state.active));
    var mode = state.active ? 'reload' : 'load';
    if (button.dataset.demoReviewMode !== mode) {
      button.dataset.demoReviewMode = mode;
      button.innerHTML = '<i class="fas fa-wand-magic-sparkles" aria-hidden="true"></i> ' + (state.active ? 'Reload demo' : 'Load demo review');
    }
  }

  function mountSurface() {
    var host = $('#page3-preview-section') || $('#page3-stable-shell')?.parentElement;
    if (!host) return null;
    var existing = document.getElementById('demo-review-surface');
    if (existing) {
      state.surface = existing;
      state.frame = document.getElementById('demo-review-frame');
      return existing;
    }
    var shell = document.getElementById('page3-stable-shell');
    var surface = document.createElement('section');
    surface.id = 'demo-review-surface';
    surface.className = 'demo-review-surface';
    surface.setAttribute('aria-label', 'Polished demo review document');
    surface.innerHTML = [
      '<div class="demo-review-head">',
      '  <div>',
      '    <span class="demo-review-kicker">Demo review · fictional data</span>',
      '    <strong>Jordan Avery <span>· October 2026</span></strong>',
      '    <p>This is a three-page sample review with made-up names, numbers and notes. Page 3 holds two sample reporting tables.</p>',
      '  </div>',
      '  <div class="demo-review-actions">',
      '    <div class="demo-review-pages" role="group" aria-label="Demo preview page">',
      '      <button type="button" data-demo-review-page="1" class="is-active" aria-pressed="true">Page 1</button>',
      '      <button type="button" data-demo-review-page="2" aria-pressed="false">Page 2</button>',
      '      <button type="button" data-demo-review-page="3" aria-pressed="false">Page 3</button>',
      '    </div>',
      '    <button type="button" class="btn btn-secondary" id="demo-review-print" title="Print the three-page review"><i class="fas fa-print" aria-hidden="true"></i> Print</button>',
      '    <button type="button" class="btn btn-secondary" id="demo-review-word" title="Download the polished Word file"><i class="fas fa-file-word" aria-hidden="true"></i> Word</button>',
      '    <button type="button" class="btn btn-secondary" id="demo-review-close" title="Return to the normal review document"><i class="fas fa-xmark" aria-hidden="true"></i> Close</button>',
      '  </div>',
      '</div>',
      '<div class="demo-review-frame-shell">',
      '  <iframe id="demo-review-frame" title="Jordan Avery October 2026 demo performance review" loading="eager"></iframe>',
      '</div>',
      '<p class="demo-review-note"><strong>Source:</strong> fictional demo data. All names, numbers and notes are invented. This sample does not use real employee records and does not write to Dataverse. <span id="demo-review-status" aria-live="polite"></span></p>'
    ].join('');
    if (shell && shell.parentNode === host) shell.insertAdjacentElement('afterend', surface);
    else host.appendChild(surface);
    state.surface = surface;
    state.frame = document.getElementById('demo-review-frame');
    state.frame.addEventListener('load', frameLoaded);
    return surface;
  }

  function frameLoaded() {
    var frame = state.frame;
    if (!frame || !frame.contentDocument) return;
    var doc = frame.contentDocument;
    try {
      doc.querySelectorAll('.toolbar').forEach(function (node) { node.remove(); });
      var style = doc.createElement('style');
      style.id = 'demo-review-frame-style-v527';
      style.textContent = [
        'html,body{background:#dbe4ef!important;min-height:100%!important}',
        'body{padding:0!important;margin:0!important}',
        '.sheet{margin:18px auto!important;box-shadow:0 12px 28px rgba(15,23,42,.16)!important}',
        '@media(max-width:760px){.sheet{margin:10px auto!important;border-radius:0!important}}'
      ].join('');
      doc.head.appendChild(style);
      state.ready = true;
      window.__demoReviewFrameReady = true;
      window.__demoReviewFrame = frame;
      goToPage(state.page || 1);
    } catch (err) {
      console.error('[Demo review] frame styling failed', err);
    }
  }

  function goToPage(page) {
    state.page = Number(page) || 1;
    var frame = state.frame;
    if (!frame || !frame.contentDocument) return;
    var doc = frame.contentDocument;
    var sheet = doc.getElementById('review-page-' + state.page);
    if (sheet && frame.contentWindow) {
      frame.contentWindow.scrollTo(0, Math.max(0, sheet.offsetTop - 8));
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-demo-review-page]'), function (button) {
      var active = Number(button.getAttribute('data-demo-review-page')) === state.page;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name || DOCX_NAME;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  async function getDocxBlob() {
    if (state.docxBlob instanceof Blob && state.docxBlob.size) return state.docxBlob;
    var response = await fetch(ASSETS.docx + '?v=' + Date.now(), { cache: 'no-store' });
    if (!response.ok) throw new Error('The polished Word file is not available (HTTP ' + response.status + ').');
    var blob = await response.blob();
    if (!blob.size) throw new Error('The polished Word file is empty.');
    state.docxBlob = blob;
    return blob;
  }

  async function markDocxReady() {
    var blob = await getDocxBlob();
    window.__reviewDocxBlob = blob;
    window.__reviewDocxName = DOCX_NAME;
    window.__reviewDocxAttachment = new File([blob], DOCX_NAME, {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
    window.__prDocxExportedV52534 = true;
    window.__prDocxExportedAtV52534 = Date.now();
    window.__demoReviewDocxBlob = blob;
    var note = document.getElementById('demo-review-status');
    if (note) note.textContent = 'Polished Word document ready.';
    try { window.dispatchEvent(new CustomEvent('review-docx-ready')); } catch (_) {}
    if (typeof window.syncPage3Completion === 'function') {
      try { window.syncPage3Completion(); } catch (_) {}
    }
    return blob;
  }

  async function exportDemoDocx() {
    var blob = await markDocxReady();
    downloadBlob(blob, DOCX_NAME);
    toast('Polished demo Word document ready.');
    return blob;
  }

  function installExport() {
    if (state.installed) return;
    state.originalExport = window.exportCompletedReviewDocx;
    state.originalGenerate = window.generateCompletedReviewDocx;
    state.installed = true;
    window.exportCompletedReviewDocx = exportDemoDocx;
    window.generateCompletedReviewDocx = exportDemoDocx;
    window.__demoReviewExportActive = true;
  }

  function removeExport() {
    if (!state.installed) return;
    if (state.originalExport) window.exportCompletedReviewDocx = state.originalExport;
    if (state.originalGenerate) window.generateCompletedReviewDocx = state.originalGenerate;
    state.installed = false;
    window.__demoReviewExportActive = false;
  }

  function installPrint() {
    if (state.originalPrint) return;
    state.originalPrint = window.print.bind(window);
    window.print = function () {
      if (state.active && state.frame && state.frame.contentWindow) {
        try {
          state.frame.contentWindow.focus();
          state.frame.contentWindow.print();
          return;
        } catch (err) {
          console.error('[Demo review] print failed', err);
        }
      }
      state.originalPrint();
    };
  }

  function removePrint() {
    if (!state.originalPrint) return;
    window.print = state.originalPrint;
    state.originalPrint = null;
  }

  function printDemo() {
    if (!state.frame || !state.frame.contentWindow) {
      error('The demo document is still loading.');
      return;
    }
    state.frame.contentWindow.focus();
    state.frame.contentWindow.print();
  }

  function hideOld() {
    var selectors = [
      '#page3-connected-kpi-host',
      '#page3-stable-shell',
      '#report-controls-container',
      '#page3-report-controls',
      '#optional-print-controls',
      '#docx-delivery-panel',
      '#page3-print-required'
    ];
    selectors.forEach(function (selector) {
      Array.prototype.forEach.call(document.querySelectorAll(selector), function (node) {
        if (node.id === 'demo-review-surface') return;
        if (state.hidden.some(function (item) { return item[0] === node; })) return;
        state.hidden.push([node, node.getAttribute('style')]);
        if (node.id === 'page3-connected-kpi-host') {
          node.style.setProperty('visibility', 'hidden', 'important');
          node.style.setProperty('position', 'absolute', 'important');
          node.style.setProperty('left', '-10000px', 'important');
          node.style.setProperty('height', '0', 'important');
          node.style.setProperty('overflow', 'hidden', 'important');
          node.style.setProperty('pointer-events', 'none', 'important');
        } else {
          node.style.setProperty('display', 'none', 'important');
        }
      });
    });
  }

  function restoreOld() {
    state.hidden.forEach(function (item) {
      var node = item[0];
      if (node && node.isConnected) {
        if (item[1] == null) node.removeAttribute('style');
        else node.setAttribute('style', item[1]);
      }
    });
    state.hidden = [];
  }

  function fillKpis(data) {
    if (!data || !data.kpis) return false;
    var thisMonth = {};
    var lastMonth = {};
    (data.kpis.thisMonth.values || []).forEach(function (item) { thisMonth[item.name] = item; });
    (data.kpis.lastMonth.values || []).forEach(function (item) { lastMonth[item.name] = item; });
    var seen = {};
    function userEdited(node) { return !!(node && node.dataset && node.dataset.demoUserEdited === '1'); }
    function applySavedEdits(row, key) {
      var label = rowLabel(row);
      var saved = state.userEdits[key]
        || (label && state.userEdits['label:' + label])
        || (key.indexOf('label:') === 0 ? state.userEdits[key.slice(6)] : null);
      if (!saved) return;
      row.querySelectorAll('input,select,textarea').forEach(function (node) {
        var role = editRole(node);
        if (!role || !Object.prototype.hasOwnProperty.call(saved, role)) return;
        node.dataset.demoUserEdited = '1';
        if (node.value !== saved[role]) {
          node.value = saved[role];
          dispatch(node, 'input');
          dispatch(node, 'change');
        }
      });
    }
    function setFieldValue(node, value) {
      if (!node || userEdited(node)) return;
      var next = value == null ? '' : String(value);
      if (node.value === next) return;
      node.value = next;
      dispatch(node, 'input');
      dispatch(node, 'change');
    }
    kpiRows().forEach(function (row) {
      var key = rowIdentity(row);
      if (!key || seen[key]) return;
      seen[key] = true;
      var labelInput = row.querySelector('.sbs-kpi-label-input');
      var label = rowLabel(row);
      if (labelInput && state.originalLabels[key] == null) state.originalLabels[key] = labelInput.value;
      applySavedEdits(row, key);
      var name = KPI_ALIASES[key] || KPI_ALIASES[key.replace(/^label:/, '')] || KPI_ALIASES[label];
      if (!name) return;
      var current = thisMonth[name];
      var previous = lastMonth[name];
      if (!current || !previous) return;
      if (labelInput && !userEdited(labelInput) && /^optional-kpi-\d+$/i.test(key) && (labelInput.value === '' || /^optional\s+kpi\s+\d+$/i.test(String(labelInput.value).trim()))) {
        labelInput.value = name;
        dispatch(labelInput, 'input');
        dispatch(labelInput, 'change');
      }
      var lastInput = row.querySelector('.sbs-parsed-value-input');
      var currentInput = row.querySelector('.sbs-current-value');
      var lastRating = row.querySelector('.sbs-parsed-rating');
      var currentRating = row.querySelector('.sbs-current-rating') || row.querySelector('select[data-kpi-field="This Month Rating"]');
      setFieldValue(lastInput, previous.value);
      setFieldValue(currentInput, current.value);
      if (lastRating && !userEdited(lastRating) && previous.rating && lastRating.value !== previous.rating) {
        lastRating.value = previous.rating;
        dispatch(lastRating, 'change');
      }
      if (currentRating && !userEdited(currentRating) && current.rating && currentRating.value !== current.rating) {
        currentRating.value = current.rating;
        dispatch(currentRating, 'change');
      }
    });
  }

  var refreshTimer = 0;

  function resetDemoEdits() {
    state.userEdits = {};
    state.fieldEdits = {};
    document.querySelectorAll('[data-demo-user-edited]').forEach(function (node) {
      delete node.dataset.demoUserEdited;
    });
    Object.keys(QUALITATIVE_FIELDS).forEach(function (id) {
      var node = document.getElementById(id);
      if (node) delete node.dataset.userEdited;
    });
    kpiRows().forEach(function (row) {
      var key = rowIdentity(row);
      var original = state.originalLabels[key];
      var input = row.querySelector('.sbs-kpi-label-input');
      if (!input || original == null || input.value === original) return;
      input.value = original;
      dispatch(input, 'input');
      dispatch(input, 'change');
    });
  }

  function applyFieldEdits() {
    Object.keys(state.fieldEdits).forEach(function (id) {
      var node = document.getElementById(id);
      if (!node || node.value === state.fieldEdits[id]) return;
      node.value = state.fieldEdits[id];
      dispatch(node, 'input');
      dispatch(node, 'change');
    });
  }

  function ensureEmployeeFields() {
    if (!state.active || !state.data || !state.data.employee) return;
    var employee = state.data.employee;
    [
      ['job-title', employee.jobTitle],
      ['department', employee.department],
      ['manager-name', employee.manager],
      ['sr-manager-name', employee.seniorManager],
      ['reviewer-name', employee.reviewer],
      ['review-date', employee.reviewDate]
    ].forEach(function (pair) {
      var node = document.getElementById(pair[0]);
      if (node && !node.value && pair[1]) {
        node.value = pair[1];
        dispatch(node, 'input');
        dispatch(node, 'change');
      }
    });
  }

  function refreshDemoFields() {
    if (!state.active || !state.data) return;
    ensureEmployeeFields();
    applyFieldEdits();
    fillKpis(state.data);
    fillRatings(state.data, false);
  }

  // Demo mode owns KPI values while it is active, so one event-driven refresh
  // is enough when the app emits a KPI or panel event.
  function scheduleDemoRefresh() {
    if (!state.active || !state.data || refreshTimer) return;
    refreshTimer = setTimeout(function () {
      refreshTimer = 0;
      refreshDemoFields();
    }, 80);
  }

  function qualitativeValue(data, id) {
    var keys = Array.isArray(QUALITATIVE_FIELDS[id]) ? QUALITATIVE_FIELDS[id] : [QUALITATIVE_FIELDS[id]];
    return keys.map(function (key) {
      var value = data ? data[key] : '';
      return Array.isArray(value) ? value.join('\n') : String(value || '');
    }).join('\n');
  }

  function isolatedEditorText(id) {
    var frame = document.getElementById(id + '-isolated-editor');
    try {
      return frame?.contentDocument?.body?.textContent || '';
    } catch (_) {
      return '';
    }
  }

  function syncIsolatedEditor(id) {
    var source = document.getElementById(id);
    var frame = document.getElementById(id + '-isolated-editor');
    if (!source || !frame) return;
    var write = function () {
      try {
        var body = frame.contentDocument?.body;
        if (body && body.textContent !== source.value) body.innerText = source.value;
      } catch (_) {}
    };
    write();
    if (frame.dataset.demoRestoreBound === '1') return;
    frame.dataset.demoRestoreBound = '1';
    frame.addEventListener('load', function () {
      try {
        var body = frame.contentDocument?.body;
        if (body && !body.textContent.trim() && source.value) body.innerText = source.value;
      } catch (_) {}
    });
  }

  function fillQualitative(data) {
    Object.keys(QUALITATIVE_FIELDS).forEach(function (id) {
      var node = document.getElementById(id);
      if (!node || node.dataset.demoUserEdited === '1' || node.dataset.userEdited === 'true') return;
      var text = qualitativeValue(data, id);
      if (node.value !== text) {
        node.value = text;
        dispatch(node, 'input');
        dispatch(node, 'change');
      }
      syncIsolatedEditor(id);
    });
  }

  function fillRatings(data, force) {
    if (!data || !data.ratings) return;
    [['eom-overall-rating', data.ratings.overall], ['eom-attendance-rating', data.ratings.attendance]].forEach(function (pair) {
      var node = document.getElementById(pair[0]);
      if (!node) return;
      if (node.dataset.demoUserEdited === '1' || node.dataset.userEdited === 'true') return;
      var value = DEMO_RATINGS[String(pair[1] || '').toUpperCase()];
      if (!value) return;
      if (!Array.prototype.slice.call(node.options).some(function (option) { return option.value === value; })) return;
      if (!force && node.value) return;
      if (node.value !== value) {
        node.value = value;
        dispatch(node, 'input');
        dispatch(node, 'change');
        if (node.value !== value) {
          // A restore listener put the old value back. Demo data owns an unedited field.
          node.value = value;
          dispatch(node, 'change');
        }
      }
      if (typeof window.colorRating === 'function') window.colorRating(node);
      if (node.getAttribute('aria-invalid') === 'true') node.removeAttribute('aria-invalid');
    });
  }

  function restoreQualitative(data) {
    var compact = function (value) { return String(value || '').replace(/\s+/g, ''); };
    Object.keys(QUALITATIVE_FIELDS).forEach(function (id) {
      var node = document.getElementById(id);
      if (!node || node.dataset.demoUserEdited === '1' || node.dataset.userEdited === 'true') return;
      var sample = qualitativeValue(data, id);
      if (!sample) return;
      var sourceText = String(node.value || '');
      var editorText = String(isolatedEditorText(id) || '');
      var sampleKey = compact(sample);
      var editorCustom = editorText.trim() && compact(editorText) !== sampleKey;
      if (editorCustom) return;
      var sourceCustom = sourceText.trim() && compact(sourceText) !== sampleKey;
      if (sourceCustom) {
        if (!editorText.trim()) syncIsolatedEditor(id);
        return;
      }
      if (node.value !== sample) {
        node.value = sample;
        dispatch(node, 'input');
        dispatch(node, 'change');
      }
      syncIsolatedEditor(id);
    });
  }

  function show() {
    var surface = mountSurface();
    if (!surface) {
      error('The final document section is not ready. Open Page 3 and try again.');
      return;
    }
    injectStyles();
    state.active = true;
    var panel = document.getElementById('panel-3');
    if (panel) panel.classList.add('demo-review-active');
    hideOld();
    surface.classList.add('is-open');
    surface.hidden = false;
    if (state.frame && !state.frame.getAttribute('src')) {
      state.frame.src = ASSETS.html + '?embed=1&v=' + Date.now();
    }
    installPrint();
    installExport();
    window.__demoReviewActive = true;
    window.__demoReviewState = state;
    launcher();
  }

  function close() {
    state.active = false;
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = 0;
    }
    removePrint();
    removeExport();
    var panel = document.getElementById('panel-3');
    if (panel) panel.classList.remove('demo-review-active');
    var surface = document.getElementById('demo-review-surface');
    if (surface) {
      surface.classList.remove('is-open');
      surface.hidden = true;
    }
    state.addedOptions.forEach(function (item) {
      var select = item[0], option = item[1], previous = item[2];
      if (select && option && option.parentNode === select) {
        if (select.value === option.value) select.value = previous || '';
        select.removeChild(option);
      }
    });
    state.addedOptions = [];
    restoreOld();
    window.__demoReviewActive = false;
    launcher();
  }

  async function fillSetup(data) {
    if (!data || !data.employee) return;
    var employee = data.employee;
    setSelectByText('review-type', function (text) { return /end of month|^eom$/i.test(text); });
    ensureOption('employee-name', employee.name);
    ensureOption('review-period', data.document.reviewPeriod);
    setSelectByText('employee-name', function (text) { return text === employee.name; });
    await wait(160);
    setText('job-title', employee.jobTitle);
    setText('department', employee.department);
    setText('manager-name', employee.manager);
    setText('sr-manager-name', employee.seniorManager);
    setText('reviewer-name', employee.reviewer);
    setText('review-date', employee.reviewDate);
    var periodSelect = document.getElementById('review-period');
    if (periodSelect) periodSelect.dataset.userSelected = 'true';
    setSelectByText('review-period', function (text) { return text === data.document.reviewPeriod; });
    if (document.getElementById('employee-id')) setText('employee-id', '');
    if (document.getElementById('hire-date')) setText('hire-date', '');
    window.refreshStep1ValidationV68?.();
    window.applyUserExperienceFlowV68?.();
  }

  async function load() {
    resetDemoEdits();
    if (state.active && state.ready) {
      await fillSetup(state.data);
      fillQualitative(state.data);
      refreshDemoFields();
      fillRatings(state.data, true);
      show();
      return;
    }
    var button = document.getElementById('btn-load-demo-review');
    if (button) button.disabled = true;
    try {
      if (!state.data) {
        var response = await fetch(ASSETS.json + '?v=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) throw new Error('The demo data is not available (HTTP ' + response.status + ').');
        state.data = await response.json();
      }
      window.__demoReviewData = state.data;
      await fillSetup(state.data);
      // Keep this early pass: the app's first row render depends on it.
      fillKpis(state.data);
      fillQualitative(state.data);
      fillRatings(state.data, true);
      await wait(350);
      fillKpis(state.data);
      show();
      toast('Demo review loaded.');
    } catch (err) {
      console.error('[Demo review]', err);
      error('The demo review could not load: ' + (err && err.message ? err.message : String(err)));
    } finally {
      if (button) button.disabled = false;
      launcher();
    }
  }

  function rememberUserEdit(target) {
    if (!target || !target.closest) return;
    var row = target.closest('#panel-2 tr, #page3-connected-kpi-host tr');
    if (row) {
      var role = editRole(target);
      var key = rowIdentity(row);
      if (!key || !role) return;
      var saved = state.userEdits[key] || (key.indexOf('label:') === 0 ? state.userEdits[key.slice(6)] : null) || {};
      state.userEdits[key] = saved;
      var label = rowLabel(row);
      if (label) state.userEdits['label:' + label] = saved;
      saved[role] = target.value;
      return;
    }
    if (target.id && target.matches && target.matches('input:not([type="file"]), select, textarea') && target.closest('#panel-1, #panel-2, #panel-3')) {
      state.fieldEdits[target.id] = target.value;
    }
  }

  function markUserEdit(event) {
    if (!event.isTrusted) return;
    var target = event.target;
    if (!target || !target.closest) return;
    if (target.closest('#panel-1, #panel-2, #page2-sbs-grid, #page3-connected-kpi-host')) {
      target.dataset.demoUserEdited = '1';
      rememberUserEdit(target);
      scheduleDemoRefresh();
    }
  }
  document.addEventListener('input', markUserEdit, true);
  document.addEventListener('change', markUserEdit, true);

  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    if (target.closest('#btn-load-demo-review')) {
      event.preventDefault();
      load();
      return;
    }
    if (target.closest('#demo-review-close')) {
      event.preventDefault();
      close();
      return;
    }
    if (target.closest('#demo-review-print')) {
      event.preventDefault();
      printDemo();
      return;
    }
    if (target.closest('#demo-review-word')) {
      event.preventDefault();
      exportDemoDocx().catch(function (err) { error(err.message || String(err)); });
      return;
    }
    var pageButton = target.closest('[data-demo-review-page]');
    if (pageButton) {
      event.preventDefault();
      goToPage(pageButton.getAttribute('data-demo-review-page'));
    }
  });

  ['kpi-table-ready', 'workflow-panel-changed', 'page2-opened'].forEach(function (name) {
    window.addEventListener(name, function () {
      scheduleDemoRefresh();
    }, true);
  });
  window.addEventListener('saved-review-restored', function () {
    if (state.active) {
      restoreQualitative(state.data);
      fillRatings(state.data, false);
    }
  }, true);
  window.addEventListener('load', function () {
    if (state.active) restoreQualitative(state.data);
    scheduleDemoRefresh();
  }, { once: true });

  function settle() {
    injectStyles();
    launcher();
    if (state.active) show();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', settle, { once: true });
  } else {
    settle();
  }
  var pending = 0;
  new MutationObserver(function (mutations) {
    if (pending) return;
    pending = requestAnimationFrame(function () {
      pending = 0;
      if (!state.active) {
        launcher();
        return;
      }
      var kpiChanged = mutations.some(function (mutation) {
        return Array.prototype.some.call(mutation.addedNodes || [], function (node) {
          return node.nodeType === 1 && ((node.matches && node.matches('#page2-sbs-grid tr, .sbs-current-value, .sbs-parsed-value-input')) || (node.querySelector && node.querySelector('#page2-sbs-grid tr, .sbs-current-value, .sbs-parsed-value-input')));
        });
      });
      show();
      if (kpiChanged) scheduleDemoRefresh();
    });
  }).observe(document.body, { childList: true, subtree: true });

  window.loadDemoReviewV527 = load;
  window.closeDemoReviewV527 = close;
  window.__demoReviewLoader = { version: 'v527', load: load, close: close, state: state };
})();
