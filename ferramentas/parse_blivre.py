"""Parse Bíblia Livre (USFX from seven1m/open-bibles) NT into the same JSON shape as the NVI.
Usage: python3 -I parse_blivre.py <usfx.xml> <out.json>
"""
import sys, re, json
import xml.etree.ElementTree as ET

NT = ["MAT","MRK","LUK","JHN","ACT","ROM","1CO","2CO","GAL","EPH","PHP","COL","1TH","2TH","1TI","2TI","TIT","PHM","HEB","JAS","1PE","2PE","1JN","2JN","3JN","JUD","REV"]
NAMES = {"MAT":("Mateus","Mt"),"MRK":("Marcos","Mc"),"LUK":("Lucas","Lc"),"JHN":("João","Jo"),"ACT":("Atos","At"),"ROM":("Romanos","Rm"),"1CO":("1 Coríntios","1Co"),"2CO":("2 Coríntios","2Co"),"GAL":("Gálatas","Gl"),"EPH":("Efésios","Ef"),"PHP":("Filipenses","Fp"),"COL":("Colossenses","Cl"),"1TH":("1 Tessalonicenses","1Ts"),"2TH":("2 Tessalonicenses","2Ts"),"1TI":("1 Timóteo","1Tm"),"2TI":("2 Timóteo","2Tm"),"TIT":("Tito","Tt"),"PHM":("Filemom","Fm"),"HEB":("Hebreus","Hb"),"JAS":("Tiago","Tg"),"1PE":("1 Pedro","1Pe"),"2PE":("2 Pedro","2Pe"),"1JN":("1 João","1Jo"),"2JN":("2 João","2Jo"),"3JN":("3 João","3Jo"),"JUD":("Judas","Jd"),"REV":("Apocalipse","Ap")}

src, out = sys.argv[1], sys.argv[2]
root = ET.parse(src).getroot()
books = []
for bk in root.findall("book"):
    bid = bk.get("id")
    if bid not in NT: continue
    name, abbr = NAMES[bid]
    b = {"id": bid, "name": name, "abbr": abbr, "chapters": []}
    state = {"chap": None, "verse": None, "para": True}

    def emit(text):
        if state["verse"] is not None and text:
            state["verse"]["t"] += text

    def walk(el, in_add=False):
        for node in el:
            tag = node.tag
            if tag == "c":
                state["chap"] = []; b["chapters"].append(state["chap"]); state["verse"] = None; state["para"] = True
            elif tag == "v":
                v = {"v": int(re.match(r"\d+", node.get("id")).group()), "t": ""}
                if state["para"]: v["p"] = 1; state["para"] = False
                state["chap"].append(v); state["verse"] = v
            elif tag == "ve":
                pass
            elif tag == "p":
                if node.get("style") in ("mt", "mt1", "h"):
                    pass
                else:
                    state["para"] = True
                    emit(node.text or "")
                    walk(node)
            elif tag == "f":
                ft = "".join(node.itertext()).strip()
                ft = re.sub(r"^\S+\s+", "", ft) if re.match(r"^\d+[:.]\d+", ft) else ft
                if state["verse"] is not None:
                    state["verse"].setdefault("f", []).append({"t": ft})
                    state["verse"]["t"] += "\u0001"
            elif tag == "rq":
                ft = re.sub(r"\s+", " ", "".join(node.itertext())).strip()
                if state["verse"] is not None and ft:
                    state["verse"]["t"] = state["verse"]["t"].rstrip()
                    state["verse"].setdefault("f", []).append({"t": ft})
                    state["verse"]["t"] += "\u0001"
            elif tag == "add":
                emit("<i>" + "".join(node.itertext()) + "</i>")
            elif tag in ("id", "ide", "h", "toc", "d"):
                pass
            else:
                emit(node.text or ""); walk(node)
            if tag not in ("id", "ide", "h", "toc"):
                emit(node.tail or "")
    walk(bk)
    for ch in b["chapters"]:
        for v in ch:
            t = re.sub(r"\s+", " ", v["t"]).strip()
            t = re.sub(r" +\u0001", "\u0001", t).replace("</i> <i>", " ")
            v["t"] = t
    books.append(b)
res = {"id": "blivre", "name": "Bíblia Livre", "abbr": "BLIVRE",
       "credit": "Bíblia Livre (BLIVRE), Copyright © Diego Santos, Mario Sérgio e Marco Teles — Licença Creative Commons Atribuição 4.0 Brasil. Reprodução permitida desde que devidamente mencionados fonte e autores.",
       "books": books}
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(books), sum(len(b["chapters"]) for b in books), sum(len(c) for b in books for c in b["chapters"]))
m = books[0]["chapters"][4]
print(m[2], m[38], books[0]["chapters"][0][0], sep="\n")
