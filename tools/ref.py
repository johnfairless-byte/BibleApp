import sys, re, json
sys.argv = sys.argv; D = sys.argv[1]
B = {"Joe":"29JOL","Heb":"59HEB","2Sa":"102SA","Jos":"06JOS","Col":"52COL","Eph":"50EPH","Hag":"37HAG","Zec":"38ZEC","Neh":"16NEH","1Ki":"111KI","Lev":"03LEV","Rut":"08RUT","1Sa":"091SA","Job":"18JOB","Pro":"20PRO","Ecc":"21ECC","Jer":"24JER","Lam":"25LAM","Act":"45ACT","2Co":"482CO","Gal":"49GAL","Php":"51PHP","Heb":"59HEB","Gen":"01GEN","Exo":"02EXO","Num":"04NUM","Deu":"05DEU","1Ch":"131CH","Psa":"19PSA","Isa":"23ISA","Ezk":"26EZK","Hos":"28HOS","Amo":"30AMO","Mic":"33MIC","Mat":"41MAT","Mrk":"42MRK","Luk":"43LUK","Jhn":"44JHN","1Co":"471CO","Rom":"46ROM","1Jn":"631JN","Rev":"67REV","Exo":"02EXO"}
def clean(s):
    s = re.sub(r"\\f \+.*?\\f\*", "", s); s = re.sub(r"\\x \+.*?\\x\*", "", s)
    s = re.sub(r"\\nd ([^\\]*)\\nd\*", lambda m: m.group(1).upper(), s)
    s = re.sub(r"\\w ([^|\\]*)\|[^\\]*\\w\*", r"\1", s)
    s = re.sub(r"\\[a-z0-9+]+\*?\s?", " ", s); return re.sub(r"\s+", " ", s).strip()
for ref in sys.argv[2:]:
    b, c, v = re.match(r"(\w+?)\.(\d+)\.([\d-]+)", ref).groups()
    t = open(f"{D}/{B[b]}BSB.usfm", encoding="utf-8").read()
    ch = re.search(r"\\c %s\s*\n(.*?)(?=\\c \d+\s*\n|\Z)" % c, t, re.S).group(1)
    a, z = (map(int, v.split("-")) if "-" in v else (int(v), int(v)))
    parts = re.split(r"\\v (\d+) ", ch); out = []
    for i in range(1, len(parts), 2):
        if a <= int(parts[i]) <= z: out.append(f"{parts[i]} " + clean(parts[i+1]))
    print(f"{ref}: " + " ".join(out))
