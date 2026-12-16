// Browser smoke suite for the ACT Manager Console.
//
//   npm run test:console
//
// Microsoft sign-in and Dataverse are stubbed at the network edge so the suite can exercise the real
// staged startup, account queue, activity stream, save path, and notification toast without a tenant.

import { chromium } from 'playwright';
import { startServer } from './server.mjs';

const results = [];
const requests = [];
let failures = 0;

const json = (route, status, body) => route.fulfill({
  status,
  contentType: 'application/json; charset=utf-8',
  body: body === undefined ? '' : JSON.stringify(body)
});

const ROSTER = [
  {
    cr714_employeeinformation1id: '11111111-1111-1111-1111-111111111111',
    cr714_employeename: 'Alex Rivera',
    cr714_primaryemail: 'alex@company.com',
    'cr714_managerassigned@OData.Community.Display.V1.FormattedValue': 'Test Manager',
    'cr714_supervisors@OData.Community.Display.V1.FormattedValue': 'Test Manager',
    statecode: 0
  },
  {
    cr714_employeeinformation1id: '22222222-2222-2222-2222-222222222222',
    cr714_employeename: 'Blair Chen',
    cr714_primaryemail: 'blair@company.com',
    'cr714_managerassigned@OData.Community.Display.V1.FormattedValue': 'Test Manager',
    statecode: 0
  },
  {
    cr714_employeeinformation1id: '33333333-3333-3333-3333-333333333333',
    cr714_employeename: 'Casey Doyle',
    cr714_primaryemail: 'casey@company.com',
    'cr714_managerassigned@OData.Community.Display.V1.FormattedValue': 'Other Manager',
    statecode: 0
  }
];

const activity = (overrides) => ({
  '@odata.etag': 'W/"etag-1"',
  cr714_activitytype: 'Call',
  cr714_effectiveaction: 'Follow up',
  cr714_actionmessage: '',
  cr714_notetext: '',
  cr714_managernotes: '',
  cr714_sourcetype: 'Call',
  ...overrides
});

const MASONVILLE_AM = [
  { cr714_accountnum: '1001', cr714_accountname: 'Northwind Supply', cr714_rep: 'Alex Rivera', cr714_action: 'Follow up', statecode: 0 },
  { cr714_accountnum: '1002', cr714_accountname: 'Harbor Logistics', cr714_rep: 'Alex Rivera', cr714_action: 'Help requested', statecode: 0 },
  { cr714_accountnum: '1003', cr714_accountname: 'Cedar Cafe', cr714_rep: 'Blair Chen', cr714_action: 'Follow up', statecode: 0 },
  { cr714_accountnum: '9999', cr714_accountname: 'Outside Scope Co', cr714_rep: 'Other Rep', cr714_action: 'Follow up', statecode: 0 }
];

const ACTIVITIES = [
  activity({
    cr714_dt_act_fctblid: 'aaaaaaaa-0000-0000-0000-000000000001',
    cr714_accountnumber: '1001',
    cr714_companyname: 'Northwind Supply',
    cr714_activitydate: '2026-11-30T10:00:00Z',
    cr714_notetext: 'Spoke with the buyer about reorder timing.',
    cr714_repfromnote: 'Alex Rivera',
    cr714_accountrep: 'Alex Rivera'
  }),
  activity({
    '@odata.etag': 'W/"etag-1002"',
    cr714_dt_act_fctblid: 'aaaaaaaa-0000-0000-0000-000000000002',
    cr714_accountnumber: '1002',
    cr714_companyname: 'Harbor Logistics',
    cr714_activitydate: '2026-11-29T09:00:00Z',
    cr714_activitytype: 'Help Request',
    cr714_notetext: '[Help Request] Need pricing guidance.',
    cr714_repfromnote: 'Alex Rivera',
    cr714_accountrep: 'Alex Rivera'
  }),
  activity({
    cr714_dt_act_fctblid: 'aaaaaaaa-0000-0000-0000-000000000003',
    cr714_accountnumber: '1003',
    cr714_companyname: 'Cedar Cafe',
    cr714_activitydate: '2026-11-20T09:00:00Z',
    cr714_notetext: 'Left voicemail with the owner.',
    cr714_repfromnote: 'Blair Chen',
    cr714_accountrep: 'Blair Chen'
  }),
  activity({
    cr714_dt_act_fctblid: 'aaaaaaaa-0000-0000-0000-000000000004',
    cr714_accountnumber: '9999',
    cr714_companyname: 'Outside Scope Co',
    cr714_activitydate: '2026-11-28T09:00:00Z',
    cr714_repfromnote: 'Other Rep',
    cr714_accountrep: 'Other Rep'
  })
];

const NOTIFICATION = {
  cr714_actnotificationid: 'bbbbbbbb-0000-0000-0000-000000000001',
  cr714_title: 'Help requested for 1002',
  cr714_message: 'Alex asked for guidance on pricing.',
  cr714_accountnumber: '1002',
  cr714_recipientemail: 'manager@company.com',
  cr714_status: 100000000,
  createdon: '2026-11-30T12:00:00Z'
};

function check(name, condition, detail = '') {
  if (!condition) throw new Error(detail || 'assertion failed');
  results.push(`${name}${detail ? ` — ${detail}` : ''}`);
  console.log(`  pass  ${results[results.length - 1]}`);
}

const server = await startServer();
const browser = await chromium.launch();

async function scenario(name, fn) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(server.url)) return route.continue();
    if (url.includes('msal-browser')) {
      return route.fulfill({
        contentType: 'text/javascript',
        body: `window.msal={PublicClientApplication:function(){this.handleRedirectPromise=function(){return Promise.resolve(null)};this.getActiveAccount=function(){return null};this.getAllAccounts=function(){return []};this.setActiveAccount=function(){};this.acquireTokenSilent=function(){return Promise.resolve({accessToken:'test-token'})};this.acquireTokenPopup=function(){return Promise.resolve({accessToken:'test-token'})};this.loginPopup=function(){return Promise.resolve({account:{name:'Test Manager',username:'manager@company.com',homeAccountId:'home-1'}})};}};`
      });
    }
    if (url.includes('org23279050.crm.dynamics.com')) {
      const request = route.request();
      const method = request.method();
      requests.push({ url, method, headers: request.headers(), body: request.postData() });
      if (method === 'GET') {
        if (url.includes('cr714_employeeinformation1s')) return json(route, 200, { value: ROSTER });
        if (url.includes('cr714_actnotifications')) return json(route, 200, { value: [NOTIFICATION] });
        if (url.includes('cr714_accountmanagementdatasets')) {
          const match = decodeURIComponent(url).match(/cr714_accountnum eq '([^']+)'/);
          return json(route, 200, { value: match ? MASONVILLE_AM.filter(a => a.cr714_accountnum === match[1]) : MASONVILLE_AM });
        }
        if (url.includes('cr714_cadencedatasets')) return json(route, 200, { value: [] });
        if (url.includes('cr714_dt_act_fctbls')) {
          const match = decodeURIComponent(url).match(/cr714_accountnumber eq '([^']+)'/);
          const filtered = match ? ACTIVITIES.filter(a => a.cr714_accountnumber === match[1]) : ACTIVITIES;
          return json(route, 200, { value: filtered });
        }
        return json(route, 200, { value: [] });
      }
      if (method === 'POST') {
        return json(route, 201, { ...JSON.parse(request.postData() || '{}'), cr714_actnotificationid: 'cccccccc-0000-0000-0000-000000000001' });
      }
      if (method === 'PATCH') {
        return json(route, 204, { ...JSON.parse(request.postData() || '{}'), cr714_actnotificationid: 'dddddddd-0000-0000-0000-000000000001' });
      }
      return route.abort();
    }
    return route.abort();
  });

  try {
    await fn(page, pageErrors);
  } catch (error) {
    failures += 1;
    console.error(`  FAIL  ${name}: ${String(error?.message || error).split('\\n').slice(0, 4).join(' / ')}`);
    console.log(`::error title=Console smoke failed::${name}: ${error?.message || error}`);
  } finally {
    await context.close().catch(() => {});
  }
}

console.log('\nACT Manager Console smoke suite');

await scenario('staged startup loads metadata accounts only; details empty until select', async (page, pageErrors) => {
  await page.goto(`${server.url}/Managers%20Console.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('startup')?.hidden === true, null, { timeout: 20000 });
  check('startup overlay clears', true);

  await page.waitForFunction(() => document.querySelectorAll('.account-item').length === 3, null, { timeout: 10000 });
  const count = await page.textContent('#accountCount');
  check('queue is scoped to the manager roster', count === '3', `${count} accounts`);

  await page.waitForSelector('.toast', { timeout: 10000 });
  const toast = await page.textContent('.toast');
  check('unread Dataverse notification raises a toast', /Help requested for 1002/.test(toast), toast.slice(0, 60));

  const badge = await page.textContent('#notificationBadge');
  check('notification badge shows unread count', badge === '1', badge);

  const names = await page.$$eval('.account-item strong', nodes => nodes.map(n => n.textContent));
  check('account queue carries ACT names', names.includes('Harbor Logistics'), names.join(', '));

  check('details panel stays empty until an account is selected', (await page.isVisible('#emptyState')) && !await page.isVisible('#activityList:not([hidden])'));
  check('startup description mentions staged activity load', (await page.textContent('#startupDetail'))?.includes('Tap an account') ?? false);
  check('no page errors during startup', pageErrors.length === 0, pageErrors[0] || '');
});

await scenario('targeted activity loads on account select and save works', async (page, pageErrors) => {
  await page.goto(`${server.url}/Managers%20Console.html#account=1002`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('.account-item').length === 3, null, { timeout: 20000 });
  const name = await page.textContent('#accountName');
  check('deep link opens the requested account', name === 'Harbor Logistics', name);
  const meta = await page.textContent('#accountMeta');
  check('account summary shows rep and action', /Alex Rivera/.test(meta), meta.slice(0, 80));

  await page.click('[data-account="1002"]');
  await page.waitForFunction(() => document.querySelectorAll('.account-item').length === 3, null, { timeout: 10000 });
  check('activity loaded after clicking account', (await page.textContent('#activityCount')) === '1');

  await page.fill('#searchInput', '1003');
  await page.waitForFunction(() => document.querySelectorAll('.account-item').length === 1, null, { timeout: 5000 });
  check('search narrows the queue', (await page.textContent('.account-item strong')) === 'Cedar Cafe');
  await page.fill('#searchInput', '');
  await page.waitForFunction(() => document.querySelectorAll('.account-item').length === 3, null, { timeout: 5000 });

  await page.fill('#managerMessage', 'Offer the volume tier and confirm by Friday.');
  await page.selectOption('#responseType', 'note');
  const before = requests.length;
  await page.click('#saveBtn');
  await page.waitForSelector('.toast.success', { timeout: 10000 });
  const patch = requests.slice(before).find(r => r.method === 'PATCH' && r.url.includes('cr714_dt_act_fctbls'));
  check('manager note PATCHes the ACT row', !!patch, patch ? patch.url : 'no PATCH issued');
  check('save sends the row etag', patch?.headers['if-match'] === 'W/"etag-1002"', patch?.headers['if-match'] || '');
  check('save writes cr714_managernotes', /cr714_managernotes/.test(patch?.body || ''), patch?.body || '');
  check('saved text is retained in the timeline', /Offer the volume tier/.test(await page.textContent('#activityList')));
  check('message box clears after a successful save', (await page.inputValue('#managerMessage')) === '');
  check('no page errors during manager save', pageErrors.length === 0, pageErrors[0] || '');
});

await scenario('notification drawer opens the account', async (page, pageErrors) => {
  await page.goto(`${server.url}/Managers%20Console.html#account=1001`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('.account-item').length === 3, null, { timeout: 20000 });
  await page.click('#notificationsBtn');
  await page.waitForSelector('[data-notification-open]', { timeout: 5000 });
  const drawerText = await page.textContent('#notificationList');
  check('drawer lists the notification', /Alex asked for guidance/.test(drawerText));
  await page.click('[data-notification-open]');
  await page.waitForFunction(() => document.getElementById('accountName')?.textContent === 'Harbor Logistics', null, { timeout: 5000 });
  check('notification opens the related account', true);
  const markRead = requests.find(r => r.method === 'PATCH' && r.url.includes('cr714_actnotifications'));
  check('opening a notification marks it read', !!markRead, markRead?.body || '');
  check('no page errors in notification drawer scenario', pageErrors.length === 0, pageErrors[0] || '');
});

await browser.close();
await server.close();

console.log(`\n${results.length} checks passed, ${failures} failed`);
if (failures) process.exitCode = 1;
