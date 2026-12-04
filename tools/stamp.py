"""Stamps styles.css and main.js links in index.html with a content hash.

GitHub Pages lets browsers cache files for ~10 minutes, so after a deploy a
visitor can get the new page with the old script. A changing ?v= makes
them fetch the matching files. Run before every commit:

    python3 tools/stamp.py
"""

import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
page = ROOT / "index.html"
html = page.read_text()
for name in ("styles.css", "main.js"):
    digest = hashlib.sha1((ROOT / name).read_bytes()).hexdigest()[:10]
    html, n = re.subn(rf'{re.escape(name)}(\?v=[0-9a-f]+)?"', f'{name}?v={digest}"', html)
    assert n == 1, f"expected one link to {name}, found {n}"
    print(f"{name} -> v={digest}")
page.write_text(html)
