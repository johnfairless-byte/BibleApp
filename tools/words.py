import sys, re, glob
D = sys.argv[1]
REFS = {"Mat.6":range(9,14),"Mat.5":range(3,11),"Psa.23":range(1,7),"Num.6":range(24,27),"Mic.6":range(6,9),"1Co.13":range(4,9),"Jhn.1":[1,2,3,4,5,14],"Psa.121":range(1,9),"Rut.1":range(16,18),"Ecc.3":range(1,9),"Isa.40":range(28,32),"Luk.4":range(16,22),"Rom.8":range(38,40),"Gal.5":range(22,24),"Gen.1":range(26,29),"Gen.12":range(1,4),"Exo.3":range(13,16),"Deu.6":range(4,10),"Jos.1":range(7,10),"1Sa.3":range(8,11),"1Ki.19":range(11,14),"Psa.1":range(1,7),"Psa.8":range(1,10),"Psa.46":range(1,12),"Psa.51":range(1,13),"Psa.100":range(1,6),"Psa.139":range(1,7),"Pro.3":range(5,7),"Isa.2":range(2,5),"Isa.6":range(1,9),"Isa.9":range(6,8),"Isa.43":range(1,4),"Jer.31":range(31,34),"Lam.3":range(22,25),"Amo.5":range(21,25),"Luk.1":range(46,54),"Luk.2":range(8,15),"Jhn.3":range(16,18),"Mat.11":range(28,31),"Mrk.12":range(28,32),"Mat.25":range(35,41),"Jhn.13":range(34,36),"Jhn.15":range(4,6),"Jhn.11":range(25,27),"Act.2":range(1,5),"Rom.12":range(1,3),"2Co.5":range(17,19),"Php.2":range(5,12),"Php.4":range(4,8),"Col.3":range(12,15),"1Jn.4":range(7,13),"Rev.21":range(1,6)}
SKIP = re.compile(r"=(T-|CONJ|PREP|P-|PRT)|=H(c|d|Ar|Ap|Ps|Rd|Rp|Rd|To|Tm)")
for f in sorted(glob.glob(D+"/*.txt")):
    for line in open(f, encoding="utf-8"):
        m = re.match(r"(\w+)\.(\d+)\.(\d+)", line)
        if not m or line.startswith("#"): continue
        key = f"{m.group(1)}.{m.group(2)}"
        if key not in REFS or int(m.group(3)) not in REFS[key]: continue
        c = line.rstrip("\n").split("\t")
        if key.split(".")[0] in ("Mat","Mrk","1Co","Jhn","Luk","Rom","Gal","Act","2Co","Php","Col","1Jn","Rev"):
            if SKIP.search(c[3]): continue
            print(f"{key}.{m.group(3)}\t{c[1]}\t{c[2]}\t{c[3]}\t{c[4]}")
        else:
            # TAHOT: ref, hebrew, translit, english, strongs, grammar, ...
            if not any(t in c[4] for t in ["H"]) : continue
            print(f"{key}.{m.group(3)}\t{c[1]}\t{c[2]}\t{c[3]}\t{c[4]}")
