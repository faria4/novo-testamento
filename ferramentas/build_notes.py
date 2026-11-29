"""Convert notes-src/*.txt into site/data/notas/<BOOK>.json.

Source format (one block per note, blocks separated by a line starting with '@'):
@ 5.38-42 | Título da explicação | tag1, tag2
S: significado (pode ter vários parágrafos; linhas seguintes continuam o campo)
A: aplicação
E: exemplo (opcional)
F: Nome da fonte | https://url
"""
import sys, os, re, json, glob

src_dir, out_dir = sys.argv[1], sys.argv[2]
os.makedirs(out_dir, exist_ok=True)
FIELDS = {"S": "s", "A": "a", "E": "e"}
TAGS = {"parabola", "ensino", "dificil", "doutrina", "profecia", "contexto"}
total = 0; problems = []
GQ = {}
gq_path = os.path.join(src_dir, "_gotquestions.txt")
if os.path.exists(gq_path):
    for line in open(gq_path, encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("#"): continue
        b, ref, slug = line.split()
        c, vv = ref.split(".")
        a, _, z = vv.partition("-")
        GQ.setdefault(b, []).append((int(c), int(a), int(z or a), slug))
def human(slug):
    t = slug.replace("-", " ")
    return t[:1].upper() + t[1:]
BYBOOK = {}
for path in sorted(glob.glob(os.path.join(src_dir, "[A-Z0-9]*.txt"))):
    BYBOOK.setdefault(os.path.basename(path)[:3], []).append(path)
for book, paths in BYBOOK.items():
    notes = []; cur = None; field = None
    lines = [l for pth in paths for l in open(pth, encoding="utf-8")]
    for raw in lines:
        line = raw.rstrip("\n")
        if line.startswith("@"):
            parts = [p.strip() for p in line[1:].split("|")]
            ref = parts[0]
            if not re.fullmatch(r"\d+\.\d+(-\d+)?", ref): problems.append((book, "ref", ref))
            tags = [t.strip() for t in parts[2].split(",")] if len(parts) > 2 and parts[2] else []
            for t in tags:
                if t not in TAGS: problems.append((book, ref, "tag", t))
            cur = {"ref": ref, "t": parts[1] if len(parts) > 1 else "", "tags": tags, "s": "", "src": []}
            notes.append(cur); field = None; continue
        if cur is None: continue
        m = re.match(r"^([SAEF]):\s?(.*)$", line)
        if m:
            k, val = m.group(1), m.group(2)
            if k == "F":
                nm, _, url = val.partition("|")
                cur["src"].append([nm.strip(), url.strip()]); field = None
            else:
                field = FIELDS[k]; cur[field] = (cur.get(field, "") + ("\n\n" if cur.get(field) else "") + val).strip()
            continue
        if field and line.strip():
            cur[field] += ("\n\n" if raw.startswith("  ") is False and cur[field] else " ") + line.strip()
        elif field and not line.strip():
            pass
    for n in notes:
        c, vv = n["ref"].split(".")
        a, _, z = vv.partition("-"); c, a = int(c), int(a); z = int(z or a)
        seen = {u for _, u in n["src"]}
        for (gc, ga, gz, slug) in GQ.get(book, []):
            if gc == c and ga <= z and gz >= a:
                url = f"https://www.gotquestions.org/Portugues/{slug}.html"
                if url not in seen:
                    n["src"].append([f"GotQuestions (em português): {human(slug)}", url]); seen.add(url)
        if not n["s"]: problems.append((book, n["ref"], "sem significado"))
        if not n["src"]: del n["src"]
        if not n["tags"]: del n["tags"]
    def key(n):
        c, v = n["ref"].split(".")
        return (int(c), int(v.split("-")[0]))
    notes.sort(key=key)
    json.dump(notes, open(os.path.join(out_dir, book + ".json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    total += len(notes)
    print(book, len(notes))
print("total", total)
for p in problems: print("PROBLEM", p)
