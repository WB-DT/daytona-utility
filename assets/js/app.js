import { CONFIG } from './config.js';
import { AuthService } from './auth-service.js';
import { Store } from './store.js';
import { AccountService } from './account-service.js';
import { RosterService } from './roster-service.js';
import { NotificationService } from './notification-service.js';
import { IssueService } from './issue-service.js';
import { UI } from './ui.js';

let reloadPromise = null;
const selected = () => Store.get().accounts.find(x => x.id === Store.get().selectedId);
const norm = v => String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const seenNotifications = new Set();

function applyFilters() {
  const s = Store.get();
  const q = s.filters.search.toLowerCase();
  const now = Date.now();
  const stale = CONFIG.staleDays * 864e5;
  const rows = s.accounts.filter(x =>
    (!q || `${x.accountNumber} ${x.accountName} ${x.rep} ${x.action}`.toLowerCase().includes(q)) &&
    (!s.filters.rep || x.rep === s.filters.rep) &&
    (!s.filters.action || x.action === s.filters.action) &&
    (!s.filters.status ||
      (s.filters.status === 'help' && x.hasHelp) ||
      (s.filters.status === 'stale' && (!x.lastDate || now - x.lastDate.getTime() > stale)))
  );
  Store.set({ visibleAccounts: rows });
  UI.accounts(rows, s.selectedId);
}

function populateFilters() {
  const s = Store.get();
  const reps = [...new Set(s.accounts.map(x => x.rep).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const actions = [...new Set(s.accounts.map(x => x.action).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (!reps.includes(s.filters.rep)) s.filters.rep = '';
  if (!actions.includes(s.filters.action)) s.filters.action = '';
  const setOptions = (el, values, allLabel, current) => {
    el.innerHTML = '';
    const all = document.createElement('option');
    all.value = '';
    all.textContent = allLabel;
    el.append(all);
    for (const v of values) {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = v;
      if (v === current) o.selected = true;
      el.append(o);
    }
  };
  setOptions(UI.els.repFilter, reps, 'All reps', s.filters.rep);
  setOptions(UI.els.actionFilter, actions, 'All actions', s.filters.action);
}

function select(id) {
  Store.set({ selectedId: id });
  applyFilters();
  UI.account(selected());
  history.replaceState(null, '', `#account=${encodeURIComponent(id)}`);
}

function notificationById(id) {
  return Store.get().notifications.find(x => x.cr714_actnotificationid === id);
}

async function openNotification(n) {
  if (!n) return;
  if (n.cr714_accountnumber) select(n.cr714_accountnumber);
  UI.els.notificationDrawer.hidden = true;
  try {
    await NotificationService.markRead(n.cr714_actnotificationid);
  } catch (error) {
    UI.toast('Could not mark read', error.message, 'error');
  }
}

function showNotificationToast(n) {
  const prefix = n.cr714_accountnumber ? `Account ${n.cr714_accountnumber} — ` : '';
  UI.toast(n.cr714_title || 'ACT update', `${prefix}${n.cr714_message || ''}`, 'info', {
    label: n.cr714_accountnumber ? 'Open account' : 'Open',
    onClick: () => openNotification(n)
  });
}

function handleNotifications(items) {
  const firstPoll = seenNotifications.size === 0;
  Store.set({ notifications: items });
  UI.notifications(items);
  const fresh = items.filter(n => !seenNotifications.has(n.cr714_actnotificationid));
  items.forEach(n => seenNotifications.add(n.cr714_actnotificationid));
  // A signed-in manager sees one toast for the newest pending item, then one per new arrival.
  fresh.slice(0, firstPoll ? 1 : 3).forEach(showNotificationToast);
}

async function loadData() {
  if (reloadPromise) return reloadPromise;
  reloadPromise = (async () => {
    UI.status('Syncing…');
    const activities = await AccountService.loadActivities();
    const scope = Store.get().scope;
    const scopedActivities = scope?.reps?.size ? activities.filter(a => scope.reps.has(norm(a.rep))) : [];
    const accounts = AccountService.buildAccounts(scopedActivities);
    Store.set({ activities: scopedActivities, accounts });
    populateFilters();
    applyFilters();
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
    const target = hash.get('account');
    select(accounts.some(x => x.id === target) ? target : accounts[0]?.id);
    UI.status(`Synced ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
  })().finally(() => {
    reloadPromise = null;
  });
  return reloadPromise;
}

async function start() {
  UI.init();
  bind();
  try {
    UI.startup('Connecting securely', 'Signing in to Microsoft and preparing Dataverse…');
    const account = await AuthService.getAccount();
    Store.set({ user: account });
    UI.user(account);

    UI.startup('Finding your team', 'Applying the Employee Information hierarchy automatically…');
    const employees = await RosterService.load();
    const scope = RosterService.resolveScope(employees, account);
    if (scope.unmatched) throw new Error('Your signed-in identity could not be matched to an active Employee Information row.');
    Store.set({ employees, scope });
    UI.scope(scope);

    UI.startup('Loading ACT accounts', `Loading only the ${scope.role} hierarchy assigned to ${scope.displayName}…`);
    await loadData();
    UI.ready();

    NotificationService.start(account.username, handleNotifications);
  } catch (error) {
    console.error(error);
    UI.startup('Unable to load Manager Console', error.message || 'An unexpected error occurred.');
    UI.toast('Startup failed', error.message, 'error');
  }
}

function bind() {
  const e = UI.els;

  e.searchInput.addEventListener('input', () => {
    Store.get().filters.search = e.searchInput.value;
    applyFilters();
  });
  e.statusFilter.addEventListener('change', () => {
    Store.get().filters.status = e.statusFilter.value;
    applyFilters();
  });
  e.repFilter.addEventListener('change', () => {
    Store.get().filters.rep = e.repFilter.value;
    applyFilters();
  });
  e.actionFilter.addEventListener('change', () => {
    Store.get().filters.action = e.actionFilter.value;
    applyFilters();
  });
  e.accountList.addEventListener('click', ev => {
    const button = ev.target.closest('[data-account]');
    if (button) select(button.dataset.account);
  });
  e.refreshBtn.addEventListener('click', async () => {
    try {
      await loadData();
      UI.toast('ACT refreshed', 'The console now reflects the latest scoped activity.', 'success');
    } catch (error) {
      UI.toast('Refresh failed', error.message, 'error');
    }
  });
  e.userBtn.addEventListener('click', () => AuthService.reconnect());
  e.managerForm.addEventListener('submit', save);
  e.openActBtn.addEventListener('click', async () => {
    const x = selected();
    if (!x) return;
    const url = `${CONFIG.app.actUrl}#account=${encodeURIComponent(x.accountNumber)}`;
    try {
      await navigator.clipboard.writeText(url);
      UI.toast('ACT link copied', url, 'success');
    } catch {
      UI.toast('ACT link', url, 'info');
    }
  });
  e.notificationsBtn.addEventListener('click', () => {
    e.notificationDrawer.hidden = !e.notificationDrawer.hidden;
  });
  e.closeDrawerBtn.addEventListener('click', () => {
    e.notificationDrawer.hidden = true;
  });
  e.notificationList.addEventListener('click', async ev => {
    const open = ev.target.closest('[data-notification-open]');
    const dismiss = ev.target.closest('[data-notification-dismiss]');
    if (open) await openNotification(notificationById(open.dataset.notificationOpen));
    if (dismiss) await NotificationService.dismiss(dismiss.dataset.notificationDismiss);
  });
}

async function save(ev) {
  ev.preventDefault();
  const x = selected();
  const message = UI.els.managerMessage.value.trim();
  const type = UI.els.responseType.value;
  if (!x || !message) {
    UI.els.formStatus.textContent = 'Enter a manager message before saving.';
    return;
  }
  const target = x.activities.find(a => a.id);
  if (!target) {
    UI.els.formStatus.textContent = 'This account has no ACT activity row to update.';
    return;
  }
  UI.busy(true);
  UI.els.formStatus.textContent = type === 'resolved'
    ? 'Closing issue and recording Manager Intervention…'
    : 'Updating the issue thread…';
  try {
    if (type === 'note') {
      const value = await AccountService.saveManagerNote(target, message, { type });
      target.managerNote = value;
    } else {
      const rep = RosterService.findEmployee(Store.get().scope, x.rep);
      await IssueService.upsertResponse({
        account: x,
        activity: target,
        user: Store.get().user,
        message,
        close: type === 'resolved',
        recipientEmail: rep?.email,
        recipientName: rep?.employee
      });
    }
    UI.activities(x.activities);
    if (type !== 'resolved') UI.els.managerMessage.value = '';
    UI.els.formStatus.textContent = type === 'resolved'
      ? 'Issue closed and Manager Intervention recorded.'
      : 'Issue updated successfully.';
    UI.toast(
      type === 'resolved' ? 'Issue closed' : 'Issue updated',
      type === 'resolved'
        ? 'The resolution was moved to the ACT fact row as a Manager Intervention.'
        : 'The same issue row was updated within the 24-hour window.',
      'success'
    );
  } catch (error) {
    UI.els.formStatus.textContent = error.message;
    UI.toast('Save failed', error.message, 'error');
  } finally {
    UI.busy(false);
  }
}

start();
