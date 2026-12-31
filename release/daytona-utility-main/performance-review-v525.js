/* Performance Review Portal v525 — saved reviews, Sync reset, canonical file naming.
   Loads last so it can reuse the portal controllers already installed by core/components. */
(() => {
'use strict';
if (window.__reviewPortalPolishingV525) return;
window.__reviewPortalPolishingV525 = true;

const DRAFT_KEY = 'performanceReview.drafts.v525';
const PROMPT_KEY = 'performanceReview.resumePrompt.v525';
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTH_ABBR = {January:'Jan',February:'Feb',March:'Mar',April:'Apr',May:'May',June:'Jun',July:'Jul',August:'Aug',September:'Sep',October:'Oct',November:'Nov',December:'Dec'};
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();

function toast(message, warn) {
  let box = document.getElementById('review-draft-toast-v525');
  if (!box) {
    box = document.createElement('div');
    box.id = 'review-draft-toast-v525';
    box.className = 'review-draft-toast-v525';
    box.setAttribute('role', 'status');
    document.body.appendChild(box);
  }
  box.textContent = message;
  box.classList.toggle('warn', !!warn);
  box.classList.add('show');
  clearTimeout(box.__timer);
  box.__timer = setTimeout(() => box.classList.remove('show'), 4200);
}

function readStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
    return {
      drafts: raw && typeof raw.drafts === 'object' ? raw.drafts : {},
      submitted: raw && typeof raw.submitted === 'object' ? raw.submitted : {}
    };
  } catch (_) {
    return { drafts: {}, submitted: {} };
  }
}
function writeStore(store) {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(store)); return true; }
  catch (error) { console.warn('[v525 drafts]', error); return false; }
}

function employeeName() {
  return clean(document.getElementById('employee-name')?.value || document.getElementById('employeeName')?.value || window.currentEmployeeName || '');
}
function employeeId() { return clean(document.getElementById('employee-id')?.value || ''); }
function reviewType() {
  const select = document.getElementById('review-type');
  const value = clean(select?.value);
  if (value) return value.toUpperCase();
  const label = clean(select?.selectedOptions?.[0]?.textContent);
  /* An unselected review type shows its placeholder ("— Select Review Type —"); never let that
     placeholder reach the canonical file name. */
  return !label || /^[\u2014\u2013-]|^(select|choose|pick)\b/i.test(label) ? 'EOM' : label.toUpperCase();
}
function reviewTypeLabel() {
  const select = document.getElementById('review-type');
  return clean(select?.selectedOptions?.[0]?.textContent) || reviewType();
}
function reviewPeriod() {
  const field = document.getElementById('review-period');
  return clean(field?.value || field?.selectedOptions?.[0]?.textContent || document.documentElement.dataset.selectedReviewPeriod || '');
}
function draftKey(name, type) {
  return (clean(name) || 'unselected').toLowerCase() + '|' + (clean(type) || 'eom').toLowerCase();
}
function activePanel() {
  for (const number of [1, 2, 3]) {
    const panel = document.getElementById('panel-' + number);
    if (!panel) continue;
    if (panel.getAttribute('aria-hidden') === 'true') continue;
    if (getComputedStyle(panel).display !== 'none') return number;
  }
  return 1;
}
function monthEndLabel() {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return end.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}
function periodEnd(period) {
  const text = clean(period);
  let match = text.match(/([A-Za-z]+)\s*(\d{4})/);
  let year, month;
  if (match) {
    month = MONTHS.findIndex(name => name.toLowerCase() === match[1].toLowerCase());
    year = Number(match[2]);
  } else {
    match = text.match(/(\d{4})-(\d{2})/);
    if (match) { year = Number(match[1]); month = Number(match[2]) - 1; }
  }
  if (year === undefined || month < 0 || Number.isNaN(year)) return null;
  return new Date(year, month + 1, 0, 23, 59, 59).getTime();
}
function prune() {
  const store = readStore();
  const now = Date.now();
  let changed = false;
  for (const [key, draft] of Object.entries(store.drafts)) {
    const base = Math.max(Number(draft?.updatedAt || 0), periodEnd(draft?.period) || 0);
    const end = base ? base + 45 * 86400000 : 0;
    if (end && end < now) { delete store.drafts[key]; changed = true; }
  }
  for (const [key, record] of Object.entries(store.submitted)) {
    const end = periodEnd(record?.period) || ((record?.at || 0) + 45 * 86400000);
    if (end < now) { delete store.submitted[key]; changed = true; }
  }
  if (changed) writeStore(store);
}

/* ---------- capture / restore ---------- */
function captureFields() {
  const fields = {};
  document.querySelectorAll('#main-app input[id],#main-app select[id],#main-app textarea[id]').forEach(field => {
    if (field.type === 'file' || field.type === 'password' || field.id === 'ack-checkbox') return;
    fields[field.id] = field.type === 'checkbox' ? !!field.checked : String(field.value ?? '');
  });
  return fields;
}
function rowValue(row, index) {
  const cell = row?.cells?.[index];
  if (!cell) return '';
  const control = cell.querySelector('input,textarea,select');
  const displayed = clean(control ? control.value : '');
  return displayed || clean(cell.textContent).replace(/^[—–-]$/, '');
}
function captureKpis() {
  return [...document.querySelectorAll('#page2-sbs-grid tbody tr:not(.sbs-loading-row)')].map(row => {
    const currentControl = row.cells?.[3]?.querySelector('input,textarea');
    return {
      label: clean(row.querySelector('.sbs-kpi-label-input')?.value || row.cells?.[0]?.textContent),
      previous: rowValue(row, 1),
      previousRating: clean(row.cells?.[2]?.querySelector('select')?.value).toUpperCase(),
      current: rowValue(row, 3),
      currentRating: clean(row.cells?.[4]?.querySelector('select')?.value).toUpperCase(),
      currentManager: !!currentControl && !!window.__managerKpiEditAuthorityV52560?.isOwned?.(currentControl)
    };
  }).filter(item => item.label && !/^KPI \/ Measure$/i.test(item.label));
}
function captureState() {
  return { fields: captureFields(), kpis: captureKpis(), managerKpiValues: window.__managerKpiEditAuthorityV52560?.values?.() || {}, panel: activePanel(), capturedAt: new Date().toISOString() };
}
function applyFields(fields) {
  if (!fields || typeof fields !== 'object') return;
  Object.entries(fields).forEach(([id, value]) => {
    const field = document.getElementById(id);
    if (!field || field.type === 'file') return;
    if (field.type === 'checkbox') {
      field.checked = !!value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (field.value === String(value ?? '')) return;
    field.value = String(value ?? '');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
function setCellValue(cell, value) {
  if (!cell) return;
  const control = cell.querySelector('input,textarea');
  if (control) {
    control.value = String(value ?? '');
    control.setAttribute('value', control.value);
    control.dataset.userEdited = 'true';
    control.dispatchEvent(new Event('input', { bubbles: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  cell.textContent = String(value ?? '');
}
function cellValue(cell) {
  if (!cell) return '';
  const control = cell.querySelector('input,textarea');
  return clean(control ? control.value : cell.textContent);
}
/* A review saved before the previous review arrived has blank previous cells. Those blanks must
   never erase the values a restored previous review has just filled in. */
function applyDraftCell(cell, value) {
  if (!clean(value) && cellValue(cell)) return;
  setCellValue(cell, value);
}
function applyDraftRating(select, value) {
  if (!clean(value) && clean(select?.value)) return;
  setRating(select, value);
}
function setRating(select, value) {
  if (!select) return;
  const code = /^(EE|ME|BE)$/.test(clean(value).toUpperCase()) ? clean(value).toUpperCase() : '';
  select.value = code;
  select.dataset.rating = code;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  if (window.colorRating) window.colorRating(select);
}
function applyKpis(kpis, attempt = 0) {
  if (!Array.isArray(kpis) || !kpis.length) return false;
  const rows = [...document.querySelectorAll('#page2-sbs-grid tbody tr:not(.sbs-loading-row)')];
  if (!rows.length) {
    if (attempt < 40) setTimeout(() => applyKpis(kpis, attempt + 1), 250);
    return false;
  }
  kpis.forEach(item => {
    const wanted = clean(item.label).toLowerCase();
    const row = rows.find(candidate => clean(candidate.querySelector('.sbs-kpi-label-input')?.value || candidate.cells?.[0]?.textContent).toLowerCase() === wanted);
    if (!row) return;
    applyDraftCell(row.cells?.[1], item.previous);
    applyDraftRating(row.cells?.[2]?.querySelector('select'), item.previousRating);
    applyDraftCell(row.cells?.[3], item.current);
    if (item.currentManager) window.__managerKpiEditAuthorityV52560?.remember?.(row.cells?.[3]?.querySelector('input,textarea'));
    applyDraftRating(row.cells?.[4]?.querySelector('select'), item.currentRating);
  });
  normalizeRatingColors();
  window.dispatchEvent(new CustomEvent('kpi-table-ready', { detail: { source: 'v525-draft-restore' } }));
  return true;
}

/* ---------- previous review on resume ---------- */
/* A new review downloads the rep's last review through the archive Flow, caches the document in
   IndexedDB (PerformanceReviewPortalPriorFileV524104) and parses its KPIs into
   window.previousReviewSnapshot. A resumed review must start with that same context instead of an
   empty comparison table, so restore it from the cache and fall back to the normal lookup when this
   rep has no cached copy yet. */
function priorReviewCache() {
  const cache = window.__priorReviewFileCacheV524104;
  return cache && typeof cache.read === 'function' ? cache : null;
}
function priorReviewKey() {
  try { return clean(priorReviewCache()?.key?.()); } catch (_) { return ''; }
}
function adoptPriorSnapshot(snapshot) {
  if (!snapshot) return false;
  window.previousReviewSnapshot = snapshot;
  window.previousReviewOpportunitiesLastMonth = snapshot.opportunitiesLastMonth || snapshot.opportunities || window.previousReviewOpportunitiesLastMonth || '';
  try { window.dispatchEvent(new CustomEvent('previous-review-parsed', { detail: snapshot })); } catch (error) { console.warn('[v525 prior review parse]', error); }
  return true;
}
function showCachedPriorReview(entry) {
  if (!entry?.base64) return false;
  /* The comparison viewer belongs to the core: it owns __pendingComparisonRender and
     __comparisonPreviewRendered, and it already falls back to __renderCachedPriorReviewV524104()
     when it has no viewer content. Overwriting those globals here made the viewer re-render from a
     stale cached copy, and forcing .btn-show-comparison / #parsed-file-info visible showed controls
     the core had deliberately hidden. Only the file name is refreshed now. */
  const name = document.getElementById('parsed-file-name');
  if (name && entry.fileName) name.textContent = entry.fileName;
  return true;
}
async function restorePriorReviewFromCache() {
  const cache = priorReviewCache();
  const target = priorReviewKey();
  if (!cache || !target) return null;
  let entry = null;
  try { entry = await cache.read(target); } catch (error) { console.warn('[v525 prior review cache]', error); return null; }
  if (!entry) return null;
  // Only fill in a missing snapshot: the saved-review controller restores one from its own record,
  // and that copy can carry corrections the cached parse does not have.
  const populated = Object.keys(window.previousReviewSnapshot?.metrics || {}).length > 0;
  if (entry.snapshot && !populated) adoptPriorSnapshot(entry.snapshot);
  showCachedPriorReview(entry);
  return entry;
}
/* Resume leans on the app's own archive lookup: the resumed selection change runs
   autoFillEmployee/restartHistory, which downloads, caches and parses the previous review. This only
   puts the cached copy back on screen, picks up a lookup that finishes afterwards, and offers an
   explicit download when this browser has nothing cached. */
let priorReviewResumePending = false;

function dismissPriorReviewOffer() {
  document.getElementById('prior-review-offer-v525')?.remove();
}
function offerPriorReviewDownload() {
  if (document.getElementById('prior-review-offer-v525')) return;
  const employee = employeeName();
  if (!employee || typeof window.fetchSharePointHistory !== 'function') return;
  const box = document.createElement('div');
  box.id = 'prior-review-offer-v525';
  box.className = 'prior-review-offer-v525';
  box.setAttribute('role', 'status');
  box.innerHTML = '<span>No previous review is cached in this browser for ' + escapeHtml(employee) + '.</span>' +
    '<button type="button" class="btn btn-primary" id="prior-review-offer-download-v525">Download previous review</button>' +
    '<button type="button" class="btn btn-secondary" id="prior-review-offer-close-v525">Dismiss</button>';
  document.body.appendChild(box);
  box.querySelector('#prior-review-offer-close-v525').addEventListener('click', dismissPriorReviewOffer);
  box.querySelector('#prior-review-offer-download-v525').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = 'Downloading…';
    try {
      // User asked for it, so this cannot race the selection pipeline the app starts by itself.
      await window.fetchSharePointHistory(employee);
      const entry = await restorePriorReviewFromCache();
      if (entry?.base64) {
        dismissPriorReviewOffer();
        toast('Previous review loaded for ' + employee + '.');
        return;
      }
      toast('No previous review came back for ' + employee + '.', true);
    } catch (error) {
      console.warn('[v525 prior review download]', error);
      toast('Could not download the previous review.', true);
    }
    button.disabled = false;
    button.textContent = 'Try again';
  });
}
async function restorePriorReviewForResume() {
  const entry = await restorePriorReviewFromCache();
  if (entry?.base64) {
    priorReviewResumePending = false;
    dismissPriorReviewOffer();
    return 'cache';
  }
  // The app's own lookup runs from the resumed selection change; stay ready to take its result.
  priorReviewResumePending = true;
  if (!entry) offerPriorReviewDownload();
  return entry ? 'snapshot' : '';
}
async function refreshPriorReviewAfterLookup() {
  if (!priorReviewResumePending) return;
  const entry = await restorePriorReviewFromCache();
  if (!entry?.base64) return;
  priorReviewResumePending = false;
  dismissPriorReviewOffer();
}
window.restorePriorReviewForResumeV525 = restorePriorReviewForResume;
window.refreshPriorReviewAfterLookupV525 = refreshPriorReviewAfterLookup;

/* ---------- save / resume ---------- */
function saveDraft(silent) {
  const name = employeeName();
  if (!name) {
    if (!silent) toast('Select an employee before saving this review.', true);
    return null;
  }
  const key = draftKey(name, reviewType());
  const store = readStore();
  const previous = store.drafts[key];
  store.drafts[key] = {
    key,
    employee: name,
    employeeId: employeeId(),
    reviewType: reviewType(),
    reviewLabel: reviewTypeLabel(),
    period: reviewPeriod(),
    updatedAt: Date.now(),
    state: captureState()
  };
  if (!writeStore(store)) {
    if (!silent) toast('This browser could not save the review. Local storage may be full or blocked.', true);
    return null;
  }
  window.__prLocalSaveAt = Date.now();
  try {
    document.body.classList.remove('behavior-has-unsaved');
    const saveState = document.getElementById('ux-save-state');
    if (saveState) {
      saveState.classList.add('saved');
      const label = saveState.querySelector('span:last-child');
      if (label) label.textContent = 'Changes held for this browser session';
    }
  } catch (_) {}
  if (!silent && !(window.__demoReviewActive === true && window.__demoSavingDraft !== true)) toast('Review saved in this browser until ' + monthEndLabel() + '.');
  renderDraftList();
  return { ...store.drafts[key], overwrote: !!previous };
}
let autosaveTimer = 0;
function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    if (document.getElementById('success-screen')?.style.display !== 'none') return;
    if (document.getElementById('main-app')?.classList.contains('docx-finalized')) return;
    if (!employeeName()) return;
    saveDraft(true);
  }, 1400);
}
function removeDraft(key) {
  const store = readStore();
  delete store.drafts[key];
  writeStore(store);
  renderDraftList();
  toast('Saved review removed from this browser.');
}
function resumeDraft(key) {
  const store = readStore();
  const draft = store.drafts[key];
  if (!draft) { toast('That saved review is no longer available.', true); return; }
  if (employeeName() && draftKey(employeeName(), reviewType()) !== key && employeeName() !== draft.employee) {
    if (!window.confirm('Pick up the saved review for ' + draft.employee + '? Unsaved changes in the current form will be replaced.')) return;
  }
  const kpis = draft.state?.kpis || [];
  const previousIdentity = draftKey(employeeName(), reviewType());
  applyFields(draft.state?.fields || {});
  try { window.__managerKpiEditAuthorityV52560?.seed?.(draft.state?.managerKpiValues || {}); } catch (_) {}
  if (previousIdentity !== key) {
    // Never show another employee's parsed prior review under this one. The cache restore below
    // (or the archive lookup the app starts on its own) fills it back in.
    window.previousReviewSnapshot = null;
    window.previousReviewOpportunitiesLastMonth = '';
  }
  setTimeout(() => applyKpis(kpis), 120);
  // Resume the previous review too: the parsed prior KPIs, the Opportunities Last Month text and
  // the downloaded previous form. Without this a resumed review opens with an empty comparison.
  restorePriorReviewForResume()
    .then(source => {
      // Draft values are applied last so a corrected prior value still wins over the parsed one.
      if (source === 'cache' && kpis.length) setTimeout(() => applyKpis(kpis), 200);
    })
    .catch(error => console.warn('[v525 resume prior review]', error));
  const panel = Number(draft.state?.panel) || 2;
  setTimeout(() => {
    try {
      if (panel >= 3 && typeof window.__legacyV439GoToPanel3 === 'function') window.__legacyV439GoToPanel3();
      else if (typeof window.goToPanel2 === 'function') window.goToPanel2();
    } catch (error) { console.warn('[v525 resume navigation]', error); }
  }, 260);
  closeDrafts();
  toast('Resumed ' + draft.employee + ' — ' + (draft.period || 'current review') + '.');
}

/* ---------- signed copy (stored with the draft) ---------- */
const SIGNED_DB = 'PerformanceReviewSignedV525';
const SIGNED_STORE = 'signed';
const SIGNED_UPLOAD_FLOW_URL = "https://e25b831597b0e29e9b9b7f764adfe8.0f.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/00/workflows/bebd63665136494c89da08eacecfedde/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=3awsBCQM9emaiQ30D8IERqMwkCwB0BX4SK0_blOgqhg";
function signedDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('IndexedDB is unavailable.')); return; }
    const request = indexedDB.open(SIGNED_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SIGNED_STORE)) db.createObjectStore(SIGNED_STORE, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function readFileBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.onerror = () => reject(reader.error || new Error('Unable to read the selected file.'));
    reader.readAsDataURL(file);
  });
}
function signedName(file) {
  const extension = (String(file?.name || '').match(/\.[a-z0-9]+$/i) || ['.pdf'])[0].toLowerCase();
  return (canonicalReviewFileNameV525('EOM.docx') || 'Performance Review').replace(/\.docx$/i, '') + '-Signed' + extension;
}
async function storeSignedFile(file) {
  const key = draftKey(employeeName(), reviewType()) + '|' + reviewPeriod();
  if (!/\.(docx|pdf)$/i.test(String(file?.name || ''))) throw new Error('Signed upload must be a .docx or .pdf file.');
  if (Number(file?.size || 0) > 32 * 1024 * 1024) throw new Error('Signed upload must be 32 MB or smaller.');
  const base64 = await readFileBase64(file);
  const db = await signedDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(SIGNED_STORE, 'readwrite');
    tx.objectStore(SIGNED_STORE).put({
      key,
      fileName: signedName(file),
      base64,
      type: file.type || '',
      savedAt: Date.now(),
      employee: employeeName(),
      period: reviewPeriod()
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  const savedName = signedName(file);
  const sharePointPath = reviewSharePointFolderV525() + '/' + savedName;

  let uploaded = false;
  let fileLink = '';
  let uploadError = '';
  try {
    const response = await fetch(SIGNED_UPLOAD_FLOW_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        action: 'UploadSignedReview',
        empName: employeeName(),
        employeeId: document.getElementById('employee-id')?.value || '',
        reviewType: reviewType(),
        reviewPeriod: reviewPeriod(),
        folder: reviewSharePointFolderV525(),
        fileName: savedName,
        contentType: file.type || 'application/octet-stream',
        fileContentBase64: base64,
        savedAt: Date.now(),
        source: 'PerformanceReviewPortal'
      })
    });
    const responseText = await response.text();
    let data = {};
    if (responseText) { try { data = JSON.parse(responseText); } catch (_) {} }
    if (!response.ok) throw new Error(data.message || data.error || ('HTTP ' + response.status));
    uploaded = data.success !== false;
    fileLink = String(data.fileLink || '');
    if (!fileLink) {
      fileLink = 'https://wbmasonco.sharepoint.com/sites/PodLeads/Shared%20Documents/' +
        reviewSharePointFolderV525().split('/').map(encodeURIComponent).join('/') + '/' + encodeURIComponent(savedName);
    }
    if (!uploaded) throw new Error(String(data.message || 'SharePoint upload was not accepted.'));
  } catch (error) {
    uploadError = String(error?.message || error);
  }

  return { signedName: savedName, key, sharePointPath, uploaded, fileLink, uploadError };
}

/* ---------- canonical file naming + year folder ---------- */
function noSpaceName(name) {
  const parts = clean(name).replace(/,/g, ' ').replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  return parts.length > 1 ? parts[0] + parts.slice(1).join('') : (parts[0] || 'Employee');
}
function canonicalReviewFileNameV525(suggested) {
  const name = noSpaceName(employeeName());
  const period = reviewPeriod();
  let stamp = '';
  let match = period.match(/([A-Za-z]+)\s*(\d{4})/);
  if (match) {
    const month = MONTHS.find(value => value.toLowerCase() === match[1].toLowerCase());
    stamp = (MONTH_ABBR[month] || match[1].slice(0, 3)) + match[2];
  } else if ((match = period.match(/(\d{4})-(\d{2})/))) {
    const month = Number(match[2]);
    stamp = (MONTH_ABBR[MONTHS[month - 1]] || String(month).padStart(2, '0')) + match[1];
  }
  const type = (reviewType() || 'EOM').replace(/[^A-Z0-9]/g, '') || 'EOM';
  return type + '_' + name + (stamp ? '_' + stamp : '') + '.docx';
}
function reviewSharePointFolderV525() {
  const year = (reviewPeriod().match(/(20\d{2})/) || [])[1] || String(new Date().getFullYear());
  return 'EOM & EOQ/' + year;
}
window.canonicalReviewFileNameV525 = canonicalReviewFileNameV525;
window.reviewSharePointFolderV525 = reviewSharePointFolderV525;

/* ---------- rating colour repair ---------- */
function normalizeRatingColors() {
  document.querySelectorAll('#page2-sbs-grid select.sbs-parsed-rating,#page2-sbs-grid select.sbs-current-rating,#page2-side-by-side-table select.sbs-parsed-rating,#page2-side-by-side-table select.sbs-current-rating,#page3-kpi-comparison select').forEach(select => {
    const code = clean(select.value).toUpperCase();
    if (!/^(EE|ME|BE)$/.test(code)) {
      ['color', 'background-color', 'border-color', 'font-weight'].forEach(property => select.style.removeProperty(property));
      select.classList.remove('rating-ee', 'rating-me', 'rating-be');
      select.removeAttribute('data-rating');
      select.closest('td')?.removeAttribute('data-rating');
      return;
    }
    select.dataset.rating = code;
    select.classList.add('rating-' + code.toLowerCase());
    if (window.colorRating) window.colorRating(select);
  });
}

/* ---------- Sync button ---------- */
// The first values every KPI row shows are the source of truth for Sync. They are captured before
// any reviewer edit and kept per row label, so a refresh/re-render cannot erase the baseline.
const baseline = new Map();
const frozenLabels = new Set();
let kpiEdited = false;
let applyingBaseline = false;
const blankSentinel = value => /^[—–-]$/.test(clean(value)) ? '' : clean(value);
function kpiRowKey(row) {
  return clean(row?.dataset?.columnKey || row?.dataset?.kpiId || row?.querySelector?.('.sbs-kpi-label-input')?.value || row?.cells?.[0]?.textContent).toLowerCase();
}
function captureBaseline(force) {
  if (applyingBaseline) return;
  if (force) { baseline.clear(); frozenLabels.clear(); }
  document.querySelectorAll(KPI_ROW_SELECTOR).forEach(row => {
    if (row.classList.contains('sbs-loading-row')) return;
    if (row.dataset.manualKpi === 'true' || row.dataset.customKpi === 'true') return;
    const label = clean(row.querySelector('.sbs-kpi-label-input')?.value || row.cells?.[0]?.textContent);
    const key = kpiRowKey(row);
    if (!key || /^KPI \/ Measure$/i.test(label)) return;
    if (frozenLabels.has(key)) return;
    const next = {
      label,
      previous: blankSentinel(rowValue(row, 1)),
      previousRating: clean(row.cells?.[2]?.querySelector('select')?.value).toUpperCase(),
      current: blankSentinel(rowValue(row, 3)),
      currentRating: clean(row.cells?.[4]?.querySelector('select')?.value).toUpperCase()
    };
    const current = baseline.get(key);
    if (current) {
      // Copies of the same KPI row live on several panels. Merge across them: the first copy may be
      // an empty skeleton while the visible copy holds the parsed values. Non-empty wins.
      baseline.set(key, {
        label: current.label || next.label,
        previous: current.previous || next.previous,
        previousRating: current.previousRating || next.previousRating,
        current: current.current || next.current,
        currentRating: current.currentRating || next.currentRating
      });
      return;
    }
    baseline.set(key, next);
  });
}
function freezeRowBaseline(target) {
  const row = target?.closest?.('tr[data-column-key]');
  if (!row) return;
  const key = kpiRowKey(row);
  if (!key) return;
  frozenLabels.add(key);
  if (!baseline.has(key) && row.dataset.manualKpi !== 'true') {
    baseline.set(key, {
      label: clean(row.querySelector('.sbs-kpi-label-input')?.value || row.cells?.[0]?.textContent),
      previous: blankSentinel(rowValue(row, 1)),
      previousRating: clean(row.cells?.[2]?.querySelector('select')?.value).toUpperCase(),
      current: blankSentinel(rowValue(row, 3)),
      currentRating: clean(row.cells?.[4]?.querySelector('select')?.value).toUpperCase()
    });
  }
}
const KPI_ROW_SELECTOR = '#page2-sbs-grid tbody tr,#page3-connected-kpi-host tbody tr,#unified-page3-kpi-editor tbody tr,#page2-side-by-side-table tbody tr';
function kpiDirty() {
  if (kpiEdited) return true;
  if ((window.__removedSideBySideKeys?.size || 0) > 0) return true;
  const rows = [...document.querySelectorAll(KPI_ROW_SELECTOR)].filter(row => !row.classList.contains('sbs-loading-row'));
  for (const row of rows) {
    const original = baseline.get(kpiRowKey(row));
    if (!original) continue;
    if (rowValue(row, 1) !== original.previous || rowValue(row, 3) !== original.current) return true;
    if (clean(row.cells?.[2]?.querySelector('select')?.value).toUpperCase() !== original.previousRating) return true;
    if (clean(row.cells?.[4]?.querySelector('select')?.value).toUpperCase() !== original.currentRating) return true;
  }
  const manual = sessionStorage.getItem('performanceReview.manualKpiRatings.v139') || '{}';
  try { if (Object.keys(JSON.parse(manual)).length > 0) return true; } catch (_) {}
  const inputs = [...document.querySelectorAll('#page2-sbs-grid tbody input')];
  if (inputs.some(input => input.dataset.kpiNameChanged === 'true')) return true;
  return false;
}
function restoreBaseline() {
  applyingBaseline = true;
  try {
    document.querySelectorAll(KPI_ROW_SELECTOR).forEach(row => {
      if (row.classList.contains('sbs-loading-row')) return;
      if (row.dataset.manualKpi === 'true' || row.dataset.customKpi === 'true') return;
      const original = baseline.get(kpiRowKey(row));
      if (!original) return;
      const labelInput = row.querySelector('.sbs-kpi-label-input');
      if (labelInput && original.label && labelInput.value !== original.label) {
        labelInput.value = original.label;
        labelInput.dataset.kpiNameChanged = 'false';
      }
      for (const [index, value] of [[1, original.previous], [3, original.current]]) {
        const cell = row.cells?.[index];
        if (!cell) continue;
        const control = cell.querySelector('input,textarea');
        const shown = String(value ?? '');
        if (control) {
          control.value = shown;
          if (shown) control.setAttribute('value', shown); else control.removeAttribute('value');
          control.dataset.userEdited = 'false';
          delete control.dataset.dirty;
          delete control.dataset.dailyValue;
          delete control.dataset.monthlyValue;
          delete control.dataset.aggregationMode;
          delete control.dataset.lastValidValue;
          control.dispatchEvent(new Event('input', { bubbles: true }));
          control.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          cell.textContent = shown || '—';
        }
      }
      for (const [index, value] of [[2, original.previousRating], [4, original.currentRating]]) {
        const select = row.cells?.[index]?.querySelector('select');
        if (!select) continue;
        select.value = value;
        select.dataset.rating = value;
      }
    });
    normalizeRatingColors();
    kpiEdited = false;
  } finally {
    applyingBaseline = false;
  }
}
let syncBusy = false;
function pruneKpiRowsToBaseline() {
  const allowed = new Set(baseline.keys());
  if (!allowed.size) return 0;
  let removed = 0;
  document.querySelectorAll(KPI_ROW_SELECTOR).forEach(row => {
    if (row.classList.contains('sbs-loading-row')) return;
    if (!row.isConnected) return;
    if (row.dataset.manualKpi === 'true' || row.dataset.customKpi === 'true') return;
    if (!allowed.has(kpiRowKey(row))) {
      row.remove();
      removed++;
    }
  });
  if (removed) normalizeRatingColors();
  return removed;
}
function resetRowKey(row) { return clean(row?.dataset?.columnKey || row?.dataset?.kpiId || '').toLowerCase(); }
function resetMapSet(name, key, value) {
  const map = window[name] || (window[name] = new Map());
  if (typeof map.set === 'function') map.set(key, value); else map[key] = value;
}
function resetMapDelete(name, key) {
  const map = window[name]; if (!map) return;
  if (typeof map.delete === 'function') map.delete(key); else delete map[key];
}
function copyControlDataset(el) {
  const out = {};
  if (el?.dataset) Object.keys(el.dataset).forEach(k => { out[k] = el.dataset[k]; });
  return out;
}
function controlTextValue(el) {
  if (!el) return '';
  return 'value' in el ? String(el.value ?? '') : String(el.textContent ?? '');
}
function snapshotResetRows() {
  const rows = new Map();
  document.querySelectorAll(KPI_ROW_SELECTOR).forEach(row => {
    if (row.classList.contains('sbs-loading-row')) return;
    const key = resetRowKey(row); if (!key) return;
    const label = row.querySelector('.sbs-kpi-label-input');
    const previous = row.querySelector('.sbs-parsed-value-input,.sbs-parsed-value');
    const current = row.querySelector('.sbs-current-value');
    const previousRating = row.querySelector('.sbs-parsed-rating');
    const currentRating = row.querySelector('.sbs-current-rating');
    rows.set(key, {
      manual: row.dataset.manualKpi === 'true' || row.dataset.customKpi === 'true',
      label: { value: controlTextValue(label), title: label?.title || '', dataset: copyControlDataset(label) },
      previous: { value: controlTextValue(previous), dataset: copyControlDataset(previous) },
      current: { value: controlTextValue(current), dataset: copyControlDataset(current) },
      previousRating: { value: clean(previousRating?.value).toUpperCase(), dataset: copyControlDataset(previousRating) },
      currentRating: { value: clean(currentRating?.value).toUpperCase(), dataset: copyControlDataset(currentRating) }
    });
  });
  return rows;
}
function applyControlSnapshot(el, snapshot) {
  if (!el || !snapshot) return;
  const value = String(snapshot.value ?? '');
  if ('value' in el) {
    el.value = value;
    if (value) el.setAttribute('value', value); else el.removeAttribute('value');
  }
  if (el.dataset) {
    Object.keys(el.dataset).forEach(k => { delete el.dataset[k]; });
    Object.entries(snapshot.dataset || {}).forEach(([k, v]) => { if (v !== undefined && v !== null) el.dataset[k] = String(v); });
  }
  if (snapshot.title !== undefined) el.title = snapshot.title;
}
function applyParsedPrevious(row, key, parsed) {
  const previous = row.querySelector('.sbs-parsed-value-input,.sbs-parsed-value');
  if (!previous) return;
  const value = String(parsed?.value ?? '');
  if ('value' in previous) {
    previous.value = value;
    if (value) previous.setAttribute('value', value); else previous.removeAttribute('value');
  } else {
    previous.textContent = value || '—';
  }
  if (previous.dataset) {
    previous.dataset.userEdited = 'false';
    delete previous.dataset.userTyped;
    delete previous.dataset.currentSource;
  }
  if (value) resetMapSet('__sideBySidePreviousValueEdits', key, value);
  else resetMapDelete('__sideBySidePreviousValueEdits', key);
}
async function runSync() {
  if (syncBusy) return;
  syncBusy = true;
  const button = document.getElementById('sbs-restore-rows');
  if (button) button.disabled = true;
  try {
    if (kpiDirty() && !window.confirm('Reset will restore the original parsed KPI values, restore removed rows, and discard the changes saved for this review. Continue?')) return;
    const parsedPrior = (typeof window.__kpiParsedPriorRowsV52564 === 'function' ? window.__kpiParsedPriorRowsV52564() : {}) || {};
    const rowsBeforeReset = snapshotResetRows();
    rowsBeforeReset.forEach((snapshot, key) => {
      const ownedCurrent = snapshot.current.dataset.currentSource === 'manager' || snapshot.current.dataset.userTyped === 'true';
      if (ownedCurrent) {
        snapshot.keepCurrent = false;
        resetMapDelete('__sideBySideValueEdits', key);
      }
    });
    window.__sbsUserRemovedAllRowsV529 = false;
    window.__removedSideBySideKeys?.clear?.();
    window.__sideBySidePreviousValueEdits?.clear?.();
    window.__sideBySideLabelEdits?.clear?.();
    window.__kpiTrackedEditsV224 = [];
    try { window.__managerKpiEditAuthorityV52560?.clearCurrent?.(); } catch (_) {}
    window.__sbsUserEditingV99 = false;
    const renderer = window.__v415KpiRenderer;
    try {
      if (typeof renderer?.refresh === 'function') await renderer.refresh();
      else if (typeof window.KpiRuntimeAuthorityV52422?.refresh === 'function') await window.KpiRuntimeAuthorityV52422.refresh();
      else if (typeof window.__v416Aggregation?.refresh === 'function') await window.__v416Aggregation.refresh();
    } catch (error) { console.warn('[v525 sync]', error); }
    await new Promise(resolve => setTimeout(resolve, 250));
    applyingBaseline = true;
    try {
      document.querySelectorAll(KPI_ROW_SELECTOR).forEach(row => {
        if (row.classList.contains('sbs-loading-row')) return;
        const key = resetRowKey(row); if (!key) return;
        const snapshot = rowsBeforeReset.get(key);
        const parsed = parsedPrior[key];
        if (snapshot) {
          const label = row.querySelector('.sbs-kpi-label-input');
          if (label) applyControlSnapshot(label, snapshot.label);
        }
        if (snapshot?.manual) {
          applyControlSnapshot(row.querySelector('.sbs-parsed-value-input,.sbs-parsed-value'), snapshot.previous);
        } else if (parsed) {
          applyParsedPrevious(row, key, parsed);
        }
        if (snapshot && snapshot.keepCurrent !== false) {
          const current = row.querySelector('.sbs-current-value');
          if (current) {
            const renderedValue = controlTextValue(current);
            applyControlSnapshot(current, snapshot.current);
            const restoredValue = String(snapshot.current.value ?? '');
            if (restoredValue && restoredValue !== renderedValue) resetMapSet('__sideBySideValueEdits', key, restoredValue);
            else if (!restoredValue) resetMapDelete('__sideBySideValueEdits', key);
          }
        }
        if (snapshot) {
          const previousRating = row.querySelector('.sbs-parsed-rating');
          const currentRating = row.querySelector('.sbs-current-rating');
          if (previousRating) {
            applyControlSnapshot(previousRating, snapshot.previousRating);
            window.SBSRatingController?.paint?.(previousRating, snapshot.previousRating.value);
            resetMapSet('__sideBySideRatingEdits', 'parsed:' + key, snapshot.previousRating.value);
          }
          if (currentRating) {
            applyControlSnapshot(currentRating, snapshot.currentRating);
            window.SBSRatingController?.paint?.(currentRating, snapshot.currentRating.value);
            resetMapSet('__sideBySideRatingEdits', 'current:' + key, snapshot.currentRating.value);
          }
        }
      });
    } finally {
      applyingBaseline = false;
    }
    kpiEdited = false;
    captureBaseline(true);
    pruneKpiRowsToBaseline();
    [120, 500, 1200, 2400, 3400].forEach(delay => setTimeout(pruneKpiRowsToBaseline, delay));
    const store = readStore();
    const key = draftKey(employeeName(), reviewType());
    if (key && store.drafts[key]) {
      store.drafts[key].state.kpis = [];
      store.drafts[key].state.fields = captureFields();
      delete store.drafts[key].state.managerKpiValues;
      writeStore(store);
      renderDraftList();
    }
    toast('KPI rows reset to the original parsed values.');
  } finally {
    setTimeout(() => {
      syncBusy = false;
      if (button?.isConnected) button.disabled = false;
    }, 900);
  }
}
function installSync() {
  const button = document.getElementById('sbs-restore-rows');
  if (button) {
    button.innerHTML = '<i aria-hidden="true" class="fas fa-rotate"></i> Reset KPI rows';
    button.title = 'Reset the KPI table to the original parsed values. Removed rows are restored.';
    button.removeAttribute('aria-label');
    button.dataset.v525Sync = 'true';
  }
  window.addEventListener('click', event => {
    if (!event.target?.closest?.('#sbs-restore-rows')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (syncBusy) return;
    void runSync();
  }, true);
}

/* ---------- modal ---------- */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}
function ensureModal() {
  let modal = document.getElementById('drafts-modal-v525');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'drafts-modal-v525';
  modal.className = 'review-draft-modal-v525';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'drafts-title-v525');
  modal.innerHTML = '<div class="review-draft-card-v525">' +
    '<div class="review-draft-head-v525"><div><h2 id="drafts-title-v525">Pick up where you left off</h2><p id="drafts-subtitle-v525">Reviews saved in this browser.</p></div>' +
    '<button class="btn btn-secondary" id="drafts-close-v525" type="button" aria-label="Close saved reviews">Close</button></div>' +
    '<div class="review-draft-body-v525"><div id="drafts-list-v525"></div>' +
    '<div class="review-draft-actions-v525"><button class="btn btn-primary" id="drafts-start-next-v525" type="button"><i class="fas fa-calendar-plus"></i> Start next month</button></div>' +
    '<p class="review-draft-note-v525">Drafts are kept in this browser until <span id="drafts-retention-v525"></span>. Submitting a review clears its draft.</p></div></div>';
  document.body.appendChild(modal);
  modal.addEventListener('click', event => { if (event.target === modal) closeDrafts(); });
  modal.querySelector('#drafts-close-v525').addEventListener('click', closeDrafts);
  modal.querySelector('#drafts-start-next-v525').addEventListener('click', () => {
    window.__startNextV526 = (window.__startNextV526 || 0) + 1;
    const previousPeriod = selectedReviewPeriod();
    const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    let nextPeriod = '';
    const match = previousPeriod.match(/^([A-Za-z]+)\s+(\d{4})$/);
    if (match && months.includes(match[1])) {
      const date = new Date(Number(match[2]), months.indexOf(match[1]) + 1, 1);
      nextPeriod = months[date.getMonth()] + ' ' + date.getFullYear();
    }
    closeDrafts();
    window.__prSuppressAuthToastUntil = Date.now() + 5000;
    try {
      if (typeof window.startFreshReviewV52479 === 'function') window.startFreshReviewV52479();
      else window.location.reload();
    } catch (_) { window.location.reload(); }
    if (nextPeriod) {
      let attempts = 0;
      const apply = () => {
        const field = document.getElementById('review-period');
        if (field) {
          if (field.tagName === 'SELECT') {
            const option = [...field.options].find(item => item.textContent.trim() === nextPeriod || item.value === nextPeriod);
            if (option) field.value = option.value;
          } else {
            field.value = nextPeriod;
          }
          field.dispatchEvent(new Event('change', { bubbles: true }));
        }
        attempts += 1;
        if (attempts > 50) clearInterval(timer);
      };
      const timer = setInterval(apply, 200);
      apply();
      window.showToast?.('Started the ' + nextPeriod + ' review.', 'success');
    }
  });
  modal.querySelector('#drafts-list-v525').addEventListener('click', event => {
    const resume = event.target.closest('[data-resume-draft]');
    if (resume) { resumeDraft(resume.dataset.resumeDraft); return; }
    const remove = event.target.closest('[data-delete-draft]');
    if (remove && window.confirm('Remove this saved review from this browser? This cannot be undone.')) removeDraft(remove.dataset.deleteDraft);
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && modal.classList.contains('open')) closeDrafts(); });
  return modal;
}
function formatSaved(draft) {
  const when = new Date(draft.updatedAt || Date.now());
  return when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' at ' + when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
function renderDraftList() {
  const modal = ensureModal();
  const list = modal.querySelector('#drafts-list-v525');
  if (!list) return;
  const drafts = Object.values(readStore().drafts).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  modal.querySelector('#drafts-retention-v525').textContent = monthEndLabel();
  if (!drafts.length) {
    list.innerHTML = '<div class="review-draft-empty-v525">No saved reviews yet. Use <strong>Save Review to Continue</strong> in the top bar, or keep working — the portal saves your progress automatically.</div>';
    return;
  }
  list.innerHTML = drafts.map(draft => {
    const label = draft.reviewLabel || draft.reviewType || 'Review';
    const period = draft.period || 'Current period';
    return '<div class="review-draft-row-v525">' +
      '<div><strong>' + escapeHtml(draft.employee || 'Unnamed employee') + ' — ' + escapeHtml(period) + '</strong>' +
      '<span>' + escapeHtml(label) + ' · Saved ' + escapeHtml(formatSaved(draft)) + (draft.employeeId ? ' · ID ' + escapeHtml(draft.employeeId) : '') + '</span></div>' +
      '<div class="review-draft-buttons-v525">' +
      '<button class="btn btn-primary" type="button" data-resume-draft="' + escapeHtml(draft.key) + '">Continue editing</button>' +
      '<button class="btn btn-secondary" type="button" data-delete-draft="' + escapeHtml(draft.key) + '">Remove</button>' +
      '</div></div>';
  }).join('');
}
function openDrafts(promptMode) {
  const modal = ensureModal();
  renderDraftList();
  const title = modal.querySelector('#drafts-title-v525');
  const subtitle = modal.querySelector('#drafts-subtitle-v525');
  if (title) title.textContent = promptMode ? 'Start next month or pick up where you left off' : 'Saved reviews';
  if (subtitle) subtitle.textContent = promptMode
    ? 'You have a review that has not been submitted or finished. Choose a rep to continue, or start the next month.'
    : 'Reviews saved in this browser for the current calendar month.';
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
  modal.querySelector('[data-resume-draft],#drafts-close-v525')?.focus?.();
}
function closeDrafts() {
  window.__closeDraftsV526 = (window.__closeDraftsV526 || 0) + 1;
  const modal = document.getElementById('drafts-modal-v525');
  if (!modal) return;
  modal.classList.remove('open');
  document.body.style.overflow = '';
  setTimeout(() => {
    const trigger = document.querySelector('#btn-saved-reviews:not([hidden])') || document.getElementById('btn-saved-reviews');
    try { trigger?.focus?.(); } catch (_) {}
  }, 90);
}

/* ---------- completed reviews (Dataverse) ---------- */
/* The core keeps its Dataverse constants inside its own scope, so the modal repeats the documented
   API origin and scope. Keep these two in step with performance-review-core.v524.js if they change. */
const DATAVERSE_API = String(window.DATAVERSE_URL || 'https://org23279050.crm.dynamics.com/api/data/v9.2').replace(/\/+$/, '');
const DATAVERSE_SCOPE = 'https://org23279050.crm.dynamics.com/user_impersonation';
const COMPLETED_SELECT = 'cr714_employeeperformancereviewid,cr714_reviewdate,cr714_reviewtype,cr714_employeeid';
const COMPLETED_FILE_SELECT = ',cr714_downloadedreviewcopy,cr714_downloadedreviewcopy_name';
const completedReviews = { rows: [] };

function dataverseMessage(response) {
  return response.text().then(text => {
    let message = 'Dataverse returned ' + response.status + (response.statusText ? ' ' + response.statusText : '') + '.';
    if (!text) return message;
    try { message = JSON.parse(text)?.error?.message || message; } catch (_) { message = text.slice(0, 300) || message; }
    return message;
  }).catch(() => 'Dataverse returned ' + response.status + '.');
}
async function dataverseRequest(path, init) {
  if (typeof fetch !== 'function') throw new Error('This browser cannot reach Dataverse.');
  if (typeof window.getToken !== 'function') throw new Error('Sign in to Dataverse first.');
  const token = await window.getToken(DATAVERSE_SCOPE);
  if (!token) throw new Error('Sign in to Dataverse first.');
  return fetch(DATAVERSE_API + path, { ...(init || {}), headers: { ...((init && init.headers) || {}), Authorization: 'Bearer ' + token } });
}
async function loadCompletedReviews(employee) {
  const name = clean(employee);
  if (!name) return [];
  const filter = '$filter=' + encodeURIComponent('cr714_employeename eq \'' + name.replace(/'/g, "''") + '\'');
  const query = '/cr714_employeeperformancereviews?$select=' + COMPLETED_SELECT + COMPLETED_FILE_SELECT + '&' + filter + '&$orderby=' + encodeURIComponent('cr714_reviewdate desc') + '&$top=50';
  const headers = { Prefer: 'odata.include-annotations="*"' };
  let response = await dataverseRequest(query, { headers });
  if (response.status === 400) {
    // Deployments without the completed-review file column still list their reviews.
    const plain = '/cr714_employeeperformancereviews?$select=' + COMPLETED_SELECT + '&' + filter + '&$orderby=' + encodeURIComponent('cr714_reviewdate desc') + '&$top=50';
    response = await dataverseRequest(plain, { headers });
  }
  if (!response.ok) throw new Error(await dataverseMessage(response));
  const data = await response.json();
  return (Array.isArray(data?.value) ? data.value : []).map(row => ({
    id: String(row.cr714_employeeperformancereviewid || row.cr714_employeeperformancereviewsid || '').replace(/[{}]/g, ''),
    date: row.cr714_reviewdate || '',
    type: clean(row['cr714_reviewtype@OData.Community.Display.V1.FormattedValue'] || row.cr714_reviewtype || '') || 'Performance review',
    employeeId: clean(row.cr714_employeeid),
    fileName: clean(row.cr714_downloadedreviewcopy_name),
    hasFile: !!(row.cr714_downloadedreviewcopy_name || row.cr714_downloadedreviewcopy)
  })).filter(row => row.id);
}
async function downloadCompletedReview(review) {
  if (!review?.id) throw new Error('That review has no Dataverse record.');
  const response = await dataverseRequest('/cr714_employeeperformancereviews(' + review.id + ')/cr714_downloadedreviewcopy/$value');
  if (!response.ok) throw new Error(await dataverseMessage(response));
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = review.fileName || 'CompletedReview-' + review.id + '.docx';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { id: review.id, fileName: link.download };
}
async function uploadCompletedReview(review, file) {
  if (!review?.id) throw new Error('That review has no Dataverse record.');
  if (!file) throw new Error('Choose a completed review file to upload.');
  if (!/\.(docx|pdf)$/i.test(String(file.name || ''))) throw new Error('Upload a .docx or .pdf completed review.');
  const response = await dataverseRequest('/cr714_employeeperformancereviews(' + review.id + ')/cr714_downloadedreviewcopy', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/octet-stream',
      'x-ms-file-name': String(file.name || 'CompletedReview.docx'),
      'OData-MaxVersion': '4.0',
      'OData-Version': '4.0',
      Accept: 'application/json'
    },
    body: file
  });
  if (!response.ok) throw new Error(await dataverseMessage(response));
  return { id: review.id, fileName: file.name };
}
function completedReviewRowHtml(row) {
  const parsed = row.date ? new Date(row.date) : null;
  const when = parsed && !Number.isNaN(parsed.getTime())
    ? parsed.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    : (row.date || 'Review date not recorded');
  return '<div class="review-draft-row-v525">' +
    '<div><strong>' + escapeHtml(row.type) + ' — ' + escapeHtml(when) + '</strong>' +
    '<span>' + (row.hasFile ? 'Completed file: ' + escapeHtml(row.fileName || 'attached') : 'No completed file attached yet') + '</span>' +
    '<span data-completed-status="' + escapeHtml(row.id) + '" role="status"></span></div>' +
    '<div class="review-draft-buttons-v525">' +
    (row.hasFile ? '<button class="btn btn-secondary" type="button" data-completed-open="' + escapeHtml(row.id) + '">Open file</button>' : '') +
    '<button class="btn btn-primary review-upload-button-v525" type="button" data-completed-upload-button="' + escapeHtml(row.id) + '">' + (row.hasFile ? 'Replace file' : 'Upload completed review') + '</button>' +
    '<input type="file" accept=".docx,.pdf" data-completed-upload="' + escapeHtml(row.id) + '" hidden tabindex="-1">' +
    '</div></div>';
}
const completedUploadBusy = new Set();

function ensureCompletedReviewsModal() {
  let modal = document.getElementById('completed-reviews-modal-v525');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'completed-reviews-modal-v525';
  modal.className = 'review-draft-modal-v525';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'completed-reviews-title-v525');
  modal.innerHTML = '<div class="review-draft-card-v525">' +
    '<div class="review-draft-head-v525"><div><h2 id="completed-reviews-title-v525">Completed reviews</h2><p id="completed-reviews-subtitle-v525">Reviews recorded in Dataverse.</p></div>' +
    '<button class="btn btn-secondary" id="completed-reviews-close-v525" type="button" aria-label="Close completed reviews">Close</button></div>' +
    '<div class="review-draft-body-v525">' +
    '<div class="review-draft-actions-v525"><button class="btn btn-secondary" id="completed-reviews-refresh-v525" type="button"><i class="fas fa-rotate"></i> Refresh</button></div>' +
    '<div id="completed-reviews-list-v525"><div class="review-draft-empty-v525">Loading completed reviews…</div></div>' +
    '<p class="review-draft-note-v525">Uploads attach the completed .docx or .pdf to the review record in Dataverse.</p>' +
    '</div></div>';
  document.body.appendChild(modal);
  modal.addEventListener('click', event => { if (event.target === modal) closeCompletedReviews(); });
  modal.querySelector('#completed-reviews-close-v525').addEventListener('click', closeCompletedReviews);
  modal.querySelector('#completed-reviews-refresh-v525').addEventListener('click', () => { refreshCompletedReviews(); });
  const list = modal.querySelector('#completed-reviews-list-v525');
  list.addEventListener('click', async event => {
    const choose = event.target.closest?.('[data-completed-upload-button]');
    if (choose) {
      if (choose.disabled) return;
      const input = [...list.querySelectorAll('[data-completed-upload]')].find(node => node.dataset.completedUpload === choose.dataset.completedUploadButton);
      if (input) input.click();
      return;
    }
    const open = event.target.closest?.('[data-completed-open]');
    if (!open) return;
    const row = completedReviews.rows.find(item => item.id === open.dataset.completedOpen);
    if (!row) return;
    try { await downloadCompletedReview(row); } catch (error) { toast('Could not open that completed review: ' + (error?.message || error), true); }
  });
  list.addEventListener('change', async event => {
    const input = event.target.closest?.('[data-completed-upload]');
    if (!input) return;
    const row = completedReviews.rows.find(item => item.id === input.dataset.completedUpload);
    const file = input.files && input.files[0];
    input.value = '';
    if (!row || !file) return;
    const status = list.querySelector('[data-completed-status="' + row.id + '"]');
    if (completedUploadBusy.has(row.id)) {
      if (status) status.textContent = 'An upload is already running for this review.';
      return;
    }
    if (file.size > 32 * 1024 * 1024) {
      if (status) status.textContent = 'Choose a completed review file 32 MB or smaller.';
      toast('Choose a completed review file 32 MB or smaller.', true);
      return;
    }
    if (row.hasFile && !window.confirm('Replace the completed review file already attached to this review?')) return;
    completedUploadBusy.add(row.id);
    const button = [...list.querySelectorAll('[data-completed-upload-button]')].find(node => node.dataset.completedUploadButton === row.id);
    if (button) { button.disabled = true; button.textContent = 'Uploading…'; }
    if (status) status.textContent = 'Uploading ' + file.name + '…';
    try {
      await uploadCompletedReview(row, file);
      toast('Completed review uploaded.');
      await refreshCompletedReviews();
    } catch (error) {
      if (status) status.textContent = 'Upload failed: ' + (error?.message || error);
      toast('Could not upload the completed review.', true);
    } finally {
      completedUploadBusy.delete(row.id);
      if (button?.isConnected) {
        button.disabled = false;
        button.textContent = row.hasFile ? 'Replace file' : 'Upload completed review';
      }
    }
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && modal.classList.contains('open')) closeCompletedReviews(); });
  return modal;
}
async function refreshCompletedReviews() {
  const modal = ensureCompletedReviewsModal();
  const list = modal.querySelector('#completed-reviews-list-v525');
  const subtitle = modal.querySelector('#completed-reviews-subtitle-v525');
  const employee = employeeName();
  if (subtitle) subtitle.textContent = employee ? 'Reviews recorded in Dataverse for ' + employee + '.' : 'Select an employee to see their completed reviews.';
  if (!list) return;
  if (!employee) {
    completedReviews.rows = [];
    list.innerHTML = '<div class="review-draft-empty-v525">No employee selected. Choose a rep on page 1 first.</div>';
    return;
  }
  list.innerHTML = '<div class="review-draft-empty-v525">Loading completed reviews…</div>';
  try {
    completedReviews.rows = await loadCompletedReviews(employee);
    list.innerHTML = completedReviews.rows.length
      ? completedReviews.rows.map(completedReviewRowHtml).join('')
      : '<div class="review-draft-empty-v525">No completed reviews recorded in Dataverse for ' + escapeHtml(employee) + '.</div>';
    const successNote = modal.querySelector('.review-draft-note-v525');
    if (successNote) successNote.textContent = 'Uploads attach the completed .docx or .pdf to the review record in Dataverse.';
  } catch (error) {
    completedReviews.rows = [];
    const reason = String(error?.message || error);
    const signedOut = /signed-in|sign in|account|token/i.test(reason);
    const unreachable = !signedOut && /failed to fetch|networkerror|load failed|network request failed|fetch/i.test(reason);
    list.innerHTML = '<div class="review-draft-empty-v525">' + (signedOut
      ? 'Completed reviews need a Microsoft sign-in. Sign in, then choose Refresh.'
      : unreachable
        ? 'Could not reach Dataverse. Check your connection, then choose Refresh.'
        : 'Could not load completed reviews. Choose Refresh to try again.') + '</div>';
    const note = modal.querySelector('.review-draft-note-v525');
    if (note) note.textContent = signedOut
      ? 'Microsoft sign-in is needed to load and upload completed reviews in Dataverse.'
      : unreachable
        ? 'Completed reviews need a connection to Dataverse. Your sign-in and records are unchanged.'
        : 'Uploads attach the completed .docx or .pdf to the review record in Dataverse.';
  }
}
function openCompletedReviews() {
  const modal = ensureCompletedReviewsModal();
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
  modal.querySelector('#completed-reviews-close-v525')?.focus?.();
  refreshCompletedReviews();
}
function closeCompletedReviews() {
  const modal = document.getElementById('completed-reviews-modal-v525');
  if (!modal) return;
  modal.classList.remove('open');
  document.body.style.overflow = '';
}
window.CompletedReviewsV525 = Object.freeze({
  open: openCompletedReviews,
  refresh: refreshCompletedReviews,
  load: loadCompletedReviews,
  upload: uploadCompletedReview,
  download: downloadCompletedReview
});

/* ---------- top-bar buttons ---------- */
function ensureHeaderButtons() {
  const host = document.querySelector('.flat-header-actions');
  if (!host || document.getElementById('btn-save-draft-v525')) return;
  const save = document.createElement('button');
  save.type = 'button';
  save.id = 'btn-save-draft-v525';
  save.className = 'header-action flat-header-action';
  save.innerHTML = '<i class="fas fa-floppy-disk"></i><span class="top-control-label">Save Review to Continue</span>';
  save.title = 'Save this review in the browser so you can pick it up again this month.';
  save.addEventListener('click', () => saveDraft(false));
  const list = document.createElement('button');
  list.type = 'button';
  list.id = 'btn-nav-drafts-v525';
  list.className = 'header-action flat-header-action';
  list.innerHTML = '<i class="fas fa-folder-open"></i><span class="top-control-label">Saved reviews</span>';
  list.title = 'Open reviews saved in this browser';
  list.addEventListener('click', () => openDrafts(false));
  const completed = document.createElement('button');
  completed.type = 'button';
  completed.id = 'btn-nav-completed-v525';
  completed.className = 'header-action flat-header-action';
  completed.innerHTML = '<i class="fas fa-file-circle-check"></i><span class="top-control-label">Completed reviews</span>';
  completed.title = 'Upload or open completed review files recorded in Dataverse.';
  completed.addEventListener('click', openCompletedReviews);
  const anchor = document.getElementById('btn-nav-history');
  if (anchor && anchor.parentElement === host) {
    host.insertBefore(save, anchor);
    host.insertBefore(list, anchor);
    host.insertBefore(completed, anchor);
  } else {
    host.insertBefore(save, host.firstChild);
    host.insertBefore(list, save.nextSibling);
    host.insertBefore(completed, list.nextSibling);
  }
}

/* ---------- default checkboxes ---------- */
let reportChoiceTouched = false;
document.addEventListener('change', event => {
  // Only a real click opts out of the defaults. The app re-dispatches change events while it
  // re-renders the confirmation panel, and those must not turn the defaults off for the session.
  if (event.isTrusted === false) return;
  if (/^include-(login|avaya)-report$/.test(event.target?.id || '')) reportChoiceTouched = true;
}, true);
function defaultReportChoices() {
  if (reportChoiceTouched) return;
  ['include-login-report', 'include-avaya-report'].forEach(id => {
    const box = document.getElementById(id);
    if (box) box.checked = true;
  });
}
function keepDefaultReportChoices() {
  defaultReportChoices();
  [0, 250, 800, 1800, 3500].forEach(delay => setTimeout(defaultReportChoices, delay));
}

/* ---------- page 3 preview repair ---------- */
/* Page 3 builds its document preview from the current form. When the panel becomes visible before
   that build finishes (and again after an export re-renders the preview into a hidden container) it
   can be left empty or at its compact size until the next click happens to rebuild it. Rebuild it
   once with the app's own builder whenever panel 3 is visible and the preview still looks empty. */
let page3PreviewRepair = 0;
function page3PreviewLooksEmpty(preview) {
  if (!preview) return false;
  if (!preview.children.length) return true;
  if (clean(preview.innerText).length < 40) return true;
  const box = preview.getBoundingClientRect();
  return box.height > 0 && box.height < 80;
}
function repairPage3Preview(delay = 220) {
  clearTimeout(page3PreviewRepair);
  page3PreviewRepair = setTimeout(() => {
    const panel = document.getElementById('panel-3');
    if (!panel || getComputedStyle(panel).display === 'none') return;
    const preview = document.getElementById('summary-preview');
    if (!page3PreviewLooksEmpty(preview)) return;
    try {
      window.__legacyV439BuildSummaryPreview?.();
    } catch (error) {
      console.warn('[v525 page3 preview repair]', error);
    }
  }, delay);
}

function installDefaults() {
  // Both optional report attachments start attached: the boxes are plain in the markup, so set them
  // at boot as well as on every navigation. Unchecking one is remembered for the session.
  defaultReportChoices();
  const start = window.startFreshReviewV52479;
  if (typeof start === 'function' && !start.__v525Defaults) {
    const wrapped = function () {
      // v530: Start Over clears this employee's drafts before the fresh review opens.
      window.__prFreshStartV530 = true;
      try {
        const emp = document.getElementById('employee-name')?.value || '';
        const drafts = window.ReviewDraftsV525?.list?.() || {};
        Object.entries(drafts).forEach(([key, d]) => {
          if (!emp || d.employee === emp) { try { window.ReviewDraftsV525.remove(key); } catch (_) {} }
        });
        try { sessionStorage.removeItem('performanceReview.resumePrompt.v525'); } catch (_) {}
      } catch (_) {}
      const result = start.apply(this, arguments);
      defaultReportChoices();
      window.__v525SubmissionMarked = false;
      return result;
    };
    wrapped.__v525Defaults = true;
    window.startFreshReviewV52479 = wrapped;
  }
  document.addEventListener('click', event => {
    if (event.target.closest?.('[data-v448-start-new-review]')) keepDefaultReportChoices();
  }, true);
  ['page3-rendered', 'page3-opened', 'workflow-panel-changed', 'panel-changed'].forEach(name => {
    window.addEventListener(name, () => {
      setTimeout(defaultReportChoices, 0);
      repairPage3Preview();
    }, true);
  });
  // Exporting or refreshing the page-3 document re-renders the preview; give it a moment, then
  // rebuild it if it came back empty or at its compact size.
  document.addEventListener('click', event => {
    if (event.target.closest?.('#btn-export-review-docx-top,#btn-export-review-docx,#btn-refresh-page3-preview,[data-export-format]')) repairPage3Preview(900);
  }, true);
  const goToPanel3 = window.goToPanel3;
  if (typeof goToPanel3 === 'function' && !goToPanel3.__v525Defaults) {
    const wrapped = function () {
      const result = goToPanel3.apply(this, arguments);
      keepDefaultReportChoices();
      repairPage3Preview();
      return result;
    };
    wrapped.__v525Defaults = true;
    window.goToPanel3 = wrapped;
  }
}

/* ---------- submit final ---------- */
function markSubmitted() {
  const store = readStore();
  const key = draftKey(employeeName(), reviewType());
  store.submitted[key] = { at: Date.now(), employee: employeeName(), period: reviewPeriod() };
  delete store.drafts[key];
  writeStore(store);
  renderDraftList();
  window.__v525SubmissionMarked = true;
}
function addSignedUpload() {
  const card = document.querySelector('#success-screen .success-card');
  if (!card || document.getElementById('signed-review-upload-v525')) return;
  const box = document.createElement('section');
  box.id = 'signed-review-upload-v525';
  box.style.cssText = 'margin-top:1.25rem;padding:1rem;border:1px solid var(--border,#cbd5e1);border-radius:12px;background:var(--bg-input,#fff);text-align:left';
  box.innerHTML = '<h3 style="margin:0 0 .35rem;font-size:1rem"><i class="fas fa-signature" aria-hidden="true"></i> Upload the signed review</h3>' +
    '<p style="margin:0 0 .6rem;font-size:.84rem;color:var(--text-muted,#52606d)">Attach the signed PDF or Word file. It is saved locally and uploaded to SharePoint. This does not replace the completed review attached to the Dataverse record; use Completed reviews → Upload completed review for that record.</p>' +
    '<div class="signed-review-upload-actions-v528"><button id="signed-review-choose-v525" type="button" class="btn btn-primary" aria-describedby="signed-review-status-v525">Choose signed PDF or Word</button>' +
    '<input id="signed-review-file-v525" type="file" accept=".docx,.pdf" hidden tabindex="-1" aria-label="Upload signed review file" /></div>' +
    '<p id="signed-review-status-v525" role="status" style="margin:.55rem 0 0;font-size:.82rem;color:var(--text-muted,#52606d)">Target SharePoint folder: ' +
    escapeHtml(reviewSharePointFolderV525()) + '</p>';
  card.appendChild(box);
  const input = box.querySelector('#signed-review-file-v525');
  const button = box.querySelector('#signed-review-choose-v525');
  button.addEventListener('click', () => input.click());
  input.addEventListener('change', async event => {
    const file = event.target.files?.[0];
    const status = box.querySelector('#signed-review-status-v525');
    input.value = '';
    if (!file || !status) return;
    if (!/\.(docx|pdf)$/i.test(String(file.name || ''))) {
      status.textContent = 'Choose a signed PDF or Word file.';
      return;
    }
    if (file.size > 32 * 1024 * 1024) {
      status.textContent = 'Choose a signed review file 32 MB or smaller.';
      return;
    }
    button.disabled = true;
    button.textContent = 'Uploading…';
    try {
      const result = await storeSignedFile(file);
      if (result.uploaded) {
        const linkHtml = result.fileLink ? ' <a href="' + escapeHtml(result.fileLink) + '" target="_blank" rel="noopener">Open uploaded file</a>.' : '';
        status.innerHTML = 'Saved locally as <strong>' + escapeHtml(result.signedName) + '</strong> and uploaded to SharePoint.' + linkHtml;
        toast('Signed review saved and uploaded as ' + result.signedName + '.');
      } else {
        status.innerHTML = 'Saved locally as <strong>' + escapeHtml(result.signedName) + '</strong>. SharePoint upload failed: ' + escapeHtml(result.uploadError || 'unknown error') + '. Upload it manually to ' + escapeHtml(result.sharePointPath) + '.';
        toast('Signed review saved locally; SharePoint upload failed.', true);
      }
    } catch (error) {
      status.textContent = 'Could not save the signed file: ' + (error.message || error);
      toast('Could not save the signed file.', true);
    } finally {
      button.disabled = false;
      button.textContent = 'Choose signed PDF or Word';
    }
  });
}
function installSubmitHooks() {
  const success = document.getElementById('success-screen');
  if (success) {
    const check = () => {
      const visible = success.getAttribute('aria-hidden') !== 'true' && getComputedStyle(success).display !== 'none';
      if (visible && !window.__v525SubmissionMarked) {
        markSubmitted();
        addSignedUpload();
      }
      if (!visible) window.__v525SubmissionMarked = false;
    };
    new MutationObserver(check).observe(success, { attributes: true, attributeFilter: ['style', 'aria-hidden', 'class'] });
    check();
  }
  document.addEventListener('click', event => {
    if (event.target.closest?.('#btn-submit-final')) {
      saveDraft(true);
      window.__v525SubmissionMarked = false;
    }
  }, true);
}

/* ---------- resume prompt ---------- */
function maybePromptResume() {
  let already = false;
  try { already = sessionStorage.getItem(PROMPT_KEY) === '1'; } catch (_) {}
  if (already) return;
  const drafts = Object.values(readStore().drafts).filter(draft => draftKeysAtBoot.has(draft.key) && !draft.submitted);
  if (!drafts.length) return;
  try { sessionStorage.setItem(PROMPT_KEY, '1'); } catch (_) {}
  if (drafts.length === 1 && drafts[0].key) { resumeDraft(drafts[0].key); return; }
  openDrafts(true);
}
function waitForApp() {
  const main = document.getElementById('main-app');
  const overlay = document.getElementById('login-overlay');
  let tries = 0;
  const timer = setInterval(() => {
    tries++;
    const loginVisible = overlay && overlay.isConnected && getComputedStyle(overlay).display !== 'none';
    const appVisible = main && getComputedStyle(main).display !== 'none';
    if (appVisible && !loginVisible) {
      clearInterval(timer);
      setTimeout(maybePromptResume, 1200);
      return;
    }
    if (tries > 600) clearInterval(timer);
  }, 100);
}

/* ---------- portal guards (history, date Tab stops, upload unload) ---------- */
function installPortalGuards() {
  // Browser Back stays in the portal: close an open review dialog, then keep a guard history entry.
  const GUARD = '__portalHistoryGuard';
  const markGuard = () => {
    try {
      if (history.state && typeof history.state === 'object' && history.state[GUARD] === true) return;
      const base = history.state && typeof history.state === 'object' ? history.state : {};
      history.pushState({ ...base, [GUARD]: true }, '', location.href);
    } catch (error) {}
  };
  markGuard();
  window.addEventListener('popstate', () => {
    const openDialog = [...document.querySelectorAll('.review-draft-modal-v525.open')].find(node => node.getClientRects().length > 0);
    if (openDialog) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    markGuard();
  });

  // Native date inputs take one Tab stop each. Arrow keys still move between and edit date parts.
  const isTabbable = node => {
    if (!node || node.disabled || node.tabIndex < 0) return false;
    if (node.tagName === 'INPUT' && node.type === 'hidden') return false;
    if (node.closest('[inert], [aria-hidden="true"]')) return false;
    const style = getComputedStyle(node);
    return style.display !== 'none' && style.visibility !== 'hidden' && node.getClientRects().length > 0;
  };
  document.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
    const field = event.target;
    if (!(field instanceof HTMLInputElement) || field.type !== 'date' || (field.id !== 'review-date' && field.id !== 'hire-date')) return;
    if (!isTabbable(field)) return;
    const stops = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')].filter(isTabbable);
    const index = stops.indexOf(field);
    if (index < 0) return;
    const next = stops[index + (event.shiftKey ? -1 : 1)];
    if (!next && event.shiftKey) return;
    event.preventDefault();
    if (next) next.focus();
  }, true);

  // Warn before unload while a completed-review upload is still in flight.
  window.addEventListener('beforeunload', event => {
    if (!completedUploadBusy.size) return;
    event.preventDefault();
    event.returnValue = '';
  });
}

/* ---------- boot ---------- */
let draftKeysAtBoot = new Set();
function boot() {
  draftKeysAtBoot = new Set(Object.keys(readStore().drafts));
  prune();
  installSync();
  ensureHeaderButtons();
  ensureModal();
  installDefaults();
  installSubmitHooks();
  normalizeRatingColors();
  keepDefaultReportChoices();
  captureBaseline();
  setTimeout(captureBaseline, 150);
  setTimeout(captureBaseline, 600);
  setTimeout(captureBaseline, 1500);
  // The table skeleton is rendered empty and then filled by setting input.value, which fires no
  // childList mutation. Poll while the review loads so the baseline is captured before any edit.
  let baselineTicks = 0;
  const baselineTimer = setInterval(() => {
    captureBaseline();
    if (++baselineTicks >= 60) clearInterval(baselineTimer);
  }, 250);
  let captureTimer = 0;
  new MutationObserver(() => {
    clearTimeout(captureTimer);
    captureTimer = setTimeout(captureBaseline, 50);
  }).observe(document.body, { childList: true, subtree: true });
  // PAGE2_TEXT stops input propagation at the document, so watch on window to learn about edits
  // before that guard runs and freeze the row's baseline.
  for (const name of ['input', 'change']) {
    window.addEventListener(name, event => {
      if (applyingBaseline) return;
      if (!event.target?.closest?.('tr[data-column-key]')) return;
      kpiEdited = true;
      freezeRowBaseline(event.target);
    }, true);
  }
  const success = document.getElementById('success-screen');
  if (success && getComputedStyle(success).display !== 'none') addSignedUpload();
  // Only real user edits autosave. Programmatic population (sign-in data, draft restore, staging
  // setup) must not overwrite a saved review before the reviewer chooses to resume it.
  document.addEventListener('input', event => {
    if (applyingBaseline || !event.isTrusted) return;
    if (event.target.closest?.('#main-app') && event.target.type !== 'file') scheduleAutosave();
  }, true);
  document.addEventListener('change', event => {
    if (applyingBaseline || !event.isTrusted) return;
    if (event.target.closest?.('#main-app') && event.target.type !== 'file') scheduleAutosave();
  }, true);
  window.addEventListener('saved-review-restored', () => {
    // SavedReviewController restores the parsed snapshot itself; wire the cached previous-review
    // document as well so its comparison viewer opens with the downloaded form.
    restorePriorReviewFromCache().catch(error => console.warn('[v525 saved review prior review]', error));
  });
  // The app downloads and parses the previous review on its own after a resumed selection; take the
  // cached document as soon as that lookup finishes instead of polling for it.
  ['previous-review-file-processed', 'previous-review-parsed'].forEach(name => {
    window.addEventListener(name, () => {
      refreshPriorReviewAfterLookup().catch(error => console.warn('[v525 prior review refresh]', error));
    });
  });
  window.addEventListener('review-selection-changed', () => {
    priorReviewResumePending = false;
    dismissPriorReviewOffer();
  });
  for (const name of ['kpi-table-ready', 'kpi-aggregation-mode-changed', 'previous-review-parsed', 'dataverse-daily-data-loaded']) {
    window.addEventListener(name, () => {
      setTimeout(() => { captureBaseline(); normalizeRatingColors(); }, 0);
    }, true);
  }
  window.addEventListener('beforeunload', () => {
    if (window.__prFreshStartV530) {
      try {
        const store = readStore();
        const key = draftKey(employeeName(), reviewType());
        if (key && store.drafts[key]) { delete store.drafts[key]; writeStore(store); }
      } catch (_) {}
      return;
    }
    if (employeeName() && !document.getElementById('main-app')?.classList.contains('docx-finalized')) saveDraft(true);
  });
  waitForApp();
}
window.ReviewDraftsV525 = Object.freeze({
  version: 'v525',
  save: () => saveDraft(false),
  list: () => readStore().drafts,
  open: openDrafts,
  resume: resumeDraft,
  remove: removeDraft,
  capture: captureState,
  canonicalName: canonicalReviewFileNameV525,
  folder: reviewSharePointFolderV525,
  normalizeRatings: normalizeRatingColors,
  debug: () => {
    let captureError = '';
    try { captureBaseline(); } catch (error) { captureError = String(error?.message || error); }
    const row = document.querySelector(KPI_ROW_SELECTOR);
    const firstRow = row ? { label: clean(row.querySelector('.sbs-kpi-label-input')?.value || row.cells?.[0]?.textContent), manual: row.dataset.manualKpi, cells: row.cells?.length, cell0: clean(row.cells?.[0]?.textContent).slice(0, 40), firstTag: row.cells?.[0]?.firstElementChild?.tagName } : null;
    return { edited: kpiEdited, applying: applyingBaseline, dirty: kpiDirty(), baseline: [...baseline.entries()].slice(0, 6), baselineSize: baseline.size, captureError, rows: document.querySelectorAll(KPI_ROW_SELECTOR).length, firstRow };
  }
});
installPortalGuards();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
})();
