# Hanasou 話そう

Hanasou ("let's talk") is a phone web app (PWA) for studying for the JLPT N3 and speaking everyday Japanese.
It is served from this folder at `/nihongo/`. It has no build step. Like Shiori, it is plain ES modules with
the same small helpers (`js/lib/dom.js`, `nav.js`, `store.js`, `gestures.js`), a service worker for offline use,
and a full-screen manifest.

## Folders

| Folder | What's in it | Deployed? |
| --- | --- | --- |
| `index.html`, `js/`, `css/`, `icons/`, `manifest.webmanifest`, `sw.js` | the app | yes |
| `data/` | the lessons as JSON, made from `content/` | yes |
| `content/` | the lessons as you write them: `trip/` (one file per situation), `speak/`, `grammar/` (one file per group), `signs.txt` | no |
| `tools/` | builders, reading checks, icon drawing, service-worker list | no |
| `tests/` | number-reading tests and phone-emulation tests | no |

## Writing lessons

Japanese is written with readings in braces: `{温|あたた}めますか`. Every kanji must be inside braces. The app
uses this to show furigana (everywhere, N4-and-harder only, or off), to make the kana reading, and to make the romaji.

After editing anything in `content/`, from this folder run:

```
pip install fugashi unidic-lite        # once
python3 tools/build_all.py             # builds data/, checks every reading, rewrites sw.js
```

### Grammar files (`content/grammar/*.txt`)

```
# id: time                      (the group: id, title, jp, about)
== tabakari | 〜たばかり          (a point: id | pattern)
mean: just did (it still feels recent)
form: V-た + ばかり               (repeat for each way it attaches)
use: everyday                   (everyday | written | polite | both)
explain: ...                    (English; Japanese inside in markup; repeat for more paragraphs)
compare: 〜たところ | how it differs
ex: さっき{食|た}べた[[ばかり]]だから… | English | casual
ex: {入社|にゅうしゃ}した[[ばかり/ところ/うち/とたん]]なので… | English | polite work
```

`[[...]]` marks the grammar in an example. With wrong answers after slashes it also becomes a fill-in question
(write wrong answers that are clearly wrong in that sentence). Every example is also cut into pieces for the
word-order question. Reviews are scheduled with FSRS (`js/lib/fsrs.js`, a port of py-fsrs checked by
`tests/fsrs.test.mjs`).

`build_all.py` compares every reading with the UniDic dictionary. Anything that disagrees is printed so a person
can look at it. Readings a person has confirmed go in `tools/accept.txt`. Readings written over numbers
(`{3泊|さんぱく}`) are checked against `js/lib/numbers.js`. It also bumps the service-worker version, so phones
fetch the new files.

## Testing

From the repository root:

```
node nihongo/tests/numbers.test.mjs          # Japanese number readings
python3 nihongo/tests/fsrs_ref.py > /tmp/fsrs_ref.json && node nihongo/tests/fsrs.test.mjs /tmp/fsrs_ref.json   # FSRS vs py-fsrs (pip install fsrs)
python3 nihongo/tests/phone_test.py          # every screen on iPhone 15, iPhone SE and Pixel 7 sizes, offline too
```

## Credits

- Stroke order: KanjiVG © Ulrich Apel, CC BY-SA 3.0 (http://kanjivg.tagaini.net).
- Kanji meanings and readings: KANJIDIC2, and word glosses from JMdict, © the Electronic Dictionary Research and
  Development Group, CC BY-SA 4.0.
- JLPT level lists: Jonathan Waller's unofficial lists (tanos.co.uk), CC BY. There are no official lists: the JLPT
  stopped publishing them in 2010.
