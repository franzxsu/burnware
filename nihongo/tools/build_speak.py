"""Builds data/speak/*.json from content/speak/: quick-response items and answer-the-question drills."""
import json
import os

from common import ROOT, chk, line


def quick():
    items, cur = [], None
    for no, raw in enumerate(open(os.path.join(ROOT, "content", "speak", "quick.txt"), encoding="utf-8"), 1):
        ln = raw.strip()
        if not ln or ln.startswith("#"):
            continue
        where = f"quick.txt:{no}"
        if ln.startswith(">"):
            ok = not ln.startswith(">x")
            a = line("q.a", ln[2:].strip() if not ok else ln[1:].strip(), where, answer=True)
            a["ok"] = ok
            cur["a"].append(a)
        else:
            cur = line("q", ln, where)
            cur["a"] = []
            items.append(cur)
    return items


def qa():
    topics, cur, item = [], None, None
    for no, raw in enumerate(open(os.path.join(ROOT, "content", "speak", "qa.txt"), encoding="utf-8"), 1):
        ln = raw.strip()
        if not ln or ln.startswith("#"):
            continue
        where = f"qa.txt:{no}"
        if ln.startswith("=="):
            cur = {"topic": ln[2:].strip(), "items": []}
            topics.append(cur)
        elif ln.startswith("Q:"):
            item = {**line("qa", ln[2:].strip(), where), "a": [], "p": ""}
            cur["items"].append(item)
        elif ln.startswith("A:"):
            item["a"].append(line("qa.a", ln[2:].strip(), where))
        elif ln.startswith("P:"):
            item["p"] = chk(ln[2:].strip(), where)
    return topics


def run():
    os.makedirs(os.path.join(ROOT, "data", "speak"), exist_ok=True)
    q, t = quick(), qa()
    for it in q:
        if sum(1 for a in it["a"] if a["ok"]) != 1:
            from common import problems
            problems.append(("quick.txt", "needs exactly one good reply", it["j"], "", ""))
    json.dump(q, open(os.path.join(ROOT, "data", "speak", "quick.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    json.dump(t, open(os.path.join(ROOT, "data", "speak", "qa.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return f"speak: {len(q)} quick-response items · {sum(len(x['items']) for x in t)} questions in {len(t)} topics"


if __name__ == "__main__":
    import sys
    import report
    print(run())
    sys.exit(report.show())
