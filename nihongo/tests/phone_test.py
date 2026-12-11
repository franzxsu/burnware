"""Phone-emulation tests for Hanasou (Playwright, Chromium with iPhone and Android device settings).

Run from the repository root (the folder that holds nihongo/):
    python3 nihongo/tests/phone_test.py            all devices, all screens
    python3 nihongo/tests/phone_test.py --quick    one device
It serves the repo on a local port, opens every screen on each phone size, clicks through a role-play,
the drills and quizzes, checks the console for errors and the layout for sideways overflow,
then reloads with the network off to prove the app works offline. Screenshots go to nihongo/tests/shots/.
"""
import json
import os
import re
import socket
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = os.path.join(ROOT, "nihongo", "tests", "shots")
QUICK = "--quick" in sys.argv
DEVICES = ["iPhone 15", "iPhone SE (3rd gen)", "Pixel 7"] if not QUICK else ["iPhone 15"]
GROUP = re.compile(r"\{([^{}|]+)\|([^{}]+)\}")
plain = lambda m: GROUP.sub(r"\1", m)


FAKE_TTS = """
(() => {
  const voice = { name: 'Test Kyoko', lang: 'ja-JP', localService: true, default: true, voiceURI: 'test' };
  const synth = { speaking: false, pending: false, paused: false, _q: [],
    getVoices() { return [voice]; }, addEventListener() {}, removeEventListener() {},
    speak(u) { this.speaking = true; const me = this; setTimeout(() => { u.onstart && u.onstart({}); setTimeout(() => { me.speaking = false; u.onend && u.onend({}); }, 60); }, 5); },
    cancel() { this.speaking = false; }, pause() {}, resume() {} };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; };
})();
"""


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def routes():
    idx = json.load(open(os.path.join(ROOT, "nihongo", "data", "trip", "index.json"), encoding="utf-8"))
    r = ["#/", "#/trip", "#/signs", "#/signs/quiz", "#/numbers", "#/numbers/price", "#/numbers/say", "#/numbers/counter",
         "#/numbers/time", "#/numbers/date", "#/numbers/table", "#/saved", "#/emergency", "#/emergency?allergy=1",
         "#/speak", "#/n3", "#/more", "#/settings", "#/shadow/all", "#/shadow/saved",
         "#/quick", "#/qa", "#/qa/all", "#/qa/0", "#/qa/5", "#/sayit", "#/sayit/konbini", "#/stats"]
    for s in idx:
        r += [f"#/sit/{s['id']}", f"#/sit/{s['id']}?t=hear", f"#/sit/{s['id']}?t=rp", f"#/sit/{s['id']}?t=words", f"#/sit/{s['id']}?t=tips",
              f"#/sit/{s['id']}/listen", f"#/shadow/{s['id']}"]
        for n in range(s["n"]["rp"]):
            r.append(f"#/rp/{s['id']}/{n}")
    words = json.load(open(os.path.join(ROOT, "nihongo", "data", "vocab", "words.json"), encoding="utf-8"))
    kanji = json.load(open(os.path.join(ROOT, "nihongo", "data", "kanji", "kanji.json"), encoding="utf-8"))
    r += ["#/v", "#/k", "#/cards/vocab/review", "#/cards/kanji/review"]
    r += [f"#/v/{w['id']}" for w in words[:40:8]] + [f"#/k/{k['c']}" for k in kanji[::60]]
    ridx = json.load(open(os.path.join(ROOT, "nihongo", "data", "reading", "index.json"), encoding="utf-8"))
    r += ["#/r"] + [f"#/r/{x['id']}" for x in ridx["passages"]]
    gidx = json.load(open(os.path.join(ROOT, "nihongo", "data", "grammar", "index.json"), encoding="utf-8"))
    r += ["#/g", "#/review", "#/gq/mix", "#/gq/review", "#/gq/learn/tabakari", "#/gq/group/spoken"]
    for g in gidx["groups"]:
        r.append(f"#/g/{g['id']}")
        r += [f"#/gp/{p['id']}" for p in g["points"]]
    return r


def main():
    port = free_port()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    base = f"http://127.0.0.1:{port}/nihongo/"
    fails, notes = [], []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
            for dev in DEVICES:
                d = dict(p.devices[dev])
                d.pop("default_browser_type", None)
                ctx = browser.new_context(**d, service_workers="allow")
                # headless Chromium has no voices: stand in a fake Japanese voice that "speaks" in 60 ms,
                # so role-plays run at full speed (the real voices are the phone's own)
                ctx.add_init_script(FAKE_TTS)
                page = ctx.new_page()
                errs = []
                page.on("console", lambda m: errs.append(f"console {m.type}: {m.text}") if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
                page.goto(base + "#/", wait_until="networkidle")
                page.wait_for_selector(".tabs")
                tag = re.sub(r"[^a-z0-9]+", "-", dev.lower()).strip("-")
                os.makedirs(os.path.join(SHOTS, tag), exist_ok=True)
                rs = routes()
                for k, r in enumerate(rs):
                    # every grammar point is checked on the two iPhones (the SE is the narrowest); Android gets every 5th
                    if dev == DEVICES[-1] and r.startswith("#/gp/") and k % 5:
                        continue
                    if k % 60 == 0:
                        print(f"  … {dev}: {k}/{len(rs)} screens", flush=True)
                    errs.clear()
                    page.evaluate(f"location.hash = {json.dumps(r)}")
                    page.wait_for_timeout(450)
                    page.wait_for_load_state("networkidle")
                    broke = page.query_selector(".empty.err")
                    if broke:
                        fails.append(f"{dev} {r}: error box: {broke.inner_text()[:200]}")
                    over = page.evaluate("document.documentElement.scrollWidth - innerWidth")
                    if over > 1:
                        wide = page.evaluate("""() => [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 3).map(e => e.tagName + '.' + e.className)""")
                        fails.append(f"{dev} {r}: {over}px wider than the screen: {wide}")
                    stray = page.evaluate(r"""() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const out = []; while (w.nextNode()) { const t = w.currentNode.nodeValue.trim(); if (t === 'null' || t === 'undefined' || t === 'NaN' || t.includes('[[') || t.includes('undefined') || /\{[^{}|]+\|[^{}]+\}/.test(t)) out.push(t.slice(0, 40)); } return out; }""")
                    if stray:
                        fails.append(f"{dev} {r}: stray text on screen: {stray[:3]}")
                    for e in errs:
                        fails.append(f"{dev} {r}: {e}")
                    name = re.sub(r"[^a-z0-9]+", "_", r.lower()).strip("_") or "home"
                    if not QUICK or True:
                        page.screenshot(path=os.path.join(SHOTS, tag, name + ".png"))
                # ---- interactions ----
                errs.clear()
                interact(page, base, dev, fails, notes)
                for e in errs:
                    fails.append(f"{dev} interactions: {e}")
                # ---- offline: the service worker must serve everything ----
                page.goto(base + "#/", wait_until="networkidle")
                page.evaluate("navigator.serviceWorker.ready")
                page.wait_for_timeout(1500)
                cached = page.evaluate("caches.keys()")
                ctx.set_offline(True)
                errs.clear()
                page.reload(wait_until="domcontentloaded")
                page.wait_for_selector(".tabs", timeout=8000)
                for r in ["#/trip", "#/sit/konbini?t=hear", "#/signs", "#/numbers/table", "#/emergency", "#/g", "#/gp/tabakari", "#/g/spoken", "#/review", "#/v", "#/k", "#/k/政", "#/r", "#/r/r-late"] + [x for x in routes() if x.startswith("#/rp/")][:3]:
                    page.evaluate(f"location.hash = {json.dumps(r)}")
                    page.wait_for_timeout(400)
                    if page.query_selector(".empty.err"):
                        fails.append(f"{dev} OFFLINE {r}: {page.query_selector('.empty.err').inner_text()[:160]}")
                bad = [e for e in errs if "net::" not in e]
                for e in bad:
                    fails.append(f"{dev} OFFLINE: {e}")
                notes.append(f"{dev}: offline OK with caches {cached}")
                ctx.set_offline(False)
                ctx.close()
            browser.close()
    finally:
        srv.terminate()
    for n in notes:
        print("  ·", n)
    if fails:
        print(f"\n{len(fails)} PROBLEMS:")
        for f in fails:
            print("  ✗", f)
        return 1
    print(f"\nAll screens fine on {', '.join(DEVICES)}.")
    return 0


def answer_all(page, limit=14, sheet_once=False):
    """answer grammar questions until the score shows: first option for choices, pieces in any order"""
    for _ in range(limit):
        page.wait_for_selector(".qcard .score, .qopts .ans, .gpool .piece")
        if page.locator(".qcard .score").count():
            return True
        if page.locator(".gpool .piece").count():
            while page.locator(".gpool .piece").count():
                page.locator(".gpool .piece").first.click()
        else:
            page.locator(".qopts .ans").first.click()
        page.wait_for_selector(".gafter .gwhy")
        if sheet_once:
            page.locator(".gwhy .btn", has_text="Read the point").click()
            page.wait_for_selector(".sheet.gsheet .gex")
            page.keyboard.press("Escape")
            page.wait_for_timeout(350)
            sheet_once = False
        page.locator(".gafter .cta-row .btn.primary").click()
    page.wait_for_timeout(300)
    return page.locator(".qcard .score").count() > 0


def interact(page, base, dev, fails, notes):
    data = {}
    idx = json.load(open(os.path.join(ROOT, "nihongo", "data", "trip", "index.json"), encoding="utf-8"))
    # 1. every role-play, answered with the right answers (one wrong answer first, to see the explanation)
    for s in idx:
        d = json.load(open(os.path.join(ROOT, "nihongo", "data", "trip", s["id"] + ".json"), encoding="utf-8"))
        data[s["id"]] = d
        for n, rp in enumerate(d["rp"]):
            page.evaluate(f"location.hash = '#/rp/{s['id']}/{n}'")
            page.wait_for_timeout(300)
            for k, st in enumerate(rp["steps"]):
                if st["who"] == "A":
                    page.wait_for_selector(".answers .btn.primary", timeout=6000)
                    page.locator(".answers .btn.primary", has_text="Got it").first.click()
                    page.wait_for_timeout(80)
                    continue
                page.wait_for_selector(".answers .ans", timeout=6000)
                wrong = [a for a in st["a"] if not a["ok"]]
                if wrong and k == 0:
                    page.locator(f'.answers .ans[data-id="{wrong[0]["id"]}"]').first.click()
                    if not page.query_selector(".why"):
                        fails.append(f"{dev} rp {s['id']}/{n} step {k}: no explanation after a wrong answer")
                good = [a for a in st["a"] if a["ok"]][0]
                page.locator(f'.answers .ans[data-id="{good["id"]}"]').first.click()
                page.wait_for_timeout(120)
            try:
                page.wait_for_selector(".done-card", timeout=8000)
            except Exception:
                fails.append(f"{dev} rp {s['id']}/{n}: never reached the end")
    notes.append(f"{dev}: played {sum(len(d['rp']) for d in data.values())} role-plays to the end")
    # 2. listening drill: two rounds
    page.evaluate("location.hash = '#/sit/konbini/listen'")
    page.wait_for_selector(".qopts .qopt")
    for _ in range(2):
        page.locator(".qopts .qopt").first.click()
        page.wait_for_selector(".qopts .ans")
        page.locator(".qopts .ans").first.click()
        page.wait_for_selector(".cta-row .btn.primary")
        page.locator(".cta-row .btn.primary").first.click()
        page.wait_for_timeout(150)
    # 3. tap a phrase card open (furigana peek)
    page.evaluate("location.hash = '#/sit/konbini'")
    page.wait_for_selector(".pc .pc-main")
    page.locator(".pc .pc-main").first.click()
    if not page.query_selector(".pc.open.peek"):
        fails.append(f"{dev}: tapping a phrase did not open it")
    # 4. price listening: type an answer and check
    page.evaluate("location.hash = '#/numbers/price'")
    page.wait_for_selector(".keypad button")
    for k in ["1", "2", "8", "0", "OK"]:
        page.locator(".keypad button", has_text=re.compile("^" + re.escape(k) + "$")).first.click()
    if not page.inner_text(".feedback").strip():
        fails.append(f"{dev}: price drill gave no feedback")
    # 5. counters, times, dates: answer 3 each
    for m in ("counter", "time", "date"):
        page.evaluate(f"location.hash = '#/numbers/{m}'")
        for _ in range(3):
            page.wait_for_selector(".qopts .qopt:not([disabled])")
            page.locator(".qopts .qopt").first.click()
            page.locator(".cta-row .btn.primary").first.click()
    # 6. sign quiz: 3 questions
    page.evaluate("location.hash = '#/signs/quiz'")
    for _ in range(3):
        page.wait_for_selector(".qopts .qopt:not([disabled])")
        page.locator(".qopts .qopt").first.click()
        page.locator(".cta-row .btn.primary").first.click()
    # 7. settings: switch furigana modes and check the page follows
    page.evaluate("location.hash = '#/settings'")
    page.wait_for_selector("#s-text .seg button")
    for label, val in (("Everywhere", "all"), ("Off", "off"), ("N4 & harder", "n4")):
        page.locator("#s-text .seg button", has_text=label).first.click()
        got = page.evaluate("document.documentElement.dataset.furi")
        if got != val:
            fails.append(f"{dev}: furigana setting {label} gave data-furi={got}")
    # 8. allergy card
    page.evaluate("location.hash = '#/emergency?allergy=1'")
    page.wait_for_selector(".allergy .chip")
    page.locator(".allergy .chip").first.click()
    page.locator(".allergy .chip").nth(2).click()
    page.wait_for_selector("text=Show it to staff")
    page.locator("text=Show it to staff").click()
    page.wait_for_selector(".bigcard")
    txt = page.inner_text(".bigcard .jp")
    if "アレルギー" not in txt:
        fails.append(f"{dev}: allergy card text wrong: {txt[:80]}")
    page.locator(".bigcard .icon-btn").click()
    # 9. speaking drills: quick response, answer the question, say it in Japanese
    page.evaluate("location.hash = '#/quick'")
    for _ in range(3):
        page.wait_for_selector(".qopts .ans")
        page.locator(".qopts .ans").first.click()
        page.wait_for_selector(".cta-row .btn.primary")
        page.locator(".cta-row .btn.primary").first.click()
    page.evaluate("location.hash = '#/qa/0'")
    page.wait_for_selector("text=Show model answers")
    page.locator("text=Show model answers").click()
    page.wait_for_selector(".plist .pc")
    if page.locator(".plist .pc").count() < 2:
        fails.append(f"{dev}: Q&A showed fewer than 2 model answers")
    if "{{" in page.inner_text("#view"):
        fails.append(f"{dev}: Q&A left a {{{{template}}}} unfilled")
    page.locator(".cta-row .btn", has_text="Easy").click()
    page.wait_for_selector("text=Show model answers")
    page.evaluate("location.hash = '#/sayit/konbini'")
    page.wait_for_selector("text=Show me")
    page.locator("text=Show me").click()
    page.locator(".cta-row .btn", has_text="Got it").wait_for()
    page.locator(".cta-row .btn", has_text="Got it").click()
    page.evaluate("location.hash = '#/stats'")
    page.wait_for_selector(".tiles .tile")
    # 10. today's plan renders tasks
    page.evaluate("location.hash = '#/'")
    page.wait_for_selector(".today .task")
    notes.append(f"{dev}: today plan has {page.locator('.today .task').count()} tasks")
    # 12. grammar: practise a point (every kind of question, plus the "Read the point" sheet), then review it
    page.evaluate("location.hash = '#/gq/learn/tabakari'")
    page.wait_for_selector(".qcard .prompt")
    if not answer_all(page, sheet_once=True):
        fails.append(f"{dev}: grammar practice never finished")
    page.evaluate("location.hash = '#/review'")
    page.wait_for_selector(".rhero")
    if "due" not in page.inner_text(".rhero"):
        fails.append(f"{dev}: the point just practised isn't due for its first review: {page.inner_text('.rhero')[:80]}")
    page.evaluate("location.hash = '#/gq/review'")
    page.wait_for_selector(".qcard .prompt, .qcard .score")
    if not answer_all(page):
        fails.append(f"{dev}: grammar review never finished")
    page.evaluate("location.hash = '#/gq/group/spoken'")
    page.wait_for_selector(".qcard .prompt")
    if not answer_all(page):
        fails.append(f"{dev}: group quiz never finished")
    page.evaluate("location.hash = '#/gp/tabakari'")
    page.wait_for_selector(".gstate")
    if "Not in your reviews" in page.inner_text(".gstate"):
        fails.append(f"{dev}: practised point is not in reviews")
    # 13. vocabulary and kanji: learn a set (look at each, then grade yourself), play a stroke order, then they're due
    for deck in ("vocab", "kanji"):
        page.evaluate(f"location.hash = '#/cards/{deck}/learn'")
        page.wait_for_selector(".fcard")
        graded = 0
        for _ in range(80):
            if page.locator(".fcard .score").count():
                break
            if page.locator(".grades .grade").count():
                page.locator(".grades .grade.good").click()
                graded += 1
            elif page.locator(".fact .btn.primary").count():
                if deck == "kanji" and graded == 0 and page.locator(".kstroke-wrap .btn").count():
                    page.locator(".kstroke-wrap .btn").first.click()
                    page.wait_for_timeout(400)
                page.locator(".fact .btn.primary").first.click()
            page.wait_for_timeout(60)
        if not page.locator(".fcard .score").count():
            fails.append(f"{dev}: {deck} learning never finished")
        notes.append(f"{dev}: {deck}: graded {graded} cards")
    page.evaluate("location.hash = '#/review'")
    page.wait_for_selector(".rdecks")
    if page.locator(".rdeck").count() != 3:
        fails.append(f"{dev}: Review should list 3 decks")
    # 14. reading: tap words (each opens its meaning), answer every question, then the list shows the score
    for pid in ("r-cancel", "r-sick"):
        page.evaluate(f"location.hash = '#/r/{pid}'")
        page.wait_for_selector(".rd-text .rw")
        n = page.locator(".rd-text .rw").count()
        for i in (0, n // 2, n - 1):
            page.locator(".rd-text .rw").nth(i).click()
            page.wait_for_selector(".sheet .rd-sheet")
            if not page.locator(".sheet .rd-se, .sheet .rd-gp").count():
                fails.append(f"{dev}: {pid}: word {i} opened a sheet with no meaning")
            page.keyboard.press("Escape")
            page.wait_for_timeout(300)
        page.locator(".rd-tools .chip").nth(1).click()          # hide readings
        if not page.locator(".rd-text.rd-bare").count():
            fails.append(f"{dev}: {pid}: Hide readings did nothing")
        page.locator(".rd-tools .chip").first.click()            # listen (fake voice)
        page.wait_for_timeout(300)
        for q in page.locator(".rd-q").all():
            q.locator(".ans").first.click()
            page.wait_for_timeout(150)
        page.wait_for_selector(".rd-done")
        if page.locator(".rd-q .gwhy").count() != page.locator(".rd-q").count():
            fails.append(f"{dev}: {pid}: an answer showed no explanation")
    page.evaluate("location.hash = '#/r'")
    page.wait_for_selector(".rd-row")
    if page.locator(".rd-score").count() != 2:
        fails.append(f"{dev}: the reading list should show 2 scores, got {page.locator('.rd-score').count()}")
    # 11. countdowns appear only once dates are set: N3 exam and a trip
    page.evaluate("location.hash = '#/'")
    page.wait_for_selector(".today .task")
    if page.locator(".count").count():
        fails.append(f"{dev}: a countdown showed with no dates set")
    page.evaluate("""() => { const s = JSON.parse(localStorage.getItem('hanasou.settings') || '{}');
      const d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
      Object.assign(s, { examDate: d(30), tripStart: d(12), tripEnd: d(18) }); localStorage.setItem('hanasou.settings', JSON.stringify(s)); }""")
    page.reload()
    page.wait_for_selector(".today .task")
    if page.locator(".count").count() != 2:
        fails.append(f"{dev}: expected 2 countdowns with dates set, got {page.locator('.count').count()}")
    if "NaN" in page.inner_text("#view"):
        fails.append(f"{dev}: countdown shows NaN")


if __name__ == "__main__":
    sys.exit(main())
