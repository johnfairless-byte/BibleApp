"""Embed content/all-passages.json (live and draft passages) into review/template.html -> review/review.html (the review artifact)."""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
data = json.loads((ROOT / "content/all-passages.json").read_text())
blob = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
html = (ROOT / "review/template.html").read_text().replace("/*DATA*/", blob)
(ROOT / "review/review.html").write_text(html)
print("wrote review/review.html", len(html), "bytes")
