"""Corrige defeitos que a extração do PDF deixa no texto da NVI.
Uso: python3 -I ferramentas/limpar_nvi.py data/nvi-nt.json

- hífen seguido de espaço nos pronomes ("levantou- se" -> "levantou-se")
- palavras partidas no fim da linha ("co- participantes" -> "coparticipantes")
- letras espaçadas das inscrições em versalete ("O R E I" -> "O REI")
- espaço antes de vírgula ou ponto ("nicolaítas ," -> "nicolaítas,")
O script pode ser rodado mais de uma vez sem estragar nada.
"""
import sys, re, json

CLITICOS = r"(?:se|me|te|nos|vos|lhes?|l[oa]s?|n[oa]s?|[oa]s?)"
JUNTAR = {"co": "co"}  # prefixos que a NVI escreve sem hífen


def vocabulario(livros):
    voc = set()
    for b in livros:
        for ch in b["chapters"]:
            for v in ch:
                for w in re.findall(r"[A-Za-zÀ-ú]+", v["t"]):
                    voc.add(w.upper())
    return voc


# inscrições do NT que o PDF traz em versalete com letras espaçadas
INSCRICOES = {w.replace(" ", ""): w for w in [
    "ESTE É JESUS", "O REI DOS JUDEUS", "ESTE É O REI DOS JUDEUS", "JESUS NAZARENO",
    "AO DEUS DESCONHECIDO", "REI DOS REIS E SENHOR DOS SENHORES",
    "MISTÉRIO: BABILÔNIA, A GRANDE; A MÃE DAS PROSTITUTAS E DAS PRÁTICAS REPUGNANTES DA TERRA",
]}


def segmentar(s, voc):
    """Divide letras coladas em palavras; primeiro pelas inscrições conhecidas,
    senão pelo vocabulário do próprio texto, com o menor número de palavras."""
    if s in INSCRICOES:
        return INSCRICOES[s]
    best = [None] * (len(s) + 1)
    best[0] = []
    for i in range(len(s)):
        if best[i] is None:
            continue
        for j in range(i + 1, min(len(s), i + 20) + 1):
            w = s[i:j]
            if w in voc and (best[j] is None or len(best[i]) + 1 < len(best[j])):
                best[j] = best[i] + [w]
    return " ".join(best[-1]) if best[-1] else s


def limpar_texto(t, voc):
    t = re.sub(r"\b(co)- +(\w)", r"\1\2", t)
    t = re.sub(r"(\w)- +(%s\b|poderoso\b)" % CLITICOS, r"\1-\2", t)
    t = re.sub(r"(\w) +([,.;:!?])", r"\1\2", t)

    def junta(m):
        bruto = m.group(0)
        partes = re.split(r"\s*([,.])\s*", bruto.strip())
        out = ""
        for p in partes:
            if p in (",", "."):
                out += p
            elif p:
                out += (" " if out else "") + segmentar(p.replace(" ", ""), voc)
        return out + (" " if bruto.endswith(" ") and not bruto.rstrip().endswith((".", ",")) else "")

    t = re.sub(r"(?:[A-ZÀ-Ú](?=[ ,.]) ?(?:[,.] ?)?){4,}", junta, t)
    t = re.sub(r"([,.])(?=[A-ZÀ-Ú])", r"\1 ", t)
    return t


def limpar(dados):
    voc = vocabulario(dados["books"])
    n = 0
    for b in dados["books"]:
        for ch in b["chapters"]:
            for v in ch:
                novo = limpar_texto(v["t"], voc)
                if novo != v["t"]:
                    v["t"] = novo; n += 1
                for f in v.get("f", []):
                    f["t"] = re.sub(r"(\w)- +(%s\b)" % CLITICOS, r"\1-\2", f["t"])
    return n


if __name__ == "__main__":
    caminho = sys.argv[1]
    with open(caminho, encoding="utf-8") as fh:
        dados = json.load(fh)
    n = limpar(dados)
    with open(caminho, "w", encoding="utf-8") as fo:
        json.dump(dados, fo, ensure_ascii=False, separators=(",", ":"))
    print("versículos corrigidos:", n)
