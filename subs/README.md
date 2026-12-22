# Subs

New videos from the channels you pick, then it ends. A web app for a phone's home screen, at `/subs/`.

- **It ends.** The list has the last few days and nothing else. No Shorts, no live streams, no "up next".
- **It skips.** Sponsor ads, plugs, "like and subscribe", intros and endings are jumped over. You choose which. The parts are marked yellow on the timeline, and one tap plays a part after all.
- **Honest titles and pictures.** Clickbait titles are replaced by better ones from other viewers, SHOUTING is calmed down, and pictures are stills from the video.
- **Jump to the point.** When viewers marked the moment a video is about, a button goes there.
- **No account.** Channels and what you've watched stay on the device. Add channels by link, handle or name, or all at once from [Google's export](https://takeout.google.com/).

YouTube's own ads can still show up. The app leaves them alone, and never puts anything on top of the player, because [YouTube asks for that](https://developers.google.com/youtube/terms/required-minimum-functionality).

## How it works

| Part | Where |
| --- | --- |
| Asks YouTube and SponsorBlock, because YouTube's feeds don't answer web pages (a Vercel Function) | `../api/subs.mjs` |
| What's new, and what's left to see | `js/feed.js` |
| Which parts get cut | `js/cuts.js` |
| YouTube's player, and the jumping | `js/player.js` |
| Calmer titles, words for lengths and days | `js/titles.js` |
| Reads Google's export, OPML files and shared lists | `js/lists.js` |
| The screens | `js/app.js`, `js/ui.js`, `css/app.css` |

The feeds come from `youtube.com/feeds/videos.xml`. The list `UULF` + channel ID has no Shorts and no live streams. It isn't documented, so if it goes away the app reads the normal feed and leaves out Shorts by their address. If YouTube's feeds are down altogether, it reads the channel's page.

## Working on it

```sh
node subs/tests/serve.mjs              # http://localhost:8792/subs/ with the real YouTube
PRETEND=1 node subs/tests/serve.mjs    # the same with made-up channels, without internet
node --test subs/tests/*.test.mjs      # the tests
node subs/tools/build-files.mjs        # after every change, so phones update all files together
```

The icon is `tools/icon.html`, photographed at 64, 180, 192 and 512 pixels.

## Credits

- Parts to skip, titles and pictures: [SponsorBlock](https://sponsor.ajay.app/) and [DeArrow](https://dearrow.ajay.app/) by Ajay Ramachandran and everyone who contributes, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
- Typeface: [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk), SIL Open Font License.
