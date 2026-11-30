from pathlib import Path
root=Path(__file__).resolve().parents[1]
required=['index.html','assets/js/app.js','assets/js/config.js','assets/js/auth-service.js','assets/js/dataverse-service.js','assets/js/account-service.js','assets/js/notification-service.js','assets/js/issue-service.js','assets/js/roster-service.js','act-integration/act-notification-bridge.js']
for f in required: assert (root/f).is_file(),f
html=(root/'index.html').read_text(); assert html.count('id="startup"')==1; assert html.count('id="toastRegion"')==1; assert 'type="module" src="assets/js/app.js"' in html; assert 'id="repFilter"' not in html
cfg=(root/'assets/js/config.js').read_text(); assert "notifications:true" in cfg; assert "notifications:'cr714_actnotifications'" in cfg
notify=(root/'assets/js/notification-service.js').read_text();
for t in ['cr714_threadid','cr714_threadstatus','cr714_transcript','markRead','dismiss']: assert t in notify,t
issue=(root/'assets/js/issue-service.js').read_text();
for t in ['threadWindowHours','cr714_lastresponseon','Manager Intervention','cr714_actactivityid']: assert t in issue,t
roster=(root/'assets/js/roster-service.js').read_text(); assert 'cr714_primaryemail' in roster; assert 'findEmployee' in roster
app=(root/'assets/js/app.js').read_text(); assert 'rep?.email' in app; assert 'NotificationService.markRead' in app
print('Static checks passed')
