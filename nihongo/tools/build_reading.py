"""Reading passages: content/reading/*.txt → data/reading/index.json and data/reading/<id>.json

Each passage is cut into words with UniDic (fugashi). Every word you can tap carries its dictionary form, its
reading and a short English meaning from JMdict, plus the id of its N3 word card when the word is on the list.
Words that JMdict has as one entry (健康診断, 飛び出す) stay together. Spoken short forms (〜てる, 〜ちゃう, 〜とく…)
link to their grammar point. Every reading is checked like the lessons, and the romaji in the explanations is
compared with the Japanese it explains.

File format (one passage after another):
    ## id | type | Japanese title | English title
    level: N4 or N3
    about: one line in English
    who: name g, name g        (chats only; the first name is "you", shown on the right; g = m or f)
    text lines                 (chats: "name: text"; a blank line starts a new paragraph)
    q: question | right answer | wrong | wrong | wrong
    why: English, with romaji after any Japanese it quotes
"""
import glob
import json
import os
import re
from functools import lru_cache

from common import ROOT, chk, problems
import jp
from build_vocab import align

TYPES = ["line", "notice", "email", "memo", "sign", "essay", "ad"]
TAP = {"名詞", "代名詞", "形状詞", "連体詞", "副詞", "接続詞", "感動詞", "動詞", "形容詞"}
JOIN = TAP | {"接頭辞", "接尾辞"}
# spoken short forms → grammar point ids (content/grammar/00-spoken.txt); keyed by UniDic's dictionary form
GRAMMAR = {"てる": "teru", "ちゃう": "chau", "じゃう": "chau", "とく": "toku", "どく": "toku", "じゃん": "jan", "っけ": "kke"}
POS = [("verb", "verb"), ("adj-i", "い-adj"), ("adj-na", "な-adj"), ("adv", "adverb"), ("n", "noun"), ("int", "interjection"),
       ("conj", "conjunction"), ("pn", "pronoun"), ("exp", "expression")]
# set phrases glossed as a whole (UniDic cuts some of them up oddly: おかけして → おか + けして)
PHRASES = {
    "申し訳ございません": ("{申|もう}し{訳|わけ}ございません", "I'm very sorry (very polite)"),
    "申し訳ありません": ("{申|もう}し{訳|わけ}ありません", "I'm sorry (polite)"),
    "よろしくお願いいたします": ("よろしくお{願|ねが}いいたします", "please; thank you in advance (very polite)"),
    "よろしくお願いします": ("よろしくお{願|ねが}いします", "please; thank you in advance (polite)"),
    "お願いいたします": ("お{願|ねが}いいたします", "please (very polite)"),
    "お願いします": ("お{願|ねが}いします", "please (polite)"),
    "お疲れさまです": ("お{疲|つか}れさまです", "thanks for your hard work: the everyday greeting between coworkers"),
    "お疲れさま": ("お{疲|つか}れさま", "thanks for your hard work: a greeting between coworkers"),
    "お疲れ": ("お{疲|つか}れ", "hey, good work today (casual greeting between coworkers)"),
    "お世話になっております": ("お{世話|せわ}になっております", "thank you for your continued support: the standard opening of a work email"),
    "お世話になった": ("お{世話|せわ}になる", "to be looked after by someone; to owe someone"),
    "ご迷惑をおかけして": ("ご{迷惑|めいわく}をおかけする", "to cause someone trouble (polite apology)"),
    "ご迷惑をおかけします": ("ご{迷惑|めいわく}をおかけする", "to cause someone trouble (polite apology)"),
    "ご無沙汰しております": ("ご{無沙汰|ぶさた}しております", "it's been a long time (polite)"),
    "恐れ入りますが": ("{恐|おそ}れ{入|い}りますが", "excuse me, but… (very polite)"),
    "お忙しいところ": ("お{忙|いそが}しいところ", "when you're busy (polite)"),
    "お忙しい中": ("お{忙|いそが}しい{中|なか}", "even though you were busy (polite)"),
    "いただけないでしょうか": ("〜ていただけないでしょうか", "could you possibly…? (a very polite request)"),
    "いただけますでしょうか": ("〜ていただけますでしょうか", "could you…? (a very polite request)"),
    "お知らせ": ("お{知|し}らせ", None),
    "お越しください": ("お{越|こ}しください", "please come (very polite)"),
    "気をつけて": ("{気|き}をつける", "to be careful, to take care"),
    "気がつく": ("{気|き}がつく", "to notice; to come to (気がつくと: before I knew it)"),
    "役に立ちました": ("{役|やく}に{立|た}つ", "to be useful, to help"),
    "役に立つ": ("{役|やく}に{立|た}つ", "to be useful, to help"),
    "声をかけ": ("{声|こえ}をかける", "to speak to someone, to call out to someone"),
    "頭を下げ": ("{頭|あたま}を{下|さ}げる", "to bow your head (to thank or apologize)"),
    "しかたがなかった": ("しかたがない", "it can't be helped; (〜てしかたがない) unbearably …"),
    "しかたがない": ("しかたがない", "it can't be helped; (〜てしかたがない) unbearably …"),
    "ところが": ("ところが", "however (when things turn out differently)"),
    **{f"（{d}）": (f"（{{{d}|{r}}}）", f"{en} (short for {d}曜日)") for d, r, en in
       (("月", "げつ", "Monday"), ("火", "か", "Tuesday"), ("水", "すい", "Wednesday"), ("木", "もく", "Thursday"),
        ("金", "きん", "Friday"), ("土", "ど", "Saturday"), ("日", "にち", "Sunday"))},
    "について": ("について", "about, concerning"),
    "によると": ("によると", "according to"),
    "かもしれない": ("かもしれない", "might, maybe"),
}
# people and shop names in the passages: never glossed (けん is not 兼, まゆみ is not a tree)
NAMES = {"けん", "ゆい", "さき", "あや", "たくや", "りょう", "はると", "みお", "だいき", "しょう", "れん", "まゆみ",
         "マリア", "リー", "トム", "アン", "リン", "はなまる", "ミライ", "くらしの店"}
# where JMdict's first senses would mislead in these texts (by dictionary form)
GLOSS = {
    "ため": "for (the sake of); because of; in order to",
    "あと": "after, later; also, one more thing (at the start of a sentence)",
    "とおり": "in the same way as (下記のとおり: as follows)",
    "ところ": "place; (〜たところ) when I did …",
    "ただ": "but, however; just, only; free (of charge)",
    "くださる": "(〜てください) please do …; to give (honorific)",
    "いただく": "to receive (humble); (〜ていただく) to have someone kindly do …",
    "いただける": "(〜ていただける) could you kindly …? (humble)",
    "おく": "to put, to place; (〜ておく) to do … in advance",
    "いる": "to be, to exist (people, animals); (〜ている) to be …ing",
    "しまう": "to put away; (〜てしまう) to end up …, to finish …",
    "ござる": "to be, to have (very polite: ございます)",
    "いたす": "to do (humble: いたします)",
    "みる": "to see, to look; (〜てみる) to try doing …",
    "あげる": "to give; (〜てあげる) to do … for someone; to raise",
    "くれる": "to give (to me); (〜てくれる) to do … for me",
    "もらえる": "to be able to receive; (〜てもらえる？) could you … for me?",
    "伺う": "to visit; to ask; to hear (humble)",
    "了解": "got it, OK; understanding, consent",
    "えー": "eh?!, aww (surprise or disappointment); um…",
}
# where UniDic takes a word for a different one (降ります read as 降る ふる): (its guess) → (the real dictionary form)
FIXES = {("降る", "おる"): ("降りる", "おりる")}
E_ROW = dict(zip("えけせてねへめれげべぺ", "うくすつぬふむるぐぶぷ"))
SEP = re.compile(r"\s+\|\s+")   # " | " between fields; the | inside {漢字|かな} has no spaces

_jam = None


def jam():
    global _jam
    if _jam is None:
        from jamdict import Jamdict
        _jam = Jamdict()
    return _jam


@lru_cache(maxsize=None)
def lookup(word, reading, hint=None):
    """(English, part of speech) for a dictionary form and its reading, or None if JMdict doesn't have the pair.
    hint is UniDic's own dictionary form (為る for する, 居る for いる): it picks the right entry among
    words that sound alike; a word written in kana prefers entries usually written in kana (どう: 如何, not 動)."""
    try:
        res = jam().lookup(word, strict_lookup=True, lookup_chars=False, lookup_ne=False)
    except TypeError:
        res = jam().lookup(word)
    except Exception:
        return None
    best, rank = None, (9, 9, 999)
    kana_only = not jp.KANJI.search(word)
    for e in res.entries:
        kanji = [k.text for k in e.kanji_forms]
        kana = [jp.hira(k.text) for k in e.kana_forms]
        if word not in kanji and jp.hira(word) not in kana:
            continue
        if reading not in kana:
            continue
        pri = [p for f in list(e.kanji_forms) + list(e.kana_forms) for p in (f.pri or [])]
        nf = [int(p[2:]) for p in pri if p.startswith("nf")]
        uk = any("kana alone" in str(m) for sn in e.senses[:2] for m in (sn.misc or []))
        r = (0 if hint and hint in kanji else 1, 0 if (uk or not kanji) and kana_only else 1, min(nf) if nf else (60 if pri else 90))
        if r < rank:
            best, rank = e, r
    if best is None:
        return None
    senses = []
    for s in best.senses[:3]:
        gl = [g.text for g in s.gloss][:3]
        if gl:
            senses.append(", ".join(gl))
    eng = "; ".join(senses)
    if len(eng) > 110:
        eng = eng[:107].rsplit(" ", 1)[0].rstrip(",;") + "…"
    pos = ""
    for p in best.senses[0].pos:
        for k, v in POS:
            if p.startswith(k) or f"({k}" in p or k in p.split():
                pos = v
                break
        if pos:
            break
    if not pos:
        txt = " ".join(best.senses[0].pos).lower()
        pos = "verb" if "verb" in txt else "い-adj" if "adjective (keiyoushi)" in txt else "な-adj" if "adjectival nouns" in txt else \
            "adverb" if "adverb" in txt else "noun" if "noun" in txt else "interjection" if "interjection" in txt else \
            "conjunction" if "conjunction" in txt else "expression" if "expression" in txt else ""
    return eng, pos


def known(e):
    """(dictionary form, reading, note, hint) as JMdict has it, or None. Tries the fixes above, then the plain verb
    behind a potential form: 眠れる → 眠る, 行ける → 行く (note "potential")."""
    if not e:
        return None
    w, r, hint = e
    w, r = FIXES.get((w, r), (w, r))
    if lookup(w, r, hint):
        return w, r, None, hint
    if len(w) >= 2 and w.endswith("る") and r.endswith("る") and w[-2] in E_ROW and r[-2] in E_ROW:
        cand = (w[:-2] + E_ROW[w[-2]], r[:-2] + E_ROW[r[-2]])
        if lookup(*cand):
            return cand[0], cand[1], "potential", None
    return None


def toks(text):
    """UniDic words with what the glossary needs: (start, end, surface, pos1, pos2, kana, base form, base reading, cForm, lemma, pos3)"""
    out, pos = [], 0
    for w in jp.tagger()(text):
        s, f = w.surface, w.feature
        i = text.find(s, pos)
        i = pos if i < 0 else i
        kana = jp.hira(f.kana) if f.kana and f.kana != "*" else None
        base = f.orthBase if f.orthBase and f.orthBase != "*" else s
        bk = jp.hira(f.kanaBase) if f.kanaBase and f.kanaBase != "*" else kana
        out.append((i, i + len(s), s, f.pos1, f.pos2, kana, base, bk, f.cForm, (f.lemma or "").split("-")[0], f.pos3))
        pos = i + len(s)
    return out


def groups(m):
    """the line as units over the plain text: (start, end, markup) — one per brace group, one per other character"""
    out, pos, last = [], 0, 0
    for g in jp.GROUP.finditer(m):
        for ch in m[last:g.start()]:
            out.append((pos, pos + 1, ch, jp.hira(ch)))
            pos += 1
        out.append((pos, pos + len(g.group(1)), g.group(0), jp.hira(g.group(2))))
        pos += len(g.group(1))
        last = g.end()
    for ch in m[last:]:
        out.append((pos, pos + 1, ch, jp.hira(ch)))
        pos += 1
    return out


def words(m, gloss, vocab, where):
    """cut one line of markup into pieces: "text" (nothing to tap), [markup, glossary index] or
    [markup, glossary index, {g: grammar point, f: "potential"}] (待ってる → 待つ + 〜てる; 眠れる → 眠る, can …)"""
    text, us = jp.plain(m), groups(m)
    ts = toks(text)
    uend, tend = {u[1] for u in us}, {t[1] for t in ts}
    starts, ends = {u[0] for u in us}, uend
    # cut wherever a word edge meets a brace-group edge (a space between words is a piece of its own)
    cuts = sorted((uend & tend) | (starts & {t[0] for t in ts}) - {0} | {len(text)})
    segs, start = [], 0
    for c in cuts:
        segs.append((start, c, [t for t in ts if t[0] >= start and t[1] <= c]))
        start = c
    mk = lambda a, b: "".join(u[2] for u in us if u[0] >= a and u[1] <= b)          # noqa: E731
    my = lambda a, b: "".join(u[3] for u in us if u[0] >= a and u[1] <= b)          # noqa: E731

    def entry(run, a):
        """(dictionary form, reading, UniDic's form) for the words run[0..] starting at a; the last one may be inflected"""
        last = run[-1]
        k, bk = last[5] or "", last[7] or ""
        hint = last[9] if len(run) == 1 else None
        if last[8] in ("*", "") or not bk:
            if a in starts and last[1] in ends:
                return text[a:last[1]], my(a, last[1]), hint
            return text[a:last[1]], "".join(t[5] or "" for t in run), hint
        if not (a in starts and last[0] in starts):
            return text[a:last[0]] + last[6], "".join(t[5] or "" for t in run[:-1]) + bk, hint
        mine = my(last[0], last[1]) if last[1] in ends else k
        p = len(os.path.commonprefix([k, bk]))
        stem = mine[: len(mine) - (len(k) - p)]
        return text[a:last[0]] + last[6], my(a, last[0]) + stem + bk[p:], hint

    seg_end = {sg[1]: n for n, sg in enumerate(segs)}
    out, i = [], 0
    while i < len(segs):
        a, b, st = segs[i]
        nm = next((x for x in NAMES if text.startswith(x, a) and a + len(x) in seg_end), None)
        if nm:
            out.append(mk(a, a + len(nm)))
            i = seg_end[a + len(nm)] + 1
            continue
        ph = next((x for x in sorted(PHRASES, key=len, reverse=True) if text.startswith(x, a) and a + len(x) in seg_end), None)
        if ph:
            d, eng = PHRASES[ph]
            key = "p:" + jp.plain(d)
            if key not in gloss["ix"]:
                item = {"d": d, "k": jp.kana(d), "p": "phrase"}
                if eng is None:
                    eng, pos = lookup(jp.plain(d), jp.kana(d))
                    item["p"] = pos or "phrase"
                item["e"] = eng
                gloss["ix"][key] = len(gloss["list"])
                gloss["list"].append(item)
            out.append([mk(a, a + len(ph)), gloss["ix"][key]])
            i = seg_end[a + len(ph)] + 1
            continue
        if any(t[4] == "数詞" for t in st):
            out.append(mk(a, b))
            i += 1
            continue
        hit = None
        # longest run of words (up to 4 pieces) that JMdict knows as one word: 健康診断, 飛び出す, お店
        for j in range(min(len(segs), i + 4), i, -1):
            run = [t for s in segs[i:j] for t in s[2]]
            if len(run) < 2 or not all(t[3] in JOIN for t in run) or not any(t[3] in TAP for t in run) or any(t[4] == "数詞" for t in run):
                continue
            first_ok = run[0][3] in ("名詞", "接頭辞", "動詞", "形状詞") or (run[0][3] == "形容詞" and run[0][8].startswith("語幹"))
            if not first_ok or any(t[3] not in ("名詞", "接尾辞", "動詞", "形状詞") for t in run[1:]):
                continue
            e = known(entry(run, a))
            if not e and run[0][3] == "接頭辞" and run[-1][3] == "動詞" and run[-1][8].startswith("連用形") and segs[j - 1][1] in ends:
                e = known((text[a:segs[j - 1][1]], my(a, segs[j - 1][1]), None))      # お休み, お願い: the stem as a noun
            if e:
                hit = (j, e, run[-1])
                break
        if hit:
            j, e, last = hit
        else:
            main = next((t for t in st if t[3] in TAP and t[4] != "助動詞語幹"), None)
            aux = next((t for t in st if t[3] in ("助動詞", "助詞") and t[6] in GRAMMAR), None)
            if not main or (main[4] == "固有名詞" and main[10] == "人名"):
                out.append([mk(a, b), gloss_id(gloss, vocab, None, GRAMMAR[aux[6]])] if aux and not main else mk(a, b))
                i += 1
                continue
            if not (main[0] in starts and main[1] in ends):
                for u in [u for u in us if u[0] >= a and u[1] <= b]:
                    ek = known((jp.plain(u[2]), u[3], None)) if jp.KANJI.search(u[2]) else None
                    out.append([u[2], gloss_id(gloss, vocab, ek, None)] if ek else u[2])
                i += 1
                continue
            raw = entry(st[:st.index(main) + 1], a)
            e = known(raw)
            if not e:
                if raw and jp.KANJI.search(text[a:b]) and main[4] != "固有名詞":
                    problems.append((where, "gloss", text[a:b], f"{raw[0]} ({raw[1]}) is not in JMdict", m))
                out.append(mk(a, b))
                i += 1
                continue
            j, last = i + 1, main
        # a verb or adjective keeps its endings with it: 待っ+てる, 入っ+ちゃっ+て, 行け+なく
        gp = None
        # 頼んどいて: UniDic reads ど as a particle and いて as いる, but it is 頼んでおいて (〜とく)
        after = segs[j - 1][1]
        if last[3] == "動詞" and text[:after].endswith("ん"):
            tail = next((x for x in ("どいて", "どいた", "どこう", "どく") if text.startswith(x, after) and after + len(x) in seg_end), None)
            if tail:
                gp, j = "toku", seg_end[after + len(tail)] + 1
        if last[3] in ("動詞", "形容詞"):
            while j < len(segs) and segs[j][2] and all(t[3] == "助動詞" or (t[3] == "助詞" and t[4] == "接続助詞" and t[2] in ("て", "で")) for t in segs[j][2]):
                for t in segs[j][2]:
                    gp = gp or GRAMMAR.get(t[6])
                j += 1
        w = [mk(a, segs[j - 1][1]), gloss_id(gloss, vocab, e, None)]
        note = {k: v for k, v in (("g", gp), ("f", e[2])) if v}
        if note:
            w.append(note)
        out.append(w)
        i = j
    # neighbours that can't be tapped are joined into one string
    merged = []
    for w in out:
        if isinstance(w, str) and merged and isinstance(merged[-1], str):
            merged[-1] += w
        else:
            merged.append(w)
    return merged


def gloss_id(gloss, vocab, e, gp):
    key = f"{e[0]}|{e[1]}" if e else "g:" + gp
    if key not in gloss["ix"]:
        if e:
            eng, pos = lookup(e[0], e[1], e[3] if len(e) > 3 else None)
            eng = GLOSS.get(e[0], eng)
            item = {"d": align(e[0], e[1]) or e[0], "k": e[1], "e": eng}
            if pos:
                item["p"] = pos
            if key in vocab:
                item["v"] = vocab[key]
        else:
            item = {"g": gp}
        gloss["ix"][key] = len(gloss["list"])
        gloss["list"].append(item)
    return gloss["ix"][key]


ROMA = str.maketrans({"ā": "a", "ī": "i", "ū": "u", "ē": "e", "ō": "o", "â": "a", "î": "i", "û": "u", "ê": "e", "ô": "o"})


def norm_roma(s):
    s = s.lower().translate(ROMA)
    s = re.sub(r"[^a-z]", "", s)
    for a, b in (("ou", "o"), ("oo", "o"), ("uu", "u"), ("aa", "a"), ("ii", "i"), ("ee", "e"), ("ei", "e"), ("ha", "wa"), ("he", "e"), ("wo", "o")):
        s = s.replace(a, b)
    s = re.sub(r"(.)\1+", r"\1", s)
    return s


JRUN = re.compile(r"([^\s()（）a-zA-Z\"“”:;]*[぀-ヿ㐀-鿿][^\s()（）\"“”:;]*)\s*\(([^()]*[a-z][^()]*)\)")


def reading_of(quote, lines):
    """my reading of a quoted piece of Japanese, from the passage's own markup when the quote is in it"""
    for m in lines:
        text = jp.plain(m)
        i = text.find(quote)
        if i < 0:
            continue
        us = groups(m)
        if i in {u[0] for u in us} and i + len(quote) in {u[1] for u in us}:
            return "".join(u[3] for u in us if u[0] >= i and u[1] <= i + len(quote))
    return "".join(t[5] or jp.hira(t[2]) for t in toks(quote) if t[3] not in ("補助記号", "空白"))


def check_why(why, where, lines):
    """the romaji written after Japanese in an explanation must match how the passage reads it"""
    for jtxt, roma in JRUN.findall(why):
        jtxt = jtxt.strip("、。！？…「」『』")
        if not jtxt or roma.startswith(("lit", "e.g", "=")):
            continue
        want = norm_roma(jp.to_romaji(reading_of(jtxt, lines)))
        if not norm_roma(roma).startswith(want):
            problems.append((where, "romaji", jtxt, f"{roma} ≠ {jp.to_romaji(reading_of(jtxt, lines))}", why[:80]))


def parse(path):
    out, cur = [], None
    for no, raw in enumerate(open(path, encoding="utf-8"), 1):
        ln = raw.rstrip("\n")
        where = f"{os.path.basename(path)}:{no}"
        if ln.startswith("## "):
            pid, typ, title, en = SEP.split(ln[3:].strip())
            assert typ in TYPES, f"{where}: unknown type {typ}"
            cur = {"id": pid, "type": typ, "title": chk(title, where), "en": en, "lines": [], "q": [], "who": []}
            out.append(cur)
            continue
        if ln.startswith("#") or cur is None:
            continue
        key = ln.split(":", 1)[0] if re.match(r"^(level|about|who|q|why):", ln) else None
        if key == "level":
            cur["level"] = ln.split(":", 1)[1].strip()
        elif key == "about":
            cur["about"] = ln.split(":", 1)[1].strip()
        elif key == "who":
            for part in ln.split(":", 1)[1].split(","):
                bits = part.split()
                cur["who"].append({"n": bits[0], "g": bits[1] if len(bits) > 1 else ""})
        elif key == "q":
            parts = SEP.split(ln.split(":", 1)[1].strip())
            assert len(parts) == 5, f"{where}: a question needs the question, one right answer and three wrong ones"
            for p in parts:
                chk(p, where)
            cur["q"].append({"q": parts[0], "a": parts[1:], "where": where})
        elif key == "why":
            why = ln.split(":", 1)[1].strip()
            assert "{" not in why, f"{where}: explanations are plain text (write the romaji after the Japanese)"
            cur["q"][-1]["why"] = why
            cur["q"][-1]["wwhere"] = where
        elif not cur["q"]:
            cur["lines"].append((ln, where))
    return out


def run():
    vocab = {}
    for w in json.load(open(os.path.join(ROOT, "data", "vocab", "words.json"), encoding="utf-8")):
        vocab[f"{jp.plain(w['w']).strip('〜')}|{w['k']}"] = w["id"]
    names_ok = lambda p, s: s in [w["n"] for w in p["who"]]  # noqa: E731
    index, total_words = [], 0
    d = os.environ.get("READING_OUT") or os.path.join(ROOT, "data", "reading")
    os.makedirs(d, exist_ok=True)
    seen = set()
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "reading", "*.txt"))):
        for p in parse(path):
            assert p["id"] not in seen, f"two passages are called {p['id']}"
            seen.add(p["id"])
            gloss = {"ix": {}, "list": []}
            body, para = [], False
            while p["lines"] and not p["lines"][-1][0].strip():
                p["lines"].pop()
            for ln, where in p["lines"]:
                if not ln.strip():
                    if body:
                        para = True
                    continue
                spk = None
                if p["type"] == "line":
                    name, ln = [x.strip() for x in ln.split(":", 1)]
                    assert names_ok(p, name), f"{where}: {name} is not in who:"
                    spk = [w["n"] for w in p["who"]].index(name)
                chk(ln, where)
                item = {"w": words(ln, gloss, vocab, where)}
                if spk is not None:
                    item["s"] = spk
                if para:
                    item["p"] = 1
                    para = False
                body.append(item)
                total_words += sum(1 for w in item["w"] if isinstance(w, list))
            qs = []
            texts = [ln.split(":", 1)[1] if p["type"] == "line" and ":" in ln else ln for ln, _ in p["lines"]]
            texts += [x for q in p["q"] for x in [q["q"]] + q["a"]]
            for q in p["q"]:
                assert q.get("why"), f"{q['where']}: every question needs a why: line"
                check_why(q["why"], q["wwhere"], texts)
                qs.append({"q": q["q"], "a": q["a"], "why": q["why"]})
            doc = {k: p[k] for k in ("id", "type", "title", "en")}
            doc.update({"level": p.get("level", "N3"), "about": p.get("about", ""), "body": body, "gl": gloss["list"], "q": qs})
            if p["who"]:
                doc["who"] = p["who"]
            json.dump(doc, open(os.path.join(d, p["id"] + ".json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
            chars = sum(len(jp.plain("".join(w if isinstance(w, str) else w[0] for w in b["w"]))) for b in body)
            index.append({k: doc[k] for k in ("id", "type", "title", "en", "level", "about")} | {"nq": len(qs), "chars": chars})
    for f in glob.glob(os.path.join(d, "*.json")):
        if os.path.basename(f) != "index.json" and os.path.basename(f)[:-5] not in seen:
            os.remove(f)
    json.dump({"types": TYPES, "passages": index}, open(os.path.join(d, "index.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return f"reading: {len(index)} passages · {sum(x['nq'] for x in index)} questions · {total_words} words to tap"


if __name__ == "__main__":
    print(run())
    import report
    report.show()
