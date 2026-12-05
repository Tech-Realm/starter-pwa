"""Static checks: every local href/src in the HTML files exists, one h1 per page, no inline secrets."""
import os, re, sys
from html.parser import HTMLParser

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bad = []


class P(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs, self.h1 = [], 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "h1":
            self.h1 += 1
        for k in ("href", "src"):
            v = a.get(k)
            if v and not re.match(r"^(https?:|mailto:|data:|#|tel:)", v):
                self.refs.append(v.split("#")[0].split("?")[0])


for name in sorted(os.listdir(root)):
    if not name.endswith(".html"):
        continue
    p = P()
    p.feed(open(os.path.join(root, name), encoding="utf-8").read())
    if p.h1 != 1:
        bad.append("%s: %d h1 elements (want 1)" % (name, p.h1))
    for r in p.refs:
        f = os.path.join(root, r.lstrip("/")) if r else ""
        if r and not os.path.exists(f if not r.endswith("/") else os.path.join(f, "index.html")):
            bad.append("%s: missing %s" % (name, r))
for d, _, files in os.walk(root):
    if "/." in d or "node_modules" in d:
        continue
    for f in files:
        if f.endswith((".html", ".js", ".css", ".json")):
            t = open(os.path.join(d, f), encoding="utf-8", errors="ignore").read()
            if re.search(r"(sk-|sk_live_|pk_live_)[A-Za-z0-9]{16,}", t):
                bad.append("secret-looking value in %s" % f)
# PWA: every file the service worker precaches exists, and the manifest has installable icons.
import json
sw = open(os.path.join(root, "sw.js"), encoding="utf-8").read()
shell = re.search(r"SHELL = \[(.*?)\];", sw, re.S)
for f in re.findall(r"'([^']+)'", shell.group(1) if shell else ""):
    if f != "./" and not os.path.exists(os.path.join(root, f)):
        bad.append("sw.js precaches a missing file: %s" % f)
m = json.load(open(os.path.join(root, "manifest.webmanifest"), encoding="utf-8"))
sizes = {i.get("sizes") for i in m.get("icons", [])}
for need in ("192x192", "512x512"):
    if need not in sizes:
        bad.append("manifest: no %s icon" % need)
for i in m.get("icons", []):
    if not os.path.exists(os.path.join(root, i["src"])):
        bad.append("manifest icon missing: %s" % i["src"])
if m.get("display") not in ("standalone", "fullscreen", "minimal-ui"):
    bad.append("manifest: display must be standalone, fullscreen or minimal-ui")
print("\n".join(bad) or "ok")
sys.exit(1 if bad else 0)
