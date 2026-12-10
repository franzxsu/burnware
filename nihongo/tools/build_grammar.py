"""Builds data/grammar/ from content/grammar/*.txt: the N3 grammar points, their examples and quiz material.

A point:            == id | pattern
  mean:             one line of English
  form:             how it attaches (one per line, markup allowed)
  use:              everyday | written | polite | both
  level:            optional, default N3
  explain:          a paragraph of English (Japanese in markup allowed); repeat for more
  compare:          pattern | how it differs
  ex:               sentence | English | tags   — [[answer]] marks the grammar part;
                    [[answer/wrong1/wrong2/wrong3]] also makes a fill-in question
Every reading is checked (tools/jp.py). Each example is also cut into pieces (bunsetsu, plus the [[answer]])
for the word-order quiz."""
import glob
import json
import os
import re

from common import ROOT, chk, problems
import jp

ANS = re.compile(r"\[\[(.+?)\]\]")
INDEP = {"名詞", "代名詞", "動詞", "形容詞", "形状詞", "副詞", "連体詞", "接続詞", "感動詞", "接頭辞"}


def unit_edges(m):
    """plain-text position -> markup position, at every edge where the text may be cut without splitting a {kanji|reading} group"""
    edges, p, i = {0: 0}, 0, 0
    for g in jp.GROUP.finditer(m):
        while i < g.start():
            i += 1
            p += 1
            edges[p] = i
        p += len(g.group(1))
        i = g.end()
        edges[p] = i
    while i < len(m):
        i += 1
        p += 1
        edges[p] = i
    return edges


def pieces(m, a0, a1):
    """cut a sentence into word-order pieces (bunsetsu): a new piece starts at each content word, while particles,
    endings and helper verbs stay with the word before. The [[answer]] is never cut, and is its own piece unless it
    hangs straight off a verb (使わ+ずに stays 使わずに). Pieces that are only particles or punctuation join the one before."""
    text = jp.plain(m)
    toks = jp.tokens(text)
    starts, prev = set(), None
    for t in toks:
        s, p1, p2, surf, lemma, p3 = t[0], t[3], t[4], t[5], t[6], t[7]
        new = p1 in INDEP
        if new and prev is not None:
            q1, q2, qsurf, q3 = prev[3], prev[4], prev[5], prev[7]
            after_te = q1 == "助詞" and qsurf in ("て", "で")
            if q1 == "接頭辞":
                new = False
            elif p1 == "名詞" and q1 == "名詞" and p2 != "固有名詞" and "副詞可能" not in (p3, q3):
                new = False                      # compound nouns: コンビニ弁当
            elif p1 == "動詞" and p2 == "非自立可能" and (q1 == "動詞" or after_te):
                new = False                      # 食べている, 読みかける
            elif p1 == "形容詞" and p2 == "非自立可能" and (q1 in ("動詞", "形容詞", "助動詞") or after_te):
                new = False                      # よくない, 食べたくない, 書いてほしい
            elif p1 == "動詞" and lemma in ("為る", "致す") and q1 == "名詞":
                new = False                      # 勉強する, ご説明いたします
            elif p1 == "動詞" and lemma == "言う" and q1 == "助詞" and qsurf in ("と", "って"):
                new = False                      # という, といって
            elif p1 == "形状詞" and p2 == "助動詞語幹":
                new = False                      # ありそうな, 読めるように
        if new:
            starts.add(s)
        prev = t
    tok_start = {t[0]: t for t in toks}
    before = {t[1]: t for t in toks}
    stem = lambda t: t[3] in ("動詞", "形容詞", "助動詞") and str(t[8]).startswith(("連用形", "未然形", "仮定形", "語幹"))
    if a0 in tok_start and tok_start[a0][3] != "接尾辞" and not (a0 in before and stem(before[a0])):
        starts.add(a0)
    if a1 in tok_start:
        starts.add(a1)
    starts = {x for x in starts if not (a0 < x < a1)}
    edges = unit_edges(m)
    cuts = sorted(x for x in starts | {0, len(text)} if x in edges)
    spans = [[a, b] for a, b in zip(cuts, cuts[1:]) if b > a]
    light = lambda a, b: all(t[3] in ("助詞", "補助記号") for t in toks if a <= t[0] < b)
    merged = []
    for a, b in spans:
        if merged and light(a, b):
            merged[-1][1] = b
        else:
            merged.append([a, b])
    out = [m[edges[a]:edges[b]] for a, b in merged]
    ai = next((i for i, (a, b) in enumerate(merged) if a <= a0 < b), None)
    if ai is None or "".join(out) != m:
        return None, None
    return out, ai


def example(text, where):
    parts = [p.strip() for p in text.split(" | ")]
    raw, en = parts[0], parts[1] if len(parts) > 1 else ""
    tags = (parts[2] if len(parts) > 2 else "").split()
    found = ANS.findall(raw)
    if len(found) != 1:
        problems.append((where, "markup", raw, "each example needs exactly one [[...]]", ""))
        return None
    opts = [o.strip() for o in found[0].split("/")]
    mt = ANS.search(raw)
    pre, post, ans = raw[:mt.start()], raw[mt.end():], opts[0]
    j = pre + ans + post
    chk(j, where)
    for o in opts[1:]:
        chk(pre + o + post, where)      # wrong answers are checked inside the sentence, where their reading is clear
    x = {"id": jp.sid("g", j), "j": j, "pre": pre, "ans": ans, "post": post, "e": en, "r": jp.romaji(j)}
    if tags:
        x["tags"] = tags
    if len(opts) >= 3:
        x["opts"] = opts[1:]
    a0 = len(jp.plain(pre))
    ch, ai = pieces(j, a0, a0 + len(jp.plain(ans)))
    if ch and len(ch) >= 3:
        x["ch"], x["ai"] = ch, ai
    return x


def parse(path):
    name = os.path.basename(path)
    head, points, cur = {}, [], None
    for no, rawline in enumerate(open(path, encoding="utf-8"), 1):
        ln = rawline.strip()
        where = f"{name}:{no}"
        if not ln:
            continue
        if ln.startswith("# ") and cur is None and ":" in ln:
            k, v = ln[2:].split(":", 1)
            head[k.strip()] = v.strip()
            continue
        if ln.startswith("=="):
            pid, pat = [x.strip() for x in ln[2:].split("|", 1)]
            chk(pat, where)
            cur = {"id": pid, "p": pat, "m": "", "form": [], "use": "everyday", "level": "N3", "explain": [], "compare": [], "ex": []}
            points.append(cur)
            continue
        if ":" not in ln or cur is None:
            problems.append((where, "markup", ln, "line not understood", ""))
            continue
        k, v = ln.split(":", 1)
        k, v = k.strip(), v.strip()
        if k == "mean":
            if "{" in v or "[[" in v:
                problems.append((where, "markup", v, "meanings are shown as plain text: write kana, not {kanji|reading}", ""))
            cur["m"] = v
        elif k == "form":
            cur["form"].append(chk(v, where))
        elif k == "use":
            cur["use"] = v
        elif k == "level":
            cur["level"] = v
        elif k == "explain":
            cur["explain"].append(chk(v, where))
        elif k == "compare":
            a, b = [x.strip() for x in v.split(" | ", 1)]
            cur["compare"].append({"p": chk(a, where), "t": chk(b, where)})
        elif k == "ex":
            x = example(v, where)
            if x:
                cur["ex"].append(x)
        else:
            problems.append((where, "markup", ln, f"unknown field {k}", ""))
    return {"id": head["id"], "title": head.get("title", ""), "jp": chk(head.get("jp", ""), name), "about": head.get("about", ""), "points": points}


def run():
    out_dir = os.path.join(ROOT, "data", "grammar")
    os.makedirs(out_dir, exist_ok=True)
    groups, ids, n_ex, n_fill, n_order = [], set(), 0, 0, 0
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "grammar", "*.txt"))):
        g = parse(path)
        for p in g["points"]:
            if p["id"] in ids:
                problems.append((g["id"], "markup", p["id"], "the same id twice", ""))
            ids.add(p["id"])
            if not p["m"] or not p["ex"]:
                problems.append((g["id"], "markup", p["id"], "needs a meaning and examples", ""))
            n_ex += len(p["ex"])
            n_fill += sum(1 for x in p["ex"] if "opts" in x)
            n_order += sum(1 for x in p["ex"] if "ch" in x)
        with open(os.path.join(out_dir, g["id"] + ".json"), "w", encoding="utf-8") as f:
            json.dump(g, f, ensure_ascii=False, separators=(",", ":"))
        groups.append({"id": g["id"], "title": g["title"], "jp": g["jp"], "about": g["about"],
                       "points": [{"id": p["id"], "p": p["p"], "m": p["m"], "use": p["use"], "level": p["level"]} for p in g["points"]]})
    for old in glob.glob(os.path.join(out_dir, "*.json")):
        if os.path.basename(old)[:-5] not in {g["id"] for g in groups} | {"index"}:
            os.remove(old)
    with open(os.path.join(out_dir, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"groups": groups}, f, ensure_ascii=False, separators=(",", ":"))
    return f"grammar: {len(ids)} points in {len(groups)} groups · {n_ex} examples · {n_fill} fill-in · {n_order} word-order"


if __name__ == "__main__":
    print(run())
    import report
    report.show()
