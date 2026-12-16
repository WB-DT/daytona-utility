"""Structural checks for the ACT Manager Console package.

The console entry is `Managers Console.html` (the repository root index.html is the performance review
portal, and ACTPrerelease.html is the ACT test lane), so these checks must read the console file,
not the portal.
"""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
entry = 'Managers Console.html'

required = [
    entry,
    'ACT.html',
    'ACTPrerelease.html',
    'assets/js/app.js',
    'assets/js/config.js',
    'assets/js/auth-service.js',
    'assets/js/dataverse-service.js',
    'assets/js/account-service.js',
    'assets/js/notification-service.js',
    'assets/js/issue-service.js',
    'assets/js/roster-service.js',
    'assets/js/store.js',
    'assets/js/ui.js',
    'assets/css/tokens.css',
    'assets/css/shell.css',
    'assets/css/accounts.css',
    'assets/css/activity.css',
    'assets/css/notifications.css',
    'modules/reporting.js',
    'modules/administration.js',
    'modules/exports.js',
    'act-integration/act-manager-notifications.html',
    'act-integration/act-notification-bridge.js',
]
for path in required:
    assert (root / path).is_file(), path

assert not any(path.name == 'Index.html' for path in root.iterdir()), 'Index.html must not return: it collides with the portal index.html'

html = (root / entry).read_text(encoding='utf-8')
assert html.count('id="startup"') == 1
assert html.count('id="toastRegion"') == 1
assert 'type="module" src="assets/js/app.js' in html
assert html.count('id="repFilter"') == 1
assert html.count('id="actionFilter"') == 1
assert html.count('assets/js/app.js') == 1

cfg = (root / 'assets/js/config.js').read_text(encoding='utf-8')
assert 'notifications:true' in cfg
assert "notifications:'cr714_actnotifications'" in cfg
assert 'daytona-utility/ACT.html' in cfg, 'the console keeps linking to the live ACT page until the prerelease ships'
assert 'ACTPrerelease' not in cfg
assert 'wbmasonco' not in cfg.lower()

notify = (root / 'assets/js/notification-service.js').read_text(encoding='utf-8')
for token in ['cr714_threadid', 'cr714_threadstatus', 'cr714_transcript', 'markRead', 'dismiss']:
    assert token in notify, token

issue = (root / 'assets/js/issue-service.js').read_text(encoding='utf-8')
for token in ['threadWindowHours', 'cr714_lastresponseon', 'Manager Intervention', 'cr714_actactivityid']:
    assert token in issue, token

roster = (root / 'assets/js/roster-service.js').read_text(encoding='utf-8')
assert 'cr714_primaryemail' in roster
assert 'findEmployee' in roster

app = (root / 'assets/js/app.js').read_text(encoding='utf-8')
assert 'rep?.email' in app
assert 'NotificationService.markRead' in app
assert 'showNotificationToast' in app
assert 'handleNotifications' in app

ui = (root / 'assets/js/ui.js').read_text(encoding='utf-8')
assert 'toast-action' in ui

# --- ACT prerelease lane -------------------------------------------------------
bridge = (root / 'act-integration/act-manager-notifications.html').read_text(encoding='utf-8')
assert 'id="act-manager-console-notifications-v1"' in bridge
for token in ['cr714_actnotifications', 'cr714_recipientemail', 'cr714_managerresponse', 'sendHelpNote']:
    assert token in bridge, token

prerelease = (root / 'ACTPrerelease.html').read_text(encoding='utf-8')
assert bridge.strip() in prerelease, 'ACTPrerelease.html must inline act-integration/act-manager-notifications.html verbatim'
assert prerelease.count('id="act-manager-console-notifications-v1"') == 1
assert 'window.ACTNotifications' in prerelease
assert 'cr714_managernotes' in prerelease

live = (root / 'ACT.html').read_text(encoding='utf-8')
assert 'act-manager-console-notifications' not in live, 'ACT.html stays untouched until the prerelease is signed off'
assert 'cr714_actnotifications' not in live

# --- Staged-load follow-up features ------------------------------------------------
app = (root / 'assets/js/app.js').read_text(encoding='utf-8')
for token in ['_activityCache', 'CACHE_TTL', '_cacheEpoch', '_cacheSet', '_invalidateActivityCache', '_prefetchAccount', 'mouseover', 'prevManagerNote', 'visibilitychange', 'detailToken', '_fullText', 'activityCount', 'skeleton']:
    assert token in app, f'missing staged-load feature: {token}'
for token in ['detailBusy', 'notifyRep', 'showHelpModal', 'helpModal', 'PRESET_KEY', '_loadPresets', '_timings']:
    assert token not in app, f'dead Manager code returned: {token}'

ui = (root / 'assets/js/ui.js').read_text(encoding='utf-8')
for token in ['activity-badge', 'skeleton', 'skeleton-pulse']:
    assert token in ui or token in (root / 'assets/css/accounts.css').read_text(encoding='utf-8'), f'missing UI feature: {token}'

html = (root / entry).read_text(encoding='utf-8')
assert 'serviceWorker' in html, 'service worker unregistration must be in console HTML'

# --- Node-based staged-logic test ------------------------------------------------
assert (root / 'tests/staged-logic.mjs').is_file(), 'staged-logic.mjs node test must exist'

print('Static checks passed')
