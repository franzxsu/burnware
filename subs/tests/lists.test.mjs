import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { channelsIn, pack, readFile, unpack } from '../js/lists.js';

const A = 'UCaaaaaaaaaaaaaaaaaaaaaa', B = 'UC-bbbbbbbbbbbbbbbbbbb_b';
const csv = `Channel Id,Channel Url,Channel Title\r\n${A},http://www.youtube.com/channel/${A},"Tools, Tricks & ""Tips"""\r\n${B},http://www.youtube.com/channel/${B},カフェ巡り\r\n${A},http://www.youtube.com/channel/${A},again\r\n`;
/** A small zip, written the way Google does it: compressed, with the sizes after the data. */
function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, text] of files) {
    const n = Buffer.from(name), raw = Buffer.from(text), d = deflateRawSync(raw), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(n.length, 26);
    const after = Buffer.alloc(16); after.writeUInt32LE(0x08074b50, 0); after.writeUInt32LE(d.length, 8); after.writeUInt32LE(raw.length, 12);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42); parts.push(h, n, d, after); dir.push(c, n); at += 30 + n.length + d.length + 16;
  }
  const c = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(at, 16); return new Blob([...parts, c, e]);
}
test('Google’s export, as a csv and as the zip it comes in', async () => {
  const want = [{ id: A, name: 'Tools, Tricks & "Tips"' }, { id: B, name: 'カフェ巡り' }]; assert.deepEqual(channelsIn(csv), want); assert.deepEqual(await readFile(new Blob([csv])), want);
  assert.deepEqual(await readFile(zip([['Takeout/archive_browser.html', '<html>'.repeat(500)], ['Takeout/YouTube と YouTube Music/登録チャンネル/登録チャンネル.csv', csv]])), want);
});
test('other lists', () => {
  assert.deepEqual(channelsIn(`<opml><body><outline title="Mix &amp; Match" type="rss" xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id=${A}"/><outline text="Two" xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id=${B}"/></body></opml>`), [{ id: A, name: 'Mix & Match' }, { id: B, name: 'Two' }]);
  assert.deepEqual(channelsIn(`https://www.youtube.com/channel/${A}\nhttps://www.youtube.com/channel/${B}?x=1`), [{ id: A, name: '' }, { id: B, name: '' }]); assert.deepEqual(channelsIn('nothing here'), []);
});
test('a broken zip is noticed', async () => { await assert.rejects(readFile(new Blob([Buffer.from('PK\u0003\u0004 and then nothing')]))); });
test('the list fits in a web address', () => { const l = [{ id: A, name: 'x' }, { id: B, name: 'y' }]; assert.equal(pack(l).length, 44); assert.deepEqual(unpack(pack(l)).map((c) => c.id), [A, B]); assert.deepEqual(unpack('nonsense'), []); assert.deepEqual(unpack(null), []); });
