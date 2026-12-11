"""Builds data/kanji/: the JLPT N5–N3 kanji (by the unofficial new-JLPT levels) with meanings, readings,
example words, and stroke order.

Kanji meanings, readings, stroke counts: KANJIDIC2 (EDRDG, CC BY-SA 4.0), from davidluzgouveia/kanji-data (MIT),
which also gives the unofficial JLPT levels. Only the KANJIDIC fields are used.
Stroke order: KanjiVG © Ulrich Apel, CC BY-SA 3.0 (kanjivg.tagaini.net). data/kanji/strokes-*.json are
derived from it and stay under CC BY-SA 3.0.
Example words: the N5–N3 word lists (see build_vocab.py)."""
import json
import os
import re
import xml.etree.ElementTree as ET

from common import ROOT, problems
import jp
from build_vocab import EXT, align, words, KAN

KDATA = os.path.join(EXT, "davidluzgouveia_kanji-data", "repo", "kanji.json")
KVG = os.path.join(EXT, "kanjivg", "repo", "kanji")
NS = "{http://www.w3.org/2000/svg}"
LEVEL_NAME = {5: "N5", 4: "N4", 3: "N3"}


def kata(s):
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in s)


VOICE = dict(zip("かきくけこさしすせそたちつてとはひふへほ", "がぎぐげござじずぜぞだぢづでどばびぶべぼ"))
SEMI = dict(zip("はひふへほ", "ぱぴぷぺぽ"))


def variants(r, is_on):
    """a reading as it can sound inside a word: voiced (かわ→がわ), with ぱ-row, or cut short (がく→がっ)"""
    r = jp.hira(r)
    out = {r}
    if r and r[0] in VOICE:
        out.add(VOICE[r[0]] + r[1:])
    if r and r[0] in SEMI:
        out.add(SEMI[r[0]] + r[1:])
    for x in list(out):
        if len(x) >= 2 and x[-1] in "つちくき":
            out.add(x[:-1] + "っ")
    return out


def per_kanji(chars, reading, kd):
    """split a word's reading between its kanji, using each kanji's known readings: 政治 せいじ → 政 せい, 治 じ"""
    reading = jp.hira(reading)
    cands = []
    for c in chars:
        k = kd.get(c) or {}
        rs = set()
        for r in (k.get("readings_on") or []):
            rs |= variants(r, True)
        for r in (k.get("readings_kun") or []):
            rs |= variants(r.split(".")[0].strip("-"), False)
        cands.append(sorted(rs, key=len, reverse=True))
    def go(i, pos):
        if i == len(chars):
            return [] if pos == len(reading) else None
        for r in cands[i]:
            if r and reading.startswith(r, pos):
                rest = go(i + 1, pos + len(r))
                if rest is not None:
                    return [r] + rest
        return None
    parts = go(0, 0) if all(c in kd for c in chars) else None
    return dict(zip(chars, parts)) if parts else {}


def strokes(ch):
    """the strokes of a kanji from KanjiVG: path data in order, and where each stroke number goes"""
    path = os.path.join(KVG, "%05x.svg" % ord(ch))
    if not os.path.exists(path):
        return None
    root = ET.parse(path).getroot()
    paths = [p for p in root.iter(NS + "path") if re.search(r"-s\d+$", p.get("id", ""))]
    paths.sort(key=lambda p: int(re.search(r"-s(\d+)$", p.get("id")).group(1)))
    nums = []
    for t in root.iter(NS + "text"):
        m = re.search(r"matrix\(1 0 0 1 ([\d.]+) ([\d.]+)\)", t.get("transform", ""))
        if m and (t.text or "").strip().isdigit():
            nums.append((int(t.text), round(float(m.group(1)), 1), round(float(m.group(2)), 1)))
    nums.sort()
    return {"d": [p.get("d") for p in paths], "t": [[x, y] for _, x, y in nums]}


def run():
    kd = json.load(open(KDATA, encoding="utf-8"))
    lists = {lv: words(lv) for lv in (5, 4, 3)}
    vocab = []          # every N5–N3 word, to find example words for each kanji
    for lv in (5, 4, 3):
        for w in lists[lv]:
            mk = align(w["expr"].strip("〜"), w["rd"])
            if mk and KAN.search(w["expr"]):
                vocab.append({"w": mk, "e": w["en"].split(",")[0].split(";")[0].strip()[:40], "lv": lv, "plain": w["expr"].strip("〜")})
    out, stroke_sets, missing = [], {5: {}, 4: {}, 3: {}}, []
    for ch, v in kd.items():
        lv = v.get("jlpt_new")
        if lv not in (5, 4, 3):
            continue
        ex = [w for w in vocab if ch in w["plain"]]
        ex.sort(key=lambda w: (-w["lv"], len(w["plain"])))      # easier (N5, N4) words first: you already know them
        seen, picks = set(), []
        for w in ex:
            if w["plain"] not in seen:
                seen.add(w["plain"])
                picks.append({"w": w["w"], "e": w["e"]})
            if len(picks) >= 5:
                break
        # which readings the example words actually use: KANJIDIC also lists rare and old ones
        on_all = [r for r in v.get("readings_on") or []]
        kun_all = [r for r in v.get("readings_kun") or []]
        used = set()
        for w in ex[:12]:
            for g in jp.GROUP.finditer(w["w"]):
                if ch in g.group(1):
                    r = per_kanji(g.group(1), g.group(2), kd).get(ch)
                    if r:
                        used.add(r)
        def pick(rs, is_on):
            hits = [r for r in rs if variants(r.split(".")[0].strip("-"), is_on) & used]
            if hits:
                return hits
            return [r for r in rs if not r.startswith("-") and not r.endswith("-")][:1]   # skip prefix/suffix-only readings
        def uniq(xs):
            out = []
            for x in xs:
                if x not in out:
                    out.append(x)
            return out
        on = uniq([kata(r) for r in pick(on_all, True)])[:3]
        kun = uniq([r.strip("-").replace(".", "(") + (")" if "." in r else "") for r in pick(kun_all, False)])[:3]
        item = {"c": ch, "lv": LEVEL_NAME[lv], "m": [m[:1].lower() + m[1:] for m in (v.get("meanings") or [])][:4],
                "on": on[:4], "kun": kun[:5], "n": v.get("strokes"), "f": v.get("freq") or 9999, "w": picks}
        s = strokes(ch)
        if s:
            stroke_sets[lv][ch] = s
            if s["d"] and v.get("strokes") and len(s["d"]) != v["strokes"]:
                problems.append(("kanji", "markup", ch, f"KanjiVG has {len(s['d'])} strokes, KANJIDIC {v['strokes']}", ""))
        else:
            missing.append(ch)
        out.append(item)
    order = {"N3": 0, "N4": 1, "N5": 2}
    out.sort(key=lambda k: (order[k["lv"]], k["f"]))     # N3 first (what you're learning), most frequent first
    d = os.environ.get("KANJI_OUT") or os.path.join(ROOT, "data", "kanji")
    os.makedirs(d, exist_ok=True)
    json.dump(out, open(os.path.join(d, "kanji.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    for lv, data in stroke_sets.items():
        json.dump({"source": "KanjiVG © Ulrich Apel, CC BY-SA 3.0, kanjivg.tagaini.net. This file is derived from it and shared under the same license.", "k": data},
                  open(os.path.join(d, f"strokes-n{lv}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    if missing:
        problems.append(("kanji", "markup", "".join(missing), "no KanjiVG stroke file", ""))
    counts = {n: sum(1 for k in out if k["lv"] == n) for n in ("N3", "N4", "N5")}
    return f"kanji: {len(out)} ({counts['N3']} N3, {counts['N4']} N4, {counts['N5']} N5) · strokes for {sum(len(x) for x in stroke_sets.values())}"


if __name__ == "__main__":
    print(run())
    import report
    report.show()
