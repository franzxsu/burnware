/* Japanese text with readings.
   Every Japanese line in Hanasou's data is written as markup: {漢字|かんじ} gives the reading of the
   kanji in the braces, everything else is read as written. From that one string we make
   the furigana you see, the plain text, the kana reading, and what the voice says.

   Furigana setting (Settings → Furigana):
     'all'  every kanji word gets its reading
     'n4'   only words with a kanji at N4 level or harder (the 79 N5 kanji stay bare)
     'off'  none
   Tap any Japanese line to show all of its readings for a moment. */
import { esc } from './dom.js';
import { settings } from './store.js';

/* the 79 N5 kanji (Jonathan Waller's unofficial N5 list; the JLPT has published no official lists since 2010) */
export const N5 = new Set('日一国人年大十二本中長出三時行見月後前生五間上東四今金九入学高円子外八六下来気小七山話女北午百書先名川千水半男西電校語土木聞食車何南万毎白天母火右読友左休父雨');
const KANJI = /[㐀-䶿一-鿿豈-﫿々〆ヶ]/;
const GROUP = /\{([^{}|]+)\|([^{}]+)\}/g;

export const isKanji = (c) => KANJI.test(c);
export const hasKanji = (s) => [...s].some(isKanji);
/* a word is "easy" when every kanji in it is an N5 kanji */
export const easy = (base) => [...base].filter(isKanji).every(c => N5.has(c));

export const plain = (m) => String(m || '').replace(GROUP, '$1');
export const kana = (m) => hira(String(m || '').replace(GROUP, '$2'));
/* what the voice reads: the written words, except numbers with counters, which are read as their kana
   (so 3泊 is said さんぱく, not guessed), unless the line has its own spoken version */
export const speakText = (m, tts) => tts || String(m || '').replace(GROUP, (_, b, r) => (/[0-9０-９]/.test(b) ? r : b));

export function rubyHTML(m) {
  let out = '', last = 0; const s = String(m || '');
  for (const g of s.matchAll(GROUP)) {
    out += esc(s.slice(last, g.index));
    out += `<ruby class="${easy(g[1]) ? 'e' : 'h'}">${esc(g[1])}<rt>${esc(g[2])}</rt></ruby>`;
    last = g.index + g[0].length;
  }
  return out + esc(s.slice(last));
}

/* ---- kana helpers ---- */
export const hira = (s) => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const kata = (s) => String(s || '').replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
/* for comparing what you said with what was expected: no punctuation, no spaces, hiragana, half-width digits */
export const norm = (s) => hira(String(s || '').normalize('NFKC')).toLowerCase().replace(/[\s、。，．,.!?！？「」『』（）()・…~〜ー―\-:：;；'"“”]/g, '');

/* ---- romaji (Hepburn, long vowels written as typed: おう = ou) ----
   Lines in the data come with romaji made when the data was built (so particles は/へ read wa/e);
   this is the fallback for text you type yourself. */
const R = { あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to', な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho', ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo', や: 'ya', ゆ: 'yu', よ: 'yo', ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: 'n', が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo', だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ゔ: 'vu', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゎ: 'wa' };
const Y = { ゃ: 'a', ゅ: 'u', ょ: 'o' };
export function romaji(s) {
  const k = hira(s); let out = '';
  for (let i = 0; i < k.length; i++) {
    const c = k[i], n = k[i + 1];
    if (c === 'っ') { const nx = romaji(k.slice(i + 1, i + 3)); out += nx.startsWith('ch') ? 't' : (nx[0] && /[a-z]/.test(nx[0]) ? nx[0] : ''); continue; }
    if (c === 'ー') { const v = out.match(/[aeiou]$/); out += v ? v[0] : '-'; continue; }
    if (n && Y[n] && R[c]) { const base = R[c]; out += (base === 'shi' ? 'sh' : base === 'chi' ? 'ch' : base === 'ji' ? 'j' : base.slice(0, -1) + 'y') + Y[n]; i++; continue; }
    if (c === 'ん') { out += /^[aiueoy]/.test(R[n] || '') ? "n'" : 'n'; continue; }
    out += R[c] != null ? R[c] : c;
  }
  return out.replace(/、/g, ', ').replace(/。/g, '. ').replace(/？/g, '? ').replace(/！/g, '! ').replace(/\s+/g, ' ').trim();
}

/* the CSS reads data-furi on <html> to decide which readings to show */
export function applyFuri() { document.documentElement.dataset.furi = settings.get('furi'); document.documentElement.dataset.romaji = settings.get('romaji') ? '1' : '0'; document.documentElement.dataset.en = settings.get('showEn') ? '1' : '0'; }
