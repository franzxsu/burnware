"""Builds data/vocab/ from the N3 word list: every word with its reading (as furigana markup), meaning,
part of speech, and example sentences.

Word list: Jonathan Waller's unofficial JLPT N3 list (tanos.co.uk, CC BY), as cleaned up in
jamsinclair/open-anki-jlpt-decks (MIT). There is no official list: the JLPT stopped publishing them in 2010.
Part of speech and frequency bands: JMdict (EDRDG, CC BY-SA 4.0) through jamdict. Study order: wordfreq
(Robyn Speer et al., data CC BY-SA 4.0), used only to sort the list.
Examples: content/vocab/*.txt (written for Hanasou, readings checked), else sentences from Hanasou's own
lessons that use the word.

Needs the word lists in ../../ext (see README) and: pip install jamdict jamdict-data fugashi unidic-lite 'wordfreq[mecab]'"""
import csv
import glob
import hashlib
import json
import os
import re

from common import ROOT, chk, problems
import jp

EXT = os.path.join(ROOT, "..", "..", "ext")
LISTS = os.path.join(EXT, "jamsinclair_open-anki-jlpt-decks", "repo", "src")
KAN = re.compile(r"[㐀-䶿一-鿿豈-﫿々〆ヶ]")


def align(expr, reading):
    """furigana markup for a word: each run of kanji gets the part of the reading between the kana around it"""
    parts = re.findall(r"[㐀-䶿一-鿿豈-﫿々〆ヶ]+|[^㐀-䶿一-鿿豈-﫿々〆ヶ]+", expr)
    if not any(KAN.search(p) for p in parts):
        return expr
    pat = "".join("(.+?)" if KAN.search(p) else "(" + re.escape(jp.hira(p)) + ")" for p in parts)
    m = re.fullmatch(pat, jp.hira(reading))
    if not m:
        return None
    return "".join("{%s|%s}" % (p, g) if KAN.search(p) else p for p, g in zip(parts, m.groups()))


FIX = {
    ("唯", "たった"): ("たった", "たった"),      # the list writes たった with a kanji nobody uses for it
    ("唯", "ただ"): ("ただ", "ただ"),            # 唯 (ただ, only) is the same word as ただ, which nobody writes in kanji
    ("清む", "すむ"): ("澄む", "すむ"),          # 澄む is the usual spelling (空が澄んでいる)
    ("可愛そう", "かわいそう"): ("可哀想", "かわいそう"),   # 可愛そう is a common misspelling (JMdict marks it irregular)
}

# the list gives one English line to every reading of a spelling; where the readings mean different things,
# each reading gets its own (checked against JMdict)
E_FIX = {
    ("上", "じょう"): "in terms of, -wise (法律上 = legally); on (ネット上 = online)",
    ("上", "かみ"): "upper part; upstream (川上)",
    ("上", "うわ"): "upper, outer, surface (上着 = jacket)",
    ("数", "すう"): "several, a few (数日 = a few days)",
    ("数", "かず"): "number, amount",
    ("節", "ふし"): "joint, knot; melody; point (思い当たる節 = something that rings a bell)",
    ("節", "せつ"): "occasion, time (その節は = that time); section, clause",
    ("後", "のち"): "later, afterwards (後ほど = a little later)",
    ("後", "ご"): "after, since (その後 = after that)",
}


# words that rank high in subtitles and the news but that you'll rarely need day to day: still in the deck, later
LATER = set("殺す 戦う 攻撃 軍 王 弾 武器 敵 大統領 首相 選挙 議員 逮捕 犯罪 被害 郡 州 国家 政府 隊 戦い 神 主義 宇宙 "
            "少女 少年 国民 委員 機関 局 団体 帝国 戦争 兵 王子 姫 魔法 皇帝 革命 殿 犯人 殺人 死体 死 死ぬ 撃つ 倒す".split())


def words(level):
    out = []
    for r in csv.DictReader(open(os.path.join(LISTS, f"n{level}.csv"), encoding="utf-8")):
        expr = re.split(r"[;、]", r["expression"])[0].strip().replace("～", "〜").replace(" (かん)", "")
        rd = re.split(r"[;、]", r["reading"])[0].strip().replace("～", "〜").replace(" (かん)", "")
        if rd.endswith("〜"):                      # a prefix: 来〜 (らい), as in 来月
            rd, expr = rd.rstrip("〜"), expr.rstrip("〜") + "〜"
        if rd.startswith("〜"):                    # a suffix: 〜学部 (がくぶ)
            rd = rd.lstrip("〜")
            expr = expr if expr.startswith("〜") else "〜" + expr
        bare = expr.strip("〜")
        if rd.endswith("する") and align(bare, rd) is None and align(bare, rd[:-2]):
            rd = rd[:-2]                            # 案内 listed with the reading あんないする
        expr, rd = FIX.get((expr, rd), (expr, rd))
        out.append({"expr": expr, "alt": [x.strip() for x in r["expression"].split(";")[1:]], "rd": rd, "en": r["meaning"].strip()})
    return out


POS = [("Godan verb", "verb"), ("Ichidan verb", "verb"), ("Kuru verb", "verb"), ("suru verb", "verb"), ("intransitive", "intransitive"),
       ("transitive verb", "transitive"), ("adjective (keiyoushi)", "い-adj"), ("adjectival nouns", "な-adj"), ("adverb", "adverb"),
       ("noun (common)", "noun"), ("suffix", "suffix"), ("prefix", "prefix"), ("expression", "expression"), ("interjection", "interjection"),
       ("conjunction", "conjunction"), ("counter", "counter"), ("pronoun", "pronoun"), ("pre-noun adjectival", "pre-noun")]


def jmdict(jam, expr, rd):
    """part of speech (short labels) and a frequency rank from JMdict's priority tags (lower = more common)"""
    try:
        res = jam.lookup(expr.strip("〜"))
    except Exception:
        return [], 99
    best, rank = None, 99
    for e in res.entries:
        kana = [k.text for k in e.kana_forms]
        if jp.hira(rd) not in [jp.hira(k) for k in kana] and kana:
            continue
        pri = [p for f in list(e.kanji_forms) + list(e.kana_forms) for p in (f.pri or [])]
        nf = [int(p[2:]) for p in pri if p.startswith("nf")]
        r = min(nf) if nf else (60 if any(p in ("ichi1", "news1", "spec1", "spec2") for p in pri) else 80)
        if best is None or r < rank:
            best, rank = e, r
    if best is None:
        return [], 99
    labels = []
    for p in best.senses[0].pos:
        for k, v in POS:
            if k in p and v not in labels:
                labels.append(v)
    return labels, rank


def corpus():
    """sentences from Hanasou's own lessons, with the dictionary forms of the words in them"""
    out = []
    for f in glob.glob(os.path.join(ROOT, "data", "grammar", "*.json")):
        if f.endswith("index.json"):
            continue
        for p in json.load(open(f, encoding="utf-8"))["points"]:
            out += [{"j": x["j"], "e": x["e"], "tags": x.get("tags", [])} for x in p["ex"]]
    for f in glob.glob(os.path.join(ROOT, "data", "trip", "*.json")):
        if f.endswith("index.json"):
            continue
        d = json.load(open(f, encoding="utf-8"))
        out += [{"j": x["j"], "e": x["e"], "tags": x.get("tags", [])} for k in ("say", "hear") for x in d.get(k, [])]
    for x in json.load(open(os.path.join(ROOT, "data", "speak", "quick.json"), encoding="utf-8")):
        out.append({"j": x["j"], "e": x["e"], "tags": x.get("tags", [])})
    tg = jp.tagger()
    for s in out:
        s["lem"] = {k for w in tg(jp.plain(s["j"])) for k in (w.feature.orthBase, w.feature.lemma, w.surface) if k and k != "*"}
    return out


def uses(sentence_markup, expr):
    text = jp.plain(sentence_markup)
    base = expr.strip("〜")
    if base in text:
        return True
    if len(base) >= 2 and re.match(r"[ぁ-ゖ]", base[-1]) and KAN.search(base) and base[:-1] in text:
        return True                     # an inflected verb or adjective: 動かせない, 信じて, 羨ましくて
    return any(base in (w.feature.orthBase, w.feature.lemma) for w in jp.tagger()(text))


def written():
    """example sentences written for the word list: 'word | sentence | English | tags' in content/vocab/*.txt"""
    ex = {}
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "vocab", "*.txt"))):
        for no, raw in enumerate(open(path, encoding="utf-8"), 1):
            ln = raw.strip()
            if not ln or ln.startswith("#"):
                continue
            where = f"{os.path.basename(path)}:{no}"
            parts = [p.strip() for p in ln.split(" | ")]
            if len(parts) < 3:
                problems.append((where, "markup", ln, "needs: word | sentence | English", ""))
                continue
            w, j, e = parts[:3]
            tags = parts[3].split() if len(parts) > 3 else []
            chk(j, where)
            if not uses(j, w.split("|")[0]):
                problems.append((where, "markup", ln, f"the sentence doesn't use {w}", ""))
            ex.setdefault(w, []).append({"j": j, "e": e, "r": jp.romaji(j), **({"tags": tags} if tags else {})})
    return ex


def run():
    from jamdict import Jamdict
    jam = Jamdict()
    n3 = words(3)
    mine, lessons = written(), corpus()
    from collections import Counter
    spellings = Counter(w["expr"] for w in n3)
    placed, written_ids = set(), set()
    kd = json.load(open(os.path.join(EXT, "davidluzgouveia_kanji-data", "repo", "kanji.json"), encoding="utf-8"))
    studied = {c for c, v in kd.items() if v.get("jlpt_new") in (5, 4, 3)}
    out, ex, seen = [], {}, set()
    for i, w in enumerate(n3):
        key = w["expr"] + "|" + w["rd"]
        if key in seen:
            continue
        seen.add(key)
        mk = align(w["expr"].strip("〜"), w["rd"])
        if mk is None:
            problems.append(("n3.csv", "markup", key, "reading doesn't fit the word", ""))
            continue
        mk = ("〜" if w["expr"].startswith("〜") else "") + mk + ("〜" if w["expr"].endswith("〜") else "")
        pos, rank = jmdict(jam, w["expr"], w["rd"])
        if rank == 99 and "〜" not in w["expr"]:
            problems.append(("n3.csv", "reading", w["expr"], w["rd"] + " — not found together in JMdict", mk))
        wid = "v" + hashlib.sha1(key.encode("utf-8")).hexdigest()[:7]
        # kanji chips only for kanji that have their own page in the app (N5–N3)
        kj = [c for c in sorted(set(KAN.findall(w["expr"])), key=w["expr"].index) if c in studied]
        item = {"id": wid, "w": mk, "k": jp.hira(w["rd"]), "e": E_FIX.get((w["expr"], w["rd"]), w["en"]), "pos": pos, "f": rank, "kj": kj}
        if w["alt"]:
            item["alt"] = w["alt"]
        # a sentence written for a spelling with more than one reading (上 じょう / かみ / うわ) goes only to the
        # reading it uses: an explicit "上|うわ" key, or the word's own {kanji|reading} found in the sentence
        exs = mine.get(w["expr"] + "|" + w["rd"])
        if exs is None:
            generic = mine.get(w["expr"], [])
            if spellings[w["expr"]] > 1:
                groups = jp.GROUP.findall(mk)
                exs = [x for x in generic if groups and all("{%s|%s}" % g in x["j"] for g in groups)]
            else:
                exs = generic
        for x in exs:
            placed.add(id(x))
        if exs:
            written_ids.add(wid)
        exs = exs[:3]
        if len(exs) < 2:
            base = w["expr"].strip("〜")
            groups = jp.GROUP.findall(mk)        # the word's kanji must be read the same way in the sentence
            found = sorted((s for s in lessons if (base in s["lem"] or (len(base) > 1 and base in jp.plain(s["j"])))
                            and all("{%s|%s}" % g in s["j"] for g in groups)), key=lambda s: len(jp.plain(s["j"])))
            exs += [{"j": s["j"], "e": s["e"], "r": jp.romaji(s["j"]), **({"tags": s["tags"]} if s["tags"] else {})} for s in found[:2 - len(exs)]]
        if exs:
            ex[wid] = exs
        item["n"] = i
        out.append(item)
    for k, xs in mine.items():
        for x in xs:
            if id(x) not in placed:
                problems.append(("content/vocab", "markup", k, "this sentence went to no word: for a spelling with two readings, write the key as word|reading", x["j"]))
    # study order: the most common words first. wordfreq (subtitles, web, social media, Wikipedia) counts
    # inflected verbs and adjectives as separate forms, so their dictionary forms get a fair boost.
    from wordfreq import zipf_frequency
    # The counts are by spelling, so a word that shares its spelling with a commoner word (上 かみ vs うえ,
    # より "twist" vs the particle より) borrows that word's count: if UniDic reads the spelling differently,
    # or JMdict knows no part of speech for it, it moves down.
    for x in out:
        text = jp.plain(x["w"]).strip("〜")
        z = zipf_frequency(text, "ja")
        if "verb" in x["pos"] or "い-adj" in x["pos"]:
            z += 0.7
        usual = "".join(t[2] or t[5] for t in jp.tokens(text))
        if jp.hira(usual) != x["k"] or not x["pos"]:
            z -= 1.5
        if len(text) == 1 and not KAN.search(text):
            z -= 4                                  # と: a particle, not a word to drill
        if text in LATER:
            z -= 1.2                                # common in news and anime, rarer in your own day
        x["z"] = round(z, 2)
    out.sort(key=lambda x: (-x["z"], x["f"], x["n"]))
    for x in out:
        del x["n"], x["z"]
    d = os.environ.get("VOCAB_OUT") or os.path.join(ROOT, "data", "vocab")
    os.makedirs(d, exist_ok=True)
    json.dump(out, open(os.path.join(d, "words.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    json.dump(ex, open(os.path.join(d, "ex.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    n_mine = len(written_ids)
    return f"vocab: {len(out)} N3 words · {len(ex)} with examples ({n_mine} written for the list)"


if __name__ == "__main__":
    print(run())
    import report
    report.show()
