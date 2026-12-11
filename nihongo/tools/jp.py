"""Japanese markup tools for Hanasou's content.

Markup: {漢字|かんじ} gives the reading of the kanji in the braces; everything else is read as written.
Every kanji must sit inside braces, so the app can show furigana for any of them.

check() compares every reading with UniDic (through fugashi). Where they disagree the line is
printed for a person to look at; readings a person has confirmed go in tools/accept.txt.
Needs: pip install fugashi unidic-lite
"""
import hashlib
import re
import unicodedata

import fugashi

GROUP = re.compile(r"\{([^{}|]+)\|([^{}]+)\}")
KANJI = re.compile(r"[㐀-䶿一-鿿豈-﫿々〆ヶ]")
PUNCT = re.compile(r"[\s、。，．,.!?！？「」『』（）()・…~〜―\-:：;；'\"“”/／%％]")
_tagger = None


def tagger():
    global _tagger
    if _tagger is None:
        _tagger = fugashi.Tagger()
    return _tagger


def hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in (s or ""))


def plain(m):
    return GROUP.sub(lambda g: g.group(1), m)


def kana(m):
    return hira(GROUP.sub(lambda g: g.group(2), m))


def sid(prefix, m):
    """a stable id for a line: the same text always gets the same id"""
    return prefix + "." + hashlib.sha1(plain(m).encode("utf-8")).hexdigest()[:7]


def units(m):
    """[(start, end, reading)] over the plain text: one unit per brace group, one per other character"""
    out, pos, last = [], 0, 0
    for g in GROUP.finditer(m):
        for ch in m[last:g.start()]:
            out.append((pos, pos + 1, hira(ch)))
            pos += 1
        base, rd = g.group(1), g.group(2)
        out.append((pos, pos + len(base), hira(rd)))
        pos += len(base)
        last = g.end()
    for ch in m[last:]:
        out.append((pos, pos + 1, hira(ch)))
        pos += 1
    return out


def tokens(text):
    """fugashi tokens with their place in the text: (start, end, kana or None, pos1, pos2, surface, lemma, pos3, conjugation form)"""
    out, pos = [], 0
    for w in tagger()(text):
        s = w.surface
        i = text.find(s, pos)
        if i < 0:
            i = pos
        f = w.feature
        out.append((i, i + len(s), hira(f.kana) if f.kana and f.kana != "*" else None, f.pos1, f.pos2, s, f.lemma, f.pos3, f.cForm))
        pos = i + len(s)
    return out


def blocks(m):
    """pieces of the line where a brace-group edge and a word edge meet: (start, end, my reading, UniDic reading or None)"""
    text = plain(m)
    us, ts = units(m), tokens(text)
    uend = {u[1] for u in us}
    tend = {t[1] for t in ts}
    cuts = sorted(uend & tend)
    out, start = [], 0
    for c in cuts:
        mine = "".join(u[2] for u in us if u[0] >= start and u[1] <= c)
        theirs_parts = [t for t in ts if t[0] >= start and t[1] <= c]
        if any(t[2] is None and not PUNCT.fullmatch(t[5] or " ") for t in theirs_parts):
            theirs = None
        else:
            theirs = "".join(t[2] or "" for t in theirs_parts)
        out.append((start, c, mine, theirs))
        start = c
    return text, out


def nrm(s):
    return PUNCT.sub("", unicodedata.normalize("NFKC", hira(s or ""))).replace("ー", "ー")


def load_accept(path):
    """readings a person checked where UniDic disagrees: 'base | reading' or 'base | reading | only in lines containing this'"""
    acc = {}
    try:
        for line in open(path, encoding="utf-8"):
            line = line.split("#")[0].strip()
            if "|" in line:
                parts = [x.strip() for x in line.split("|")]
                acc.setdefault((parts[0], hira(parts[1])), []).append(parts[2] if len(parts) > 2 else "")
    except FileNotFoundError:
        pass
    return acc


def accepted(accept, surf, mine, text):
    ctx = accept.get((surf, mine))
    return ctx is not None and any(c == "" or c in text for c in ctx)


def check(m, accept=None):
    accept = accept or {}
    """problems with one line: kanji without a reading, readings UniDic disagrees with, numbers to eyeball"""
    issues, numbers = [], []
    if m.count("{") != m.count("}") or "||" in m:
        issues.append(("markup", m, "", ""))
        return issues, numbers
    for (s, e, rd) in units(m):
        pass
    # kanji outside braces
    outside = GROUP.sub("", m)
    if KANJI.search(outside):
        issues.append(("no-reading", "".join(KANJI.findall(outside)), "", m))
    text, bl = blocks(m)
    for (s, e, mine, theirs) in bl:
        surf = text[s:e].strip()
        mine = mine.strip()
        if not KANJI.search(surf) and not re.search(r"[0-9０-９]", surf):
            continue
        if re.search(r"[0-9０-９]", surf):
            if nrm(mine) != nrm(surf):
                numbers.append((surf, mine))
            continue
        if theirs is None:
            issues.append(("unknown", surf, mine, m))
            continue
        if nrm(mine) != nrm(theirs) and not accepted(accept, surf, mine, text):
            issues.append(("reading", surf, mine + " ≠ UniDic " + theirs, m))
    return issues, numbers


# ---- romaji (Hepburn, long vowels as typed: おう = ou) ----
R = dict(zip("あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわゐゑをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゔぁぃぅぇぉゎ",
             "a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa i e o n ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo pa pi pu pe po vu a i u e o wa".split()))
Y = {"ゃ": "a", "ゅ": "u", "ょ": "o"}


# sounds written with a small vowel, mostly in loanwords: フォルダ forua → foruda, ティッシュ → tisshu
SMALLV = set("ぁぃぅぇぉ")
EXT = {"ふぁ": "fa", "ふぃ": "fi", "ふぇ": "fe", "ふぉ": "fo", "てぃ": "ti", "でぃ": "di", "とぅ": "tu", "どぅ": "du",
       "うぃ": "wi", "うぇ": "we", "うぉ": "wo", "ちぇ": "che", "じぇ": "je", "しぇ": "she", "つぁ": "tsa", "つぃ": "tsi",
       "つぇ": "tse", "つぉ": "tso", "ゔぁ": "va", "ゔぃ": "vi", "ゔぇ": "ve", "ゔぉ": "vo", "いぇ": "ye", "くぁ": "kwa", "ぐぁ": "gwa"}


def to_romaji(k):
    k = hira(k)
    out, i = "", 0
    while i < len(k):
        c = k[i]
        n = k[i + 1] if i + 1 < len(k) else ""
        if c == "っ":
            nx = to_romaji(k[i + 1:i + 3])
            out += "t" if nx.startswith("ch") else (nx[0] if nx and nx[0].isalpha() else "")
            i += 1
            continue
        if c == "ー":
            v = re.search(r"[aeiou]$", out)
            out += v.group(0) if v else "-"
            i += 1
            continue
        if n in SMALLV and c + n in EXT:
            out += EXT[c + n]
            i += 2
            continue
        if n in Y and c in R:
            b = R[c]
            out += ({"shi": "sh", "chi": "ch", "ji": "j"}.get(b) or b[:-1] + "y") + Y[n]
            i += 2
            continue
        if c == "ん":
            nr = R.get(n, "")
            out += "n'" if nr[:1] in ("a", "i", "u", "e", "o", "y") else "n"
            i += 1
            continue
        out += R.get(c, c)
        i += 1
    return out


GLUE = {"助動詞", "接尾辞"}
GLUE2 = {"接続助詞"}


def romaji(m):
    """romaji for a line, with particles は/へ read wa/e and spaces between words"""
    text = plain(m)
    us, ts = units(m), tokens(text)
    particle = {t[0]: ("wa" if t[5] == "は" else "e") for t in ts if t[3] == "助詞" and t[5] in ("は", "へ")}
    starts = {}
    prev = None
    for t in ts:
        glue = (t[3] in GLUE and t[6] not in ("です", "だ")) or t[4] in GLUE2 or (prev is not None and prev[3] == "接頭辞") or PUNCT.fullmatch(t[5][:1] or " ")
        starts[t[0]] = not glue
        prev = t
    words, cur = [], ""
    for (s, e, rd) in us:
        if s in starts and starts[s] and cur:
            words.append(cur)
            cur = ""
        if s in particle and e - s == 1:
            cur += "\x00" + particle[s] + "\x00"
        else:
            cur += rd
    if cur:
        words.append(cur)
    out = []
    for w in words:
        parts = w.split("\x00")
        out.append("".join(p if i % 2 else to_romaji(p) for i, p in enumerate(parts)))
    s = " ".join(out)
    s = re.sub(r"\s*([、，,])\s*", ", ", s)
    s = re.sub(r"\s*([。．.])\s*", ". ", s)
    s = re.sub(r"\s*([？?])\s*", "? ", s)
    s = re.sub(r"\s*([！!])\s*", "! ", s)
    s = re.sub(r"[「」『』]", '"', s)
    s = re.sub(r"\s*…\s*", "... ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:1].upper() + s[1:] if s else s


STOP = {"する", "ある", "いる", "なる", "こと", "もの", "の", "よう", "ん", "さん", "様", "方", "これ", "それ", "あれ", "ここ", "そこ", "どこ"}


def my_kana(m, start, end):
    """my reading for plain-text span [start, end), if the span starts and ends on brace-group edges"""
    parts = [u for u in units(m) if u[0] < end and u[1] > start]
    if parts and parts[0][0] == start and parts[-1][1] == end:
        return "".join(u[2] for u in parts)
    return None


def keywords(m):
    """the content words of an answer, written and in kana, so a spoken answer can be matched"""
    text = plain(m)
    kws = []
    for t in tokens(text):
        if t[3] in ("名詞", "動詞", "形容詞", "形状詞", "副詞", "感動詞", "代名詞") and t[6] not in STOP and t[5] not in STOP and len(t[5]) >= 1:
            k = my_kana(m, t[0], t[1]) or t[2] or hira(t[5])
            if len(k) >= 2:
                kws.append([t[5], k])
    kws.sort(key=lambda x: -len(x[1]))
    return kws[:3]
