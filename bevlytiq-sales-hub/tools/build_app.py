"""Inject the Dataverse engine (src/0*.js) into the single-file app before the state block.

Run from anywhere:  python bevlytiq-sales-hub/tools/build_app.py
The app file stays one HTML file. Re-run after editing anything in bevlytiq-sales-hub/src/.
"""
import glob
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
APP = os.path.join(ROOT, 'release', 'daytona-utility-main', 'BevLytiq_Sales_Hub.html')
SRC = os.path.join(ROOT, 'bevlytiq-sales-hub', 'src')
START = '/* ---------- Dataverse connection (Power Query M sources) ---------- */'
ANCHOR = '/* ---------- state + storage ---------- */'

def main():
    parts = sorted(glob.glob(os.path.join(SRC, '0*.js')))
    if not parts:
        raise SystemExit('No engine parts found in ' + SRC)
    engine = '\n'.join(open(p, encoding='utf-8').read().rstrip() + '\n' for p in parts)
    s = open(APP, encoding='utf-8').read()
    j = s.find(ANCHOR)
    if j < 0:
        raise SystemExit('Anchor not found: ' + ANCHOR)
    i = s.find(START)
    if 0 <= i < j:
        s = s[:i] + engine + '\n' + s[j:]
    else:
        s = s[:j] + engine + '\n' + s[j:]
    open(APP, 'w', encoding='utf-8', newline='\n').write(s)
    print('engine bytes:', len(engine.encode('utf-8')), 'app bytes:', len(s.encode('utf-8')), 'parts:', len(parts))

if __name__ == '__main__':
    main()
