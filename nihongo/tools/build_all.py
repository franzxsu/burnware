"""Builds every data file from content/, checks every reading, then rewrites sw.js.
Run from the nihongo folder:  python3 tools/build_all.py   (add --numbers to list readings with digits)"""
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
import report  # noqa: E402
import build_trip  # noqa: E402
import build_signs  # noqa: E402
import build_speak  # noqa: E402
import build_grammar  # noqa: E402
import build_vocab  # noqa: E402
import build_kanji  # noqa: E402
import build_reading  # noqa: E402

BUILDERS = [build_trip, build_signs, build_speak, build_grammar, build_vocab, build_kanji, build_reading]   # reading links to the vocab cards, so it comes after
for b in BUILDERS:
    print(b.run())
code = report.show()
# every reading written over a number is checked against the number engine (js/lib/numbers.js)
import json  # noqa: E402
import tempfile  # noqa: E402
from common import numbers  # noqa: E402
pairs = [[n[2].strip(), n[3].strip()] for n in numbers]
with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
    json.dump(pairs, f, ensure_ascii=False)
r = subprocess.run(["node", os.path.join(os.path.dirname(__file__), "..", "tests", "check_number_readings.mjs"), f.name])
code = code or r.returncode
# every script must parse as an ES module (plain `node --check` skips files with import statements)
import glob  # noqa: E402
here = os.path.join(os.path.dirname(__file__), "..")
for js in sorted(glob.glob(os.path.join(here, "js", "**", "*.js"), recursive=True)) + [os.path.join(here, "sw.js")]:
    r = subprocess.run(["node", "--experimental-default-type=module", "--check", js], capture_output=True, text=True)
    if r.returncode:
        print("SYNTAX ERROR", os.path.relpath(js, here), r.stderr.strip().splitlines()[:5])
        code = 1
subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "build_sw.py")], check=True)
sys.exit(code)
