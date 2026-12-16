"""Static security scan for ACTPrerelease.html (deployed copy)."""

import json
import re
from pathlib import Path

APP = Path("test-results/proof/live.html")
OUT = Path("test-results/security/scan.json")
OUT.parent.mkdir(parents=True, exist_ok=True)

text = APP.read_text(encoding="utf-8", errors="replace")
lines = text.splitlines()


def count(pattern: str, flags=0) -> int:
    return len(re.findall(pattern, text, flags))


def hits(pattern: str, flags=0, limit=8) -> list[dict]:
    found = []
    for number, line in enumerate(lines, start=1):
        if re.search(pattern, line, flags):
            found.append({"line": number, "text": line.strip()[:220]})
            if len(found) >= limit:
                break
    return found


csp = re.search(
    r'<meta[^>]+http-equiv=["\']Content-Security-Policy["\'][^>]+content=["\']([^"\']+)',
    text,
    re.I,
)
csp_value = csp.group(1) if csp else ""

scripts = re.findall(r"<script[^>]+src=[\"']([^\"']+)[\"'][^>]*>", text, re.I)
script_tags = re.findall(r"<script[^>]+src=[^>]*>", text, re.I)
sri = [tag for tag in script_tags if "integrity=" in tag]
cross = [tag for tag in script_tags if "crossorigin" in tag]

scopes = sorted({
    s.strip().strip("'\"")
    for group in re.findall(r"scopes:\s*\[([^\]]*)\]", text)
    for s in group.split(",")
    if s.strip()
})

redirects = sorted(set(re.findall(r'redirectUri:\s*["\']([^"\']+)["\']', text)))

blank_links = count(r"target=[\"']_blank[\"']", re.I)
noopener = count(r"noopener", re.I)

message_listeners = count(r"addEventListener\(\s*['\"]message['\"]")
wildcard_messages = count(r"postMessage\([^)]*,\s*['\"]\*['\"]")

storage = {
    "localStorage.setItem": count(r"localStorage\.setItem\("),
    "sessionStorage.setItem": count(r"sessionStorage\.setItem\("),
    "token key writes": count(
        r"setItem\(\s*[^,)]*(token|auth|msal|session)", re.I
    ),
}

secrets = []
for pattern, label in [
    (r"client[_ -]?secret", "client secret"),
    (r"api[_-]?key\s*[:=]", "api key"),
    (r"AccountKey\s*=", "storage account key"),
    (r"SharedAccessSignature", "SAS token"),
    (r"BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY", "private key"),
    (r"password\s*[:=]\s*['\"][^'\"]{3,}", "hard-coded password"),
]:
    found = hits(pattern, re.I, 3)
    if found:
        secrets.append({"kind": label, "hits": found})

long_strings = [
    {"line": number, "length": len(m.group(0))}
    for number, line in enumerate(lines, start=1)
    for m in [re.search(r"['\"]([A-Za-z0-9+/=]{200,})['\"]", line)]
    if m and "data:image" not in line
]

result = {
    "app": str(APP),
    "bytes": APP.stat().st_size,
    "lines": len(lines),
    "cspPresent": bool(csp_value),
    "csp": csp_value[:500],
    "cspIssues": [
        name for name in ("unsafe-inline", "unsafe-eval")
        if name in csp_value
    ] + [
        name for name in ("object-src 'none'", "base-uri")
        if name not in csp_value
    ],
    "scripts": {"count": len(scripts), "withSri": len(sri), "withCrossorigin": len(cross), "srcs": scripts[:20]},
    "sinks": {
        "innerHTML": count(r"\.innerHTML\s*="),
        "outerHTML": count(r"\.outerHTML\s*="),
        "insertAdjacentHTML": count(r"insertAdjacentHTML\("),
        "document.write": count(r"document\.write\("),
        "eval": count(r"\beval\("),
        "new Function": count(r"new Function\("),
        "inline on* handlers": count(r"\son[a-z]+\s*=\s*[\"']", re.I),
        "setTimeout string": count(r"setTimeout\(\s*[\"']"),
    },
    "escapeHelper": count(r"function esc\(|const esc\s*="),
    "scopes": scopes,
    "scopesBroad": [s for s in scopes if s.lower() in ("mail.readwrite", "files.readwrite.all", "sites.fullcontrol", ".default")],
    "redirectUris": redirects,
    "links": {"targetBlank": blank_links, "noopener": noopener},
    "postMessage": {"listeners": message_listeners, "wildcardTarget": wildcard_messages},
    "storage": storage,
    "secrets": secrets,
    "longStrings": long_strings[:5],
    "debugLogging": {
        "console.log": count(r"console\.log\("),
        "console.error": count(r"console\.error\("),
    },
}

OUT.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")

print("app:", APP, result["bytes"], "bytes")
print("csp:", "yes" if result["cspPresent"] else "no", "| issues:", result["cspIssues"] or "none")
print("scripts:", result["scripts"]["count"], "| SRI:", result["scripts"]["withSri"], "| crossorigin:", result["scripts"]["withCrossorigin"])
print("sinks:", result["sinks"])
print("escape helper:", result["escapeHelper"])
print("scopes:", scopes or "none", "| broad:", result["scopesBroad"] or "none")
print("redirects:", redirects)
print("target=_blank:", blank_links, "| noopener:", noopener)
print("postMessage listeners:", message_listeners, "| wildcard:", wildcard_messages)
print("storage:", storage)
print("secrets:", secrets or "none")
print("long high-entropy strings:", long_strings[:5] or "none")
print("wrote", OUT)
