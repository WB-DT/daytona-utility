"""Build the redacted local CRM workspace from the live account workspace.

The redacted copy keeps the full existing application behavior (MSAL sign-in,
calls, notes, filters, templates, modals and Dataverse calls). It layers the
Daytona CRM visual redesign and call-flow helpers on top and replaces visible
ACT / TOP SECRET branding with a neutral professional CRM brand.
"""

from __future__ import annotations

import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "release" / "daytona-utility-main" / "ACTPrerelease.html"
TARGET = ROOT / "release" / "redacted" / "REDACTED.html"
PAYLOAD = ROOT / "release" / "daytona-utility-main" / "ACT101_Email_Assets.payload.txt"
PAYLOAD_TARGET = ROOT / "release" / "redacted" / "ACT101_Email_Assets.payload.txt"
CSS_FILE = ROOT / "tools" / "redacted_crm.css"
JS_FILE = ROOT / "tools" / "redacted_crm.js"


def replace_once(html: str, old: str, new: str, label: str) -> str:
    count = html.count(old)
    if count != 1:
        raise SystemExit(f"Expected exactly one match for {label}, found {count}")
    return html.replace(old, new, 1)


def regex_replace_once(html: str, pattern: str, new: str, label: str, flags: int = 0) -> str:
    updated, count = re.subn(pattern, lambda _match: new, html, count=1, flags=flags)
    if count != 1:
        raise SystemExit(f"Expected exactly one regex match for {label}, found {count}")
    return updated


def main() -> None:
    if not SOURCE.is_file():
        raise SystemExit(f"Source app not found: {SOURCE}")
    if not CSS_FILE.is_file() or not JS_FILE.is_file():
        raise SystemExit("Redesign CSS or JS file is missing.")

    html = SOURCE.read_text(encoding="utf-8")

    html = replace_once(html, '<html lang="en">', '<html lang="en" data-crm="daytona">', "html tag")
    html = regex_replace_once(html, r"<title>.*?</title>", "<title>Daytona CRM · Account workspace</title>", "title")
    html = replace_once(
        html,
        '<meta charset="utf-8"/>',
        '<meta charset="utf-8"/>\n<meta name="description" content="Daytona CRM account workspace."/>',
        "charset meta",
    )

    login_pattern = (
        r'<i class="fas fa-lock text-4xl mb-4 text-status-info"></i>\s*'
        r'<h2 class="text-2xl font-bold mb-2">Daytona Utility</h2>'
    )
    login_markup = (
        '<div class="crm-login-mark" aria-hidden="true">D</div>\n'
        '<p class="crm-login-kicker">Daytona CRM</p>\n'
        '<h2 class="crm-login-title">Welcome to your account desk</h2>\n'
        '<p class="crm-login-sub">Sign in with your Microsoft work account to open your accounts, calls and activity.</p>'
    )
    html = regex_replace_once(html, login_pattern, login_markup, "login heading")

    brand_pattern = (
        r'<div class="flex items-center gap-2 mr-2 cursor-pointer" onclick="window\.openSecretModal\(\)"[^>]*>\s*'
        r'<div class="bg-blue-600[^"]*"[^>]*>.*?</div>\s*'
        r'<h1[^>]*>ACT</h1>\s*</div>'
    )
    brand_markup = (
        '<div class="crm-brand" aria-label="Daytona CRM">\n'
        '<span class="crm-brand-mark" aria-hidden="true">D</span>\n'
        '<span class="crm-brand-copy"><strong>Daytona</strong><small>CRM workspace</small></span>\n'
        '<button type="button" class="crm-tools-toggle" id="crm-tools-btn" aria-expanded="false" aria-controls="topbar-utility-controls">Tools</button>\n'
        '</div>'
    )
    html = regex_replace_once(html, brand_pattern, brand_markup, "header brand", flags=re.DOTALL)

    html = regex_replace_once(
        html,
        r'<button aria-label="Open ACT Modal" class="sword-secret-btn".*?</button>\s*',
        "",
        "secret sword button",
        flags=re.DOTALL,
    )

    html = regex_replace_once(
        html,
        r'<div class="modal-overlay hidden" id="secret-modal".*?<p class="font-mono text-xs text-green-500 mt-2">A\.C\.T System Connected\.</p>\s*</div>\s*</div>\s*',
        "",
        "secret modal",
        flags=re.DOTALL,
    )
    html = regex_replace_once(
        html,
        r"window\.openSecretModal = function\(\) \{\s*document\.getElementById\('secret-modal'\)\.classList\.remove\('hidden'\);\s*document\.getElementById\('secret-modal'\)\.style\.display = 'flex';\s*\}",
        "window.openSecretModal = function() {};",
        "openSecretModal function",
    )

    text_replacements = [
        ("Action Command Tool • Halloween Edition", "Daytona CRM"),
        ("ACT is getting everything ready.", "Opening your workspace."),
        ("Initializing secure session", "Starting secure session"),
        ("Boot sequence initiated", "Loading workspace"),
        ("Validating access permissions", "Checking account access"),
        ("Token request sent to enterprise identity service", "Connecting to your work account"),
        ("Opening encrypted record channels", "Connecting to account records"),
        ("Indexing contact intelligence", "Preparing contact details"),
        ("Final systems check", "Finalizing your workspace"),
        ("All systems online", "Workspace ready"),
        ("Admin Access</h3>", "Admin Override</h3>"),
        ("Access Granted", "Admin verified"),
        ('checkAdminPassword()">Unlock</button>', 'checkAdminPassword()">Verify</button>'),
        ('placeholder="Enter password..."', 'placeholder="Enter admin password..."'),
        ("selectedAccount:'[redacted]'", "selectedAccount:''"),
        ("Loading NoNovember accounts, contacts, and activity data...", "Loading accounts, contacts and activity..."),
        ("Loading NoNovember workspace", "Loading your workspace"),
        ("Waiting for the first NoNovember records...", "Preparing accounts and activity..."),
        ("2 ACT updates", "Workspace updates"),
        ("ACT announcements and newly added actions", "Workspace announcements"),
        ("ACT workspace is loading", "Workspace is loading"),
        ("ACT loading progress", "Workspace loading progress"),
        ("Reconnect ACT", "Reconnect"),
        ("Current ACT action: NoNovember", "Current action"),
        ('aria-label="Newest ACT action"', 'aria-label="Newest action"'),
        ("<b>Inside ACT</b>", "<b>Inside the workspace</b>"),
        ("<h3>NoNovember</h3>", "<h3>New offer</h3>"),
        ("current action is NoNovember.", "current action is a seasonal offer."),
        ('<strong id="act-loader-current-action-value" style="font-size:.92rem;color:#7c2d12">NoNovember</strong>', '<strong id="act-loader-current-action-value" style="font-size:.92rem;color:#7c2d12">New offer</strong>'),
        ('aria-label="ACT workspace loading status"', 'aria-label="Workspace loading status"'),
        ("Export ACT performance and error diagnostics", "Export workspace performance and error diagnostics"),
        ("ACT source list", "account source list"),
        ("ACT source records", "account source records"),
        ("saved note in ACT history", "saved note in account history"),
        ("save the ACT note", "save the account note"),
        ("Save ACT Note", "Save Account Note"),
        ("ACT cannot detect a cross-site submission automatically.", "The workspace cannot detect a cross-site submission automatically."),
        ("Report an ACT Bug", "Report a workspace bug"),
        ("An ACT screenshot is captured before this modal opens.", "A screenshot is captured before this modal opens."),
        ("ACT Screenshot", "Screenshot"),
        ("An ACT screenshot will appear here automatically.", "A screenshot will appear here automatically."),
        ("Switch accounts in ACT and Quick Access updates with it.", "Switch accounts in the workspace and Quick Access updates with it."),
        ("Quick Access follows the account selected in ACT.", "Quick Access follows the account selected in the workspace."),
        ("formatted ACT note history", "formatted note history"),
        ("ACT can filter to accounts with a Massachusetts ship-to address.", "The workspace can filter to accounts with a Massachusetts ship-to address."),
        ("Masonville, Logistics, and previous ACT notes merged chronologically by date", "Account notes and history merged chronologically by date"),
        ("ACT Fact Table", "Account notes"),
        ("ACT saved your workspace at ", "Daytona CRM saved your workspace at "),
        ("[A.C.T. System]", "[Daytona CRM]"),
        ("Generated from A.C.T.", "Generated from Daytona CRM."),
        ('alt="ACT bug screenshot"', 'alt="Workspace bug screenshot"'),
        ("🚨 ACT BUG REPORT:", "🚨 Daytona CRM bug report:"),
        ("Masonville workflow is turned off. ACT sent the update straight to Dataverse.", "Masonville workflow is turned off. Daytona CRM sent the update straight to Dataverse."),
        ("'ACT Note'", "'Account note'"),
        ("ACT notes will load automatically in the background.", "Account notes will load automatically in the background."),
        ("Formatted note history stays inside ACT.", "Formatted note history stays inside Daytona CRM."),
        ("ACT workspace ready", "Workspace ready"),
        ("Previous ACT Notes: ", "Previous account notes: "),
        ("NoNovember - Thankful For You! 10% Off", "Thankful For You! 10% Off"),
        (" is not in your ACT list.", " is not in your account list."),
        ("Select an ACT customer", "Select a Daytona CRM customer"),
        ("ACT blocked an unsafe or invalid link.", "Daytona CRM blocked an unsafe or invalid link."),
        ("'ACT diagnostics downloaded'", "'Daytona CRM diagnostics downloaded'"),
        ("`ACT_Diagnostics_${new Date()", "`Daytona_CRM_Diagnostics_${new Date()"),
        ("used by ACT? This is different from Reconnect", "used by Daytona CRM? This is different from Reconnect"),
        ("Reconnect now? Your ACT preferences, audit history", "Reconnect now? Your Daytona CRM preferences, audit history"),
        ("'Reconnecting ACT...'", "'Reconnecting...'"),
        ("Connecting to ACT data sources...", "Connecting to data sources..."),
        ("Waiting for the first ACT records...", "Waiting for the first records..."),
        ("Loading active ACT assignments", "Loading active account assignments"),
    ]
    for old, new in text_replacements:
        if old not in html:
            raise SystemExit(f"Expected to find branding text: {old!r}")
        html = html.replace(old, new)
    html = regex_replace_once(
        html,
        r'<meta name="act-build" content="[^"]*">',
        '<meta name="act-build" content="daytona-crm-2026.12">',
        "act build meta",
    )

    css = CSS_FILE.read_text(encoding="utf-8")
    js = JS_FILE.read_text(encoding="utf-8")
    if "</style" in css.lower() or "</script" in js.lower():
        raise SystemExit("Redesign CSS or JS contains a closing tag that would break the inline block.")

    injection = (
        '\n<style id="crm-redesign">\n' + css + '\n</style>\n'
        '<script id="crm-redesign-js">\n' + js + '\n</script>\n'
    )
    body_close = html.rfind("</body>")
    if body_close < 0:
        raise SystemExit("Closing body tag not found")
    html = html[:body_close] + injection + html[body_close:]

    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(html, encoding="utf-8")
    if PAYLOAD.is_file():
        shutil.copyfile(PAYLOAD, PAYLOAD_TARGET)
    print(f"Built {TARGET.relative_to(ROOT)} ({TARGET.stat().st_size / 1024:.1f} KB)")
    print("Kept host app scripts; replaced visible branding with Daytona CRM.")


if __name__ == "__main__":
    main()
