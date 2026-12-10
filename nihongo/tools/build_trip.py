"""Builds data/trip/*.json from content/trip/*.txt and checks every reading.

Run from the nihongo folder:  python3 tools/build_trip.py
Format of a situation file:
  id: konbini            title: …   jp: コンビニ   icon: store   blurb: …   (header lines)
  == tips                one tip per line
  == say                 JP | English | note   (note may start with #casual / #keigo / #polite …)
  == hear                staff line: JP | English | note, then the replies under it:
                         > JP | English | note     (a good reply)
                         >x JP | English | why     (a wrong one, and why)
  == roleplay: Title     S: staff line   U: English cue for what you say   N: stage direction
                         each S:/U: line is followed by its > and >x replies
  == words               JP | English
"""
import glob
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import jp  # noqa: E402,F401

from common import ROOT, problems, numbers, chk, line  # noqa: E402


def build(path):
    head, section, sec_title = {}, None, ""
    S = {"tips": [], "say": [], "hear": [], "rp": [], "words": []}
    cur_hear, cur_step, cur_rp, pre = None, None, None, []
    for no, raw in enumerate(open(path, encoding="utf-8"), 1):
        ln = raw.rstrip("\n").strip()
        if not ln or ln.startswith("#"):
            continue
        where = f"{os.path.basename(path)}:{no}"
        if ln.startswith("=="):
            name = ln[2:].strip()
            section, _, sec_title = name.partition(":")
            section, sec_title = section.strip(), sec_title.strip()
            if section == "roleplay":
                cur_rp = {"id": f"{head['id']}.rp{len(S['rp']) + 1}", "title": sec_title, "steps": []}
                S["rp"].append(cur_rp)
                cur_step, pre = None, []
            continue
        sid = head.get("id", "x")
        if section is None:
            k, _, v = ln.partition(":")
            head[k.strip()] = chk(v.strip(), where) if k.strip() == "blurb" else v.strip()
            continue
        if section == "tips":
            S["tips"].append(chk(ln, where))
        elif section == "say":
            S["say"].append(line(sid, ln, where))
        elif section == "words":
            S["words"].append(line(sid + ".w", ln, where))
        elif section == "hear":
            if ln.startswith(">"):
                ok = not ln.startswith(">x")
                a = line(sid + ".a", ln[2:].strip() if not ok else ln[1:].strip(), where, answer=True)
                a["ok"] = ok
                cur_hear["a"].append(a)
            else:
                cur_hear = line(sid + ".h", ln, where)
                cur_hear["a"] = []
                S["hear"].append(cur_hear)
        elif section == "roleplay":
            if ln.startswith("N:"):
                pre.append(chk(ln[2:].strip(), where))
            elif ln.startswith("S:") or ln.startswith("A:"):
                cur_step = {"who": ln[0], **line(sid + ".rs", ln[2:].strip(), where), "a": []}
                if pre:
                    cur_step["pre"] = " ".join(pre)
                    pre = []
                cur_rp["steps"].append(cur_step)
            elif ln.startswith("U:"):
                cur_step = {"who": "U", "cue": chk(ln[2:].strip(), where), "a": []}
                if pre:
                    cur_step["pre"] = " ".join(pre)
                    pre = []
                cur_rp["steps"].append(cur_step)
            elif ln.startswith(">"):
                ok = not ln.startswith(">x")
                a = line(sid + ".ra", ln[2:].strip() if not ok else ln[1:].strip(), where, answer=True)
                a["ok"] = ok
                cur_step["a"].append(a)
            else:
                problems.append((where, "syntax", ln, "", ""))
            if pre and cur_rp["steps"] and ln.startswith("N:") is False:
                pass
        else:
            problems.append((where, "section", section, "", ""))
    if pre and cur_rp:
        cur_rp["end"] = " ".join(pre)
    for rp in S["rp"]:
        merged = []
        for st in rp["steps"]:
            prev = merged[-1] if merged else None
            if st["who"] == "U" and prev is not None and prev["who"] == "S" and not prev["a"] and "pre" not in st:
                prev["cue"], prev["a"] = st["cue"], st["a"]
                continue
            merged.append(st)
        rp["steps"] = merged
    # every hear line and every role-play step needs at least one good answer
    for h in S["hear"]:
        if "ann" not in h.get("tags", []) and not any(a["ok"] for a in h["a"]):
            problems.append((path, "no-good-reply", h["j"], "", ""))
    for rp in S["rp"]:
        for st in rp["steps"]:
            if st["who"] in ("U", "S") and not any(a["ok"] for a in st["a"]):
                problems.append((path, "no-good-answer", st.get("cue", ""), "", ""))
    out = {**head, **S}
    return out


def run():
    files = sorted(glob.glob(os.path.join(ROOT, "content", "trip", "*.txt")))
    index = []
    for f in files:
        d = build(f)
        json.dump(d, open(os.path.join(ROOT, "data", "trip", d["id"] + ".json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        index.append({"id": d["id"], "title": d.get("title", ""), "jp": d.get("jp", ""), "icon": d.get("icon", "chat"), "blurb": d.get("blurb", ""),
                      "n": {"say": len(d["say"]), "hear": len(d["hear"]), "rp": len(d["rp"]), "words": len(d["words"])}})
    json.dump(index, open(os.path.join(ROOT, "data", "trip", "index.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    tot = {k: sum(i["n"][k] for i in index) for k in ("say", "hear", "rp", "words")}
    return f"trip: {len(index)} situations · {tot}"


if __name__ == "__main__":
    import report
    print(run())
    sys.exit(report.show())
