"""Extract BSB passages from USFM: verses as lines (with poetry indent), plus footnotes."""
import re, json, sys
SRC = sys.argv[1]  # dir of usfm files
PASSAGES = [
 ("lords-prayer","The Lord’s Prayer","41MATBSB.usfm",6,[(9,13)]),
 ("psalm-23","The Shepherd Psalm","19PSABSB.usfm",23,[(1,6)]),
 ("beatitudes","The Beatitudes","41MATBSB.usfm",5,[(3,10)]),
 ("priestly-blessing","The Priestly Blessing","04NUMBSB.usfm",6,[(24,26)]),
 ("micah-6","What the Lord Requires","33MICBSB.usfm",6,[(6,8)]),
 ("love-is-patient","Love Is Patient","471COBSB.usfm",13,[(4,8)]),
 ("the-word","The Word Became Flesh","44JHNBSB.usfm",1,[(1,5),(14,14)]),
 ("psalm-121","I Lift Up My Eyes","19PSABSB.usfm",121,[(1,8)]),
 ("ruth-1","Where You Go, I Will Go","08RUTBSB.usfm",1,[(16,17)]),
 ("a-time-for-everything","A Time for Everything","21ECCBSB.usfm",3,[(1,8)]),
 ("wings-like-eagles","Wings Like Eagles","23ISABSB.usfm",40,[(28,31)]),
 ("good-news-to-the-poor","Good News to the Poor","43LUKBSB.usfm",4,[(16,21)]),
 ("nothing-can-separate-us","Nothing Can Separate Us","46ROMBSB.usfm",8,[(38,39)]),
 ("fruit-of-the-spirit","The Fruit of the Spirit","49GALBSB.usfm",5,[(22,23)]),
 ("in-gods-image","In God’s Image","01GENBSB.usfm",1,[(26,28)]),
 ("call-of-abram","The Call of Abram","01GENBSB.usfm",12,[(1,3)]),
 ("burning-bush","God’s Name at the Burning Bush","02EXOBSB.usfm",3,[(13,15)]),
 ("hear-o-israel","Hear, O Israel","05DEUBSB.usfm",6,[(4,9)]),
 ("strong-and-courageous","Be Strong and Courageous","06JOSBSB.usfm",1,[(7,9)]),
 ("samuel-hears","Samuel Hears His Name","091SABSB.usfm",3,[(8,10)]),
 ("elijah-on-the-mountain","Elijah on the Mountain","111KIBSB.usfm",19,[(11,13)]),
 ("two-paths","Two Paths","19PSABSB.usfm",1,[(1,6)]),
 ("work-of-your-fingers","The Work of Your Fingers","19PSABSB.usfm",8,[(3,9)]),
 ("god-is-our-refuge","God Is Our Refuge","19PSABSB.usfm",46,[(1,3),(10,11)]),
 ("clean-heart","Create in Me a Clean Heart","19PSABSB.usfm",51,[(10,12)]),
 ("joyful-noise","Make a Joyful Noise","19PSABSB.usfm",100,[(1,5)]),
 ("you-have-searched-me","You Have Searched Me","19PSABSB.usfm",139,[(1,6)]),
 ("trust-in-the-lord","Trust in the LORD","20PROBSB.usfm",3,[(5,6)]),
 ("swords-into-plowshares","Swords into Plowshares","23ISABSB.usfm",2,[(2,4)]),
 ("call-of-isaiah","The Call of Isaiah","23ISABSB.usfm",6,[(1,3),(8,8)]),
 ("unto-us-a-child","Unto Us a Child Is Born","23ISABSB.usfm",9,[(6,7)]),
 ("called-by-name","Called by Name","23ISABSB.usfm",43,[(1,3)]),
 ("new-covenant","A New Covenant","24JERBSB.usfm",31,[(31,33)]),
 ("loving-devotion","The LORD’s Loving Devotion","25LAMBSB.usfm",3,[(22,24)]),
 ("let-justice-roll","Let Justice Roll","30AMOBSB.usfm",5,[(21,24)]),
 ("magnificat","The Magnificat","43LUKBSB.usfm",1,[(46,53)]),
 ("shepherds-in-the-fields","Shepherds in the Fields","43LUKBSB.usfm",2,[(8,14)]),
 ("god-so-loved","For God So Loved the World","44JHNBSB.usfm",3,[(16,17)]),
 ("come-to-me","Come to Me","41MATBSB.usfm",11,[(28,30)]),
 ("greatest-commandment","The Greatest Commandment","42MRKBSB.usfm",12,[(28,31)]),
 ("least-of-these","The Least of These","41MATBSB.usfm",25,[(35,40)]),
 ("new-commandment","A New Commandment","44JHNBSB.usfm",13,[(34,35)]),
 ("vine-and-branches","The Vine and the Branches","44JHNBSB.usfm",15,[(4,5)]),
 ("resurrection-and-life","The Resurrection and the Life","44JHNBSB.usfm",11,[(25,26)]),
 ("pentecost","Pentecost","45ACTBSB.usfm",2,[(1,4)]),
 ("be-transformed","Be Transformed","46ROMBSB.usfm",12,[(1,2)]),
 ("new-creation","A New Creation","482COBSB.usfm",5,[(17,18)]),
 ("mind-of-christ","The Mind of Christ","51PHPBSB.usfm",2,[(5,11)]),
 ("rejoice-in-the-lord","Rejoice in the Lord","51PHPBSB.usfm",4,[(4,7)]),
 ("clothe-yourselves","Clothe Yourselves with Love","52COLBSB.usfm",3,[(12,14)]),
 ("let-us-love","Let Us Love One Another","631JNBSB.usfm",4,[(7,12)]),
 ("all-things-new","All Things New","67REVBSB.usfm",21,[(1,5)]),
]
def chapter(path, c):
    t = open(path, encoding="utf-8").read()
    m = re.search(r"\\c %d\s*\n(.*?)(?=\\c %d\s*\n|\Z)" % (c, c+1), t, re.S)
    return m.group(1)
def clean(s):
    # The divine name in small capitals (\nd Lord\nd*), as Genesis marks it, prints as LORD like the other books.
    s = re.sub(r"\\nd ([^\\]*)\\nd\*", lambda m: m.group(1).upper(), s)
    s = re.sub(r"\\w ([^|\\]*)\|[^\\]*\\w\*", r"\1", s)
    s = re.sub(r"\\\+?w\*?", "", s)
    s = re.sub(r"\\(?:add|nd|wj|qs|it|bd|sc)\*?\s?", "", s)
    return re.sub(r"[ \t]+", " ", s)
def parse(body):
    verses = {}; notes = {}; heads = []; cur = None; indent = 1
    for raw in body.split("\n"):
        line = raw.strip()
        if not line: continue
        m = re.match(r"\\(\w+)\s?(.*)", line)
        tag, rest = (m.group(1), m.group(2)) if m else ("", line)
        if tag in ("s1","s2","ms","d","r"):
            heads.append((cur, clean(rest))); continue
        if tag.startswith("q"):
            indent = int(tag[1:] or 1) if tag[1:].isdigit() else 1
            if not rest.strip(): continue
            newline = True
        elif tag in ("p","m","pmo","pi1","pi","b","nb","li1","li2","pc","mi"):
            indent = 0; newline = True
            if not rest.strip(): continue
        elif tag == "v": rest = line[1:]; newline = False
        else:
            rest = line; newline = False
        for part in re.split(r"(?=\\v \d+ )", rest if tag!="v" else "\\"+rest):
            vm = re.match(r"\\v (\d+) (.*)", part, re.S)
            if vm:
                cur = int(vm.group(1)); part = vm.group(2)
                verses.setdefault(cur, []); newline = True
            if cur is None: continue
            for f in re.findall(r"\\f \+ \\fr ([\d:]+) \\ft (.*?)\\f\*", part):
                notes.setdefault(cur, []).append(clean(f[1]).strip())
            part = clean(re.sub(r"\\f \+.*?\\f\*", "", part)).strip()
            if not part: continue
            if newline or not verses[cur]: verses[cur].append([indent, part])
            else: verses[cur][-1][1] += " " + part
            newline = False
    return verses, notes, heads
out = []
for pid, title, fn, c, ranges in PASSAGES:
    v, n, h = parse(chapter(f"{SRC}/{fn}", c))
    lo, hi = ranges[0][0], ranges[-1][1]
    vs = [{"v": i, "lines": v[i], "notes": n.get(i, [])} for a, b in ranges for i in range(a, b+1)]
    ctx = {"before": " ".join(x[1] for x in v.get(lo-1, [])), "after": " ".join(x[1] for x in v.get(hi+1, []))}
    out.append({"id": pid, "title": title, "book": fn, "chapter": c, "ranges": ranges, "verses": vs, "context": ctx,
                "headings": [x for x in h if x[0] is None or lo-1 <= x[0] <= hi]})
json.dump(out, sys.stdout, ensure_ascii=False, indent=1)
