"""Write recording scripts for the weekly audio: two tracks per passage.

  Track 1, "Read slowly": the passage read once, unhurried, with a short pause at each line.
  Track 2, "Say it with me": phrase by phrase, each followed by a timed pause for the listener
  to repeat it, then the whole passage once more at an easy pace.

The words come from app/passages.json (the BSB text the app uses), so nothing is typed by hand.
Verse numbers and quotation marks are left out because they aren't spoken; "LORD" is marked so
the reader says "Lord."

Run: python3 tools/audio_script.py lords-prayer [psalm-23 ...]   (or --all)
Writes share/audio-scripts/week-NN-<id>.md
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "share/audio-scripts"
passages = {p["id"]: p for p in json.loads((ROOT / "app/passages.json").read_text())["passages"]}

def spoken(t):
    """A line as it is read aloud: no quotation marks; apostrophes inside words stay."""
    t = re.sub(r"[‘“”]", "", t)
    t = re.sub(r"([.,;:?!])’", r"\1", t)
    t = re.sub(r"^’|’$", "", t.strip())
    return re.sub(r"\s+", " ", t).strip()

JOINTS = re.compile(r"^(and|but|so|for|or|with|that|who|when|where|because|to)$", re.I)

def split_long(words):
    """Phrases over 14 words split before a joining word near the middle (the app's rule)."""
    if len(words) <= 14:
        return [" ".join(words)]
    mid, at = len(words) / 2, -1
    for i, w in enumerate(words):
        if 4 <= i <= len(words) - 4 and JOINTS.match(w) and (at < 0 or abs(i - mid) < abs(at - mid)):
            at = i
    if at < 0:
        at = round(mid)
    return split_long(words[:at]) + split_long(words[at:])

def phrases(p):
    """Phrase-sized pieces: poetry lines as they stand; long prose lines split after punctuation."""
    out = []
    for v in p["verses"]:
        for _, line in v["lines"]:
            words, cur, parts = spoken(line).split(), [], []
            if len(words) <= 12:
                out.append(" ".join(words)); continue
            for w in words:
                cur.append(w)
                if len(cur) >= 5 and re.search(r"[,;:.?!—]$", w):
                    parts.append(cur); cur = []
            if cur:
                if len(cur) < 3 and parts: parts[-1] += cur
                else: parts.append(cur)
            for part in parts:
                out += split_long(part)
    # A phrase of one or two words ("forever.") is said with the line before it, if that stays short.
    merged = []
    for x in out:
        if merged and len(x.split()) <= 2 and len(merged[-1].split()) + len(x.split()) <= 14:
            merged[-1] += " " + x
        else:
            merged.append(x)
    return merged

def say_ref(ref):
    """'Matthew 6:9–13' -> 'Matthew, chapter 6, verses 9 through 13'."""
    m = re.match(r"^(.+?) (\d+)(?::(.+))?$", ref)
    book, ch, vv = m.group(1), m.group(2), m.group(3)
    if book == "Psalm" and not vv:
        return f"Psalm {ch}"
    if not vv:
        return f"{book}, chapter {ch}"
    parts = []
    for piece in [x.strip() for x in vv.split(",")]:
        a, _, b = piece.partition("–")
        parts.append((f"verses {a} and {b}" if int(b) == int(a) + 1 else f"verses {a} through {b}") if b else f"verse {a}")
    head = f"Psalm {ch}" if book == "Psalm" else f"{book}, chapter {ch}"
    return head + ", " + ", and ".join(parts)

def pause(words):
    """Seconds for the listener to repeat a phrase: about half a second a word, plus time to begin."""
    return max(3, round(words * 0.5 + 1.5))

def minutes(lines):
    """Track 1's length: a slow reading of about 100 words a minute, plus the opening and closing."""
    m = max(1, round((sum(len(l.split()) for l in lines) / 100 + 0.4) * 2) / 2)
    whole, half = int(m), m % 1
    if m == 1:
        return "About 1 minute"
    return f"About {whole}{'½' if half else ''} minutes"

def mark_lord(t):
    return t.replace("LORD", "LORD*")

def script(p):
    ref, title, wk = p["ref"], p["title"], p["week"]
    ph = phrases(p)
    has_lord = any("LORD" in x for x in ph)
    lines = [spoken(l) for v in p["verses"] for _, l in v["lines"]]
    lead = spoken(p["leadIn"]) if p.get("leadIn") else None
    sup = spoken(p["superscription"]) if p.get("superscription") else None
    md = [f"# Week {wk} audio script: {title}", "",
          f"{ref} · Berean Standard Bible", "",
          "Two short recordings for this week: Track 1 reads the passage slowly; Track 2 leads the "
          "listener phrase by phrase. Directions are in [brackets]; don’t read them aloud.", ""]
    if has_lord:
        md += ["*LORD in small capitals stands for God’s name. Say “Lord.”", ""]
    md += ["## Track 1: Read slowly", "", f"*{minutes(lines)}. File name: `{p['id']}-read`*", "",
           f"BibleLearn. Week {wk}: {title}.", "",
           f"From {say_ref(ref)}.", "", "[pause, 2 seconds]", ""]
    if lead:
        md += [f"{lead}", "", "[pause, 1 second]", ""]
    if sup:
        md += [f"{sup}", "", "[pause, 1 second]", ""]
    for l in lines:
        md += [f"> {mark_lord(l)}", ""]
    md += ["[pause, 3 seconds]", "", f"{title}. {say_ref(ref)}.", ""]
    md += ["## Track 2: Say it with me", "", f"*File name: `{p['id']}-say`*", "",
           "Now say it with me. I’ll read a short phrase, then pause for you to say it back.", "",
           "[pause, 2 seconds]", ""]
    for x in ph:
        md += [f"> {mark_lord(x)}", "", f"[your turn: silence, {pause(len(x.split()))} seconds]", ""]
    md += ["Now once more, all the way through. Say it along with me.", "", "[pause, 2 seconds]", ""]
    for l in lines:
        md += [f"> {mark_lord(l)}", ""]
    md += ["[pause, 2 seconds]", "", f"{title}. {say_ref(ref)}.", ""]
    md += ["## Recording notes", "",
           "- Record in a quiet, soft room: a closet of clothes or a carpeted room works well. Turn off fans and notifications.",
           "- A phone’s voice memo app is enough. Hold it about six inches from your mouth, a little to one side.",
           "- Read Track 1 a little slower than feels natural. In Track 2, keep each phrase the same pace and pitch as you would in conversation.",
           "- Time the silences by counting quietly in your head; they don’t need to be exact. Better a little long than short.",
           "- If you stumble, pause, and start that line again. Leave the mistake in; it can be trimmed afterward.",
           "- Save each track under the file name given, and send the files over. They will be trimmed, leveled, and put on BibleLearn.pro, with a QR code in the booklet.", ""]
    return "\n".join(md)

if __name__ == "__main__":
    ids = list(passages) if "--all" in sys.argv else sys.argv[1:]
    OUT.mkdir(parents=True, exist_ok=True)
    for pid in ids:
        p = passages[pid]
        f = OUT / f"week-{p['week']:02d}-{pid}.md"
        f.write_text(script(p))
        print("wrote", f.relative_to(ROOT))
