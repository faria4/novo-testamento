"""Parse the NVI New Testament PDF into structured JSON.
Usage: python3 -I parse_nvi.py <pdf> <outdir>
Output: <outdir>/nvi-nt.json  {id,name,abbr,books:[{id,name,abbr,chapters:[[verse,...]]}]}
verse: v (number), t (text; \n = poetry line break, \n\n = stanza, \u0001 = footnote marker),
       h (section heading before verse), r (parallel refs), p (new paragraph), q (poetry), f (footnotes)
"""
import sys, re, json, os, warnings
warnings.filterwarnings("ignore")
import fitz

BOOKS = [
 ("MAT","Mateus","Mt"),("MRK","Marcos","Mc"),("LUK","Lucas","Lc"),("JHN","João","Jo"),
 ("ACT","Atos","At"),("ROM","Romanos","Rm"),("1CO","1 Coríntios","1Co"),("2CO","2 Coríntios","2Co"),
 ("GAL","Gálatas","Gl"),("EPH","Efésios","Ef"),("PHP","Filipenses","Fp"),("COL","Colossenses","Cl"),
 ("1TH","1 Tessalonicenses","1Ts"),("2TH","2 Tessalonicenses","2Ts"),("1TI","1 Timóteo","1Tm"),
 ("2TI","2 Timóteo","2Tm"),("TIT","Tito","Tt"),("PHM","Filemom","Fm"),("HEB","Hebreus","Hb"),
 ("JAS","Tiago","Tg"),("1PE","1 Pedro","1Pe"),("2PE","2 Pedro","2Pe"),("1JN","1 João","1Jo"),
 ("2JN","2 João","2Jo"),("3JN","3 João","3Jo"),("JUD","Judas","Jd"),("REV","Apocalipse","Ap"),
]

pdf, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
doc = fitz.open(pdf)

def sz(s): return round(s["size"], 1)
def is_marker(s): return sz(s) <= 8.0 and "Bold" not in s["font"] and re.fullmatch(r"[a-z]{1,2}", s["text"].strip() or "_")
def is_vnum(s): return sz(s) == 6.5 and "Bold" in s["font"] and re.fullmatch(r"\s*\d+\s*", s["text"])

# ---------- pass 1: per-page footnotes + visual lines ----------
pages = []
for pno, page in enumerate(doc):
    raw = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            if l["spans"]: raw.append(l["spans"])
    sep_y = 9999
    for sp in raw:
        for s in sp:
            if len(s["text"]) > 20 and not s["text"].strip():
                sep_y = min(sep_y, s["bbox"][1])
    foot = {}; cur = None
    for sp in raw:
        for s in sp:
            y = s["bbox"][1]
            if y <= sep_y + 1 or y > 738: continue
            t = s["text"]
            if sz(s) == 5.0 and re.fullmatch(r"[a-z]{1,2}", t.strip()):
                cur = {"ref": "", "t": ""}; foot[t.strip()] = cur; continue
            if cur is None: continue
            if sz(s) == 8.0 and "Bold" in s["font"] and not cur["ref"] and re.fullmatch(r"\s*\d+\.\d+\S*\s*", t):
                cur["ref"] = t.strip(); continue
            cur["t"] += ("<i>" + t + "</i>") if ("Italic" in s["font"] and t.strip()) else t
        if cur is not None: cur["t"] += " "
    for k in foot:
        tt = re.sub(r"\s+", " ", foot[k]["t"]).strip()
        foot[k]["t"] = tt.replace("</i> <i>", " ").replace("</i><i>", "")
    vlines = []
    for sp in raw:
        y0 = sp[0]["bbox"][1]
        if y0 > sep_y - 1 or y0 > 738: continue
        txt_spans = [s for s in sp if s["text"].strip()]
        if not txt_spans:
            vlines.append({"blank": True, "spans": sp}); continue
        main = [s for s in txt_spans if not is_marker(s) and not is_vnum(s)]
        if vlines and not vlines[-1].get("blank"):
            prev = vlines[-1]
            if all(is_marker(s) for s in txt_spans):
                prev["spans"].extend(sp); continue
            if main and prev.get("base") is not None and abs(main[0]["bbox"][3] - prev["base"]) < 3.5 and sz(main[0]) >= 9.5:
                prev["spans"].extend(sp); continue
        base = main[0]["bbox"][3] if main else None
        vlines.append({"spans": list(sp), "base": base})
    for vl in vlines:
        if not vl.get("blank"):
            vl["spans"].sort(key=lambda s: s["bbox"][0])
            f = next(s for s in vl["spans"] if s["text"].strip())
            vl["x0"] = f["bbox"][0]; vl["first"] = f
    pages.append({"foot": foot, "vlines": vlines})

# ---------- pass 2: build structure ----------
books = []; book = chap = verse = None
pending_heading = None; pending_para = True
in_block = False
issues = []

def ensure_chap():
    global chap
    if chap is None:
        chap = []; book["chapters"].append(chap)

def new_verse(n, poetry):
    global verse, pending_heading, pending_para
    ensure_chap()
    verse = {"v": n, "t": ""}
    if pending_heading:
        verse["h"] = pending_heading["h"].strip()
        if pending_heading.get("r"): verse["r"] = pending_heading["r"].strip()
        pending_heading = None; pending_para = True
    if pending_para: verse["p"] = 1
    if poetry: verse["q"] = 1
    verse["_start"] = "poetry" if poetry else "prose"
    pending_para = False
    chap.append(verse)

def body_line(vl):
    if vl is None or vl.get("blank"): return False
    return sz(vl["first"]) in (10.0, 12.0, 6.5)

prev_kind = None
for pno, pg in enumerate(pages):
    vls = pg["vlines"]
    for i, vl in enumerate(vls):
        if vl.get("blank"):
            if any(sz(s) == 6.0 for s in vl["spans"]):
                if verse is not None and verse["t"].strip() and prev_kind == "poetry":
                    verse["t"] = verse["t"].rstrip() + "\n\n"
                in_block = True
                prev_kind = "blank"
            continue
        f = vl["first"]; fsz = sz(f); bold = "Bold" in f["font"]
        if fsz >= 19:
            bid, bname, babbr = BOOKS[len(books)]
            book = {"id": bid, "name": bname, "abbr": babbr, "chapters": []}
            books.append(book); chap = None; verse = None; in_block = False; prev_kind = None
            continue
        if fsz == 11.0 and bold and f["text"].strip().startswith("Capítulo"):
            chap = []; book["chapters"].append(chap); verse = None; pending_para = True; in_block = False; prev_kind = None
            continue
        if fsz == 9.0 and bold:
            txt = "".join(s["text"] for s in vl["spans"]).strip()
            if pending_heading and prev_kind == "heading" and not pending_heading.get("r"):
                pending_heading["h"] += " " + txt
            else:
                pending_heading = {"h": txt}
            prev_kind = "heading"; in_block = False
            continue
        if fsz == 9.0 and "Italic" in f["font"] and pending_heading is not None:
            pending_heading["r"] = (pending_heading.get("r", "") + " " + "".join(s["text"] for s in vl["spans"])).strip()
            prev_kind = "heading"
            continue
        nxt = vls[i+1] if i + 1 < len(vls) else None
        if nxt is None and pno + 1 < len(pages) and pages[pno+1]["vlines"]:
            nxt = pages[pno+1]["vlines"][0]
        x0 = vl["x0"]
        next_is_cont = nxt is not None and body_line(nxt) and nxt["x0"] < 96
        if x0 < 96:
            poetry = prev_kind == "poetry" and in_block  # wrapped long poetry line
            if not poetry: in_block = False
        else:
            poetry = in_block and not next_is_cont
            # a prose paragraph always opens with its verse number at x~103 (poetry numbers sit at ~100 or ~111)
            if is_vnum(f) and 102 <= x0 <= 104.5:
                poetry = False
        if verse is not None and verse["t"]:
            if poetry and prev_kind in ("prose", "blank") and x0 >= 96 and not any(is_vnum(s) for s in vl["spans"][:1]):
                verse["t"] = verse["t"].rstrip() + "\n\n"
                if verse.get("_start") == "prose" and "\n" not in verse["t"].rstrip("\n"):
                    verse["pi"] = 1
            elif poetry and prev_kind == "poetry" and x0 >= 96:
                verse["t"] = verse["t"].rstrip(" ") + "\n"
            elif not verse["t"].endswith((" ", "\n")):
                verse["t"] += " "
        if not poetry and prev_kind in ("poetry", "blank") and x0 >= 96:
            pending_para = True
        for s in vl["spans"]:
            t = s["text"]
            if is_vnum(s):
                if verse is not None and verse["t"] and not verse["t"].endswith((" ", "\n")): verse["t"] += " "
                new_verse(int(t), poetry); continue
            if is_marker(s):
                m = t.strip()
                if verse is None: issues.append(("marker no verse", pno, m)); continue
                cv = f"{len(book['chapters'])}.{verse['v']}"
                ok = lambda fx: fx is not None and (fx["ref"] == cv or fx["ref"].startswith(cv + "-") or fx["ref"].startswith(cv + ","))
                fn = pg["foot"].get(m)
                if not ok(fn):
                    for pp in (pno + 1, pno - 1):
                        if 0 <= pp < len(pages):
                            for f2 in pages[pp]["foot"].values():
                                if ok(f2): fn = f2
                if fn is None:
                    issues.append(("footnote missing", pno, m, book["abbr"], len(book["chapters"]), verse["v"])); continue
                verse.setdefault("f", []).append({"ref": fn["ref"], "t": fn["t"]})
                verse["t"] = verse["t"].rstrip("\n") + "\u0001"; continue
            if not t.strip() and sz(s) == 6.0: continue
            if verse is None:
                if t.strip(): issues.append(("orphan", pno, t[:50]))
                continue
            if poetry: verse["q"] = 1
            verse["t"] += ("<i>" + t + "</i>") if ("Italic" in s["font"] and t.strip()) else t
        prev_kind = "poetry" if poetry else "prose"

tot = 0
for b in books:
    for ci, ch in enumerate(b["chapters"]):
        for v in ch:
            t = v["t"].replace("</i><i>", "").replace("</i> <i>", " ")
            t = re.sub(r"[ \t]+", " ", t)
            t = re.sub(r" *\n *", "\n", t)
            t = re.sub(r"\n{3,}", "\n\n", t).strip()
            t = re.sub(r" +\u0001", "\u0001", t)
            if not v.get("q"): t = re.sub(r"\s*\n+\s*", " ", t)
            v["t"] = t; tot += 1
            v.pop("_start", None)
            if v.get("pi") and not v.get("q"): v.pop("pi")
        nums = [v["v"] for v in ch]
        if nums != list(range(1, len(nums) + 1)):
            issues.append(("seq", b["abbr"], ci + 1, nums[:3]))
out = {"id": "nvi", "name": "Nova Versão Internacional", "abbr": "NVI", "books": books}
with open(os.path.join(outdir, "nvi-nt.json"), "w", encoding="utf-8") as fo:
    json.dump(out, fo, ensure_ascii=False, separators=(",", ":"))
print("books", len(books), "verses", tot, "chapters", sum(len(b["chapters"]) for b in books),
      "poetry", sum(1 for b in books for c in b["chapters"] for v in c if v.get("q")),
      "headings", sum(1 for b in books for c in b["chapters"] for v in c if v.get("h")),
      "footnotes", sum(len(v.get("f", [])) for b in books for c in b["chapters"] for v in c))
for i in issues[:40]: print(i)
print("issues", len(issues))
