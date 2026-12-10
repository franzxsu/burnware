"""Shared by the content builders: reading checks for every line, and the list of problems to look at."""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import jp  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), "..")
ACCEPT = jp.load_accept(os.path.join(ROOT, "tools", "accept.txt"))
problems, numbers = [], []


def tags_of(note):
    tags, words = [], []
    for w in (note or "").split(" "):
        if w.startswith("#") and len(w) > 1:
            tags.append(w[1:])
        else:
            words.append(w)
    return tags, " ".join(words).strip()


def chk(text, where):
    """notes, tips and cues may hold Japanese too: check its readings the same way"""
    if not text:
        return text
    iss, nums = jp.check(text, ACCEPT)
    for i in iss:
        problems.append((where,) + i)
    for x in nums:
        numbers.append((where, text) + x)
    return text


def line(prefix, text, where, answer=False):
    parts = [p.strip() for p in text.split(" | ")]
    j = parts[0]
    e = parts[1] if len(parts) > 1 else ""
    tags, n = tags_of(parts[2] if len(parts) > 2 else "")
    iss, nums = jp.check(j, ACCEPT)
    for i in iss:
        problems.append((where,) + i)
    for x in nums:
        numbers.append((where, j) + x)
    out = {"id": jp.sid(prefix, j), "j": j, "e": e, "k": jp.kana(j), "r": jp.romaji(j)}
    tts = [t for t in tags if t.startswith("tts=")]
    tags = [t for t in tags if not t.startswith("tts=")]
    if tts:
        out["t"] = tts[0][4:]
    if n:
        out["n"] = chk(n, where)
    if tags:
        out["tags"] = tags
    if answer:
        out["kw"] = jp.keywords(j)
    return out


