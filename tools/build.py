"""Merge BSB scripture (content/scripture.json, parsed from USFM by tools/usfm.py)
with authored sessions (content/sessions.json) into app/passages.json.

Every quiz item is checked against the scripture text, so a typo in a blank, an
ordering phrase or a carry line fails the build instead of reaching learners.
Review decisions (content/review.json, optional) are attached by item id.
Run: python3 tools/build.py
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
scripture = {p["id"]: p for p in json.loads((ROOT / "content/scripture.json").read_text())}
sessions = json.loads((ROOT / "content/sessions.json").read_text())
review_path = ROOT / "content/review.json"
review = json.loads(review_path.read_text()) if review_path.exists() else {}

QUOTES = "‘’“”\"'"
def norm(s):
    s = re.sub(r"\\\+?xt\*?", "", s)
    s = "".join(ch for ch in s if ch not in QUOTES)
    return re.sub(r"\s+", " ", s).strip()

def norm_space(s):
    return re.sub(r"\s+", " ", s).strip()

errors = []
def check(cond, msg):
    if not cond:
        errors.append(msg)

out = []
for s in sessions:
    pid = s["id"]
    src = scripture[pid]
    verses = []
    for v in src["verses"]:
        lines = [[ind, t] for ind, t in v["lines"]]
        if s.get("leadIn") and lines and norm(lines[0][1]) == norm(s["leadIn"]):
            lines = lines[1:]
        if str(v["v"]) in s.get("trim", {}):
            keep = s["trim"][str(v["v"])]
            check(norm(" ".join(t for _, t in lines)).startswith(norm(keep)), f"{pid}: trim text not at start of v{v['v']}")
            lines = [[lines[0][0], keep]]
        verses.append({"v": v["v"], "lines": lines,
                       "notes": [norm_space(re.sub(r"\\\+?[a-z]+\*?", "", n)) for n in v["notes"]]})
    # Balance quotation marks that belong to the wider speech, not the passage.
    first, last = verses[0]["lines"][0], verses[-1]["lines"][-1]
    if first[1][:1] in "“‘" and last[1][-1:] not in "”’":
        first[1] = first[1][1:]
    plain = norm(" ".join(t for v in verses for _, t in v["lines"]))

    items = []
    def item(kind, n, data):
        iid = f"{pid}/{kind}/{n}"
        data = {"id": iid, **data}
        if iid in review:
            data["review"] = review[iid]
        items.append(iid)
        return data

    notes = [item("note", i + 1, n) for i, n in enumerate(s["notes"])]
    check(len(notes) == 6, f"{pid}: expected 6 notes, got {len(notes)}")

    checks = []
    for i, c in enumerate(s["check"]):
        check(0 <= c["answer"] < len(c["options"]), f"{pid}: check {i+1} answer index out of range")
        check(len(set(c["options"])) == len(c["options"]), f"{pid}: check {i+1} duplicate options")
        checks.append(item("check", i + 1, c))

    clozes = []
    for i, c in enumerate(s["cloze"]):
        filled = norm(c["text"].replace("___", c["answer"]))
        check(c["text"].count("___") == 1, f"{pid}: cloze {i+1} needs exactly one blank")
        check(filled in plain, f"{pid}: cloze {i+1} not found in text: {filled!r}")
        check(c["answer"] not in c["distractors"], f"{pid}: cloze {i+1} distractor equals answer")
        for d in c["distractors"]:
            alt = norm(c["text"].replace("___", d))
            check(alt not in plain, f"{pid}: cloze {i+1} distractor {d!r} also fits the text")
        clozes.append(item("cloze", i + 1, c))

    pos = 0
    for i, phrase in enumerate(s["order"]):
        at = plain.find(norm(phrase), pos)
        check(at >= 0, f"{pid}: order phrase {i+1} missing or out of sequence: {phrase!r}")
        pos = max(pos, at + 1)
    order = item("order", 1, {"phrases": s["order"]})

    carry = []
    for i, c in enumerate(s["carry"]):
        check(norm(c["line"]) in plain, f"{pid}: carry {i+1} line not in text: {c['line']!r}")
        carry.append(item("carry", i + 1, c))

    out.append({
        "id": pid, "week": s["week"], "draft": bool(s.get("draft")), "title": s["title"], "ref": s["ref"],
        "leadIn": s.get("leadIn"), "superscription": s.get("superscription"),
        "settle": s["settle"], "verses": verses,
        "notes": notes, "check": checks, "cloze": clozes, "order": order, "carry": carry,
    })

if errors:
    print("Build failed:\n  " + "\n  ".join(errors))
    sys.exit(1)

out.sort(key=lambda p: p["week"])
# Drafts ("draft": true in sessions.json) go to the review page only; the live app gets published passages.
TR = "Berean Standard Bible (BSB), public domain"
live = [p for p in out if not p["draft"]]
(ROOT / "app/passages.json").write_text(json.dumps({"translation": TR, "passages": live}, ensure_ascii=False, indent=1))
(ROOT / "content/all-passages.json").write_text(json.dumps({"translation": TR, "passages": out}, ensure_ascii=False, indent=1))
n = sum(len(p["check"]) + len(p["cloze"]) + 1 + len(p["carry"]) + len(p["notes"]) for p in out)
print(f"Built {len(out)} passages ({len(live)} live, {len(out) - len(live)} draft), {n} reviewable items")
print("  live app  -> app/passages.json")
print("  review    -> content/all-passages.json")
