# Floor Plan

Stand in a room, tap its corners through the phone's camera, and get a floor plan with sizes. A web app for a phone's home screen, at `/floorplan/`. With a Meta Quest 3 there is nothing to tap: the headset knows the room, furniture included.

- **Measure.** Put the phone on the floor, pick it up, then tap every corner. Doors and windows too, if you want them.
- **Scan with a headset.** On a Quest 3 the walls, doors, windows and furniture light up in the real room with their sizes, and one button makes them the plan. Five letters bring it to the phone.
- **Make it exact.** Type the real length of one wall and the whole room is worked out again.
- **Furnish.** 35 pieces in usual sizes, or any size you type. They click against walls, and it says when something doesn't fit and by how much.
- **Look around.** The plan in 3D, and the furniture standing in the real room through the camera.
- **Take it along.** As a picture, as a PDF to scale, as a link that holds the whole plan, or with a code of five letters.

The camera picture never leaves the device. Neither do rooms and plans, unless you share them.

## How it measures

Web pages can't use the phone's own measuring tools (ARKit, LiDAR), so this only uses what every page may use, the motion sensors and the camera picture.

1. Lifting the phone off the floor tells how high it is held, from the acceleration on the way up (`js/feel.js`).
2. A tap on a corner gives a direction. From a known height, one direction down to the floor is one spot on the floor.
3. The phone isn't a point that turns on the spot. It swings around the body, dips when you look down, and people take small steps. All of that is worked out together for the whole room, with walls that are usually square to each other (`js/solve.js`).

With made-up people in made-up rooms, with sensors as bad as real ones, a wall is typically 1.7% off and 9 in 10 are within 4%. With one real length typed in, the other walls are typically 0.5 to 0.8% off and 9 in 10 are within about 2%. Real phones and floors can be worse. `tests/person.mjs` is the made-up person.

## How it scans

A Quest keeps its own model of a room: flat pieces with a name on each (wall, door, window) and boxes (table, couch, bed). A web page may ask for these shapes through WebXR, but never gets to see the camera picture.

1. `js/headset.js` asks for them, lights them up in the room, and starts the headset's own room setup if the room is new to it.
2. `js/known.js` makes a plan of them. The pieces come in any order, so it finds out which ends of which walls make a corner, makes nearly straight walls straight without touching slanted ones, puts doors and windows into their walls, and turns boxes into furniture of the right kind with its back to the wall.
3. The headset keeps one spot of the room in mind. A room scanned on another day lands next to the first one, where it really is.

`tests/scans.json` holds five real scanned rooms from Meta's simulator, and all of them come out right. So do about 99 in 100 made-up homes with five rooms, thin walls and corners that are 1 to 2 cm off. This was all tried with the simulator, not yet with a real headset.

## How a code works

The five letters are both the name of the plan and its key. The plan is scrambled with them before it leaves the device, `../api/plan.mjs` keeps it for 15 minutes without ever seeing the letters, and the other device unscrambles it. Five letters are 2.5 million possibilities: plenty for a quarter of an hour, but don't take it for a safe.

## What is where

| Part | Where |
| --- | --- |
| Turns motion readings into directions, movement and height | `js/feel.js` |
| Corners from taps, and where you stand in a known room | `js/solve.js` |
| The measuring screen | `js/scan.js`, `js/phone.js`, `js/camera.js` |
| How wide the camera sees, worked out on the way | `js/lens.js` |
| Scanning with a headset | `js/headset.js`, `js/room.js` |
| Makes rooms and furniture out of what the headset knows | `js/known.js` |
| Rooms, doors, furniture: what touches, fits and clicks together | `js/shape.js`, `js/things.js` |
| Draws the plan, for the screen, previews, pictures and the PDF | `js/draw.js` |
| Editing the plan | `js/plan.js` |
| 3D, and furniture in the real room | `js/build.js`, `js/gl.js`, `js/room3d.js` |
| Picture, PDF and link | `js/share.js` |
| Codes for another device | `js/carry.js`, `../api/plan.mjs` |
| List of plans, settings, what is kept | `js/app.js`, `js/store.js` |

## Working on it

```sh
node floorplan/tests/serve.mjs              # http://localhost:8793/floorplan/
node --test floorplan/tests/*.test.mjs      # the tests
node floorplan/tools/build-files.mjs        # after every change, so phones update all files together
```

`tests/pretend.mjs` is a made-up phone in a made-up room. To try measuring on a computer, open the browser's phone view and type this in the console before you tap "Measure a room":

```js
const { pretend } = await import('/floorplan/tests/pretend.mjs');
window.P = pretend({ room: { pts: [[0, 0], [3.42, 0], [3.42, 4.1], [0, 4.1]], stand0: [1.7, 2], roof: 2.6 } });
// then: await P.lift(), and before every tap: await P.aim([0, 0])
```

`tests/quest.html` does the same for scanning. It runs the app on a pretend Quest 3 that stands in one of the five scanned rooms: http://localhost:8793/floorplan/tests/quest.html?room=music_room

The icon is `tools/icon.html`, photographed at 64, 180, 192 and 512 pixels.

Typeface: [Wix Madefor](https://github.com/wix-incubator/wixmadefor), SIL Open Font License. The scanned rooms in `tests/scans.json` come from [Meta's simulator](https://github.com/meta-quest/immersive-web-emulation-runtime), MIT license.
