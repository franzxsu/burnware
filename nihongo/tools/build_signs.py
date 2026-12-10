"""Builds data/signs.json from content/signs.txt. Line: [face =>] markup | English | note"""
import json
import os

from common import ROOT, chk
import jp


def run():
    cats, cur = [], None
    for no, raw in enumerate(open(os.path.join(ROOT, "content", "signs.txt"), encoding="utf-8"), 1):
        ln = raw.strip()
        if not ln or ln.startswith("#"):
            continue
        where = f"signs.txt:{no}"
        if ln.startswith("=="):
            cur = {"cat": ln[2:].strip(), "items": []}
            cats.append(cur)
            continue
        parts = [p.strip() for p in ln.split(" | ")]
        face = None
        if " => " in parts[0]:
            face, parts[0] = [x.strip() for x in parts[0].split(" => ", 1)]
        j = chk(parts[0], where)
        item = {"id": jp.sid("sign", j), "f": face or jp.plain(j), "j": j, "k": jp.kana(j), "r": jp.romaji(j), "e": parts[1] if len(parts) > 1 else ""}
        if len(parts) > 2 and parts[2]:
            item["n"] = chk(parts[2], where)
        cur["items"].append(item)
    json.dump(cats, open(os.path.join(ROOT, "data", "signs.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return f"signs: {sum(len(c['items']) for c in cats)} in {len(cats)} groups"
