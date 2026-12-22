# Floor Plan

Stand in a room, tap its corners through the phone's camera, and get a floor plan with sizes. A web app for a phone's home screen, at `/floorplan/`.

- **Measure.** Put the phone on the floor, pick it up, then tap every corner. Doors and windows too, if you want them.
- **Make it exact.** Type the real length of one wall and the whole room is worked out again.
- **Furnish.** 35 pieces in usual sizes, or any size you type. They click against walls, and it says when something doesn't fit and by how much.
- **Look around.** The plan in 3D, and the furniture standing in the real room through the camera.
- **Take it along.** As a picture, as a PDF to scale, or as a link that holds the whole plan.

There is no server: the camera picture, the rooms and the plans never leave the device.

## How it measures

Web pages can't use the phone's own measuring tools (ARKit, LiDAR), so this only uses what every page may use, the motion sensors and the camera picture.

1. Lifting the phone off the floor tells how high it is held, from the acceleration on the way up (`js/feel.js`).
2. A tap on a corner gives a direction. From a known height, one direction down to the floor is one spot on the floor.
3. The phone isn't a point that turns on the spot. It swings around the body, dips when you look down, and people take small steps. All of that is worked out together for the whole room, with walls that are usually square to each other (`js/solve.js`).

With made-up people in made-up rooms, with sensors as bad as real ones, a wall is typically 1.7% off and 9 in 10 are within 4%. With one real length typed in, the other walls are typically 0.5 to 0.8% off and 9 in 10 are within about 2%. Real phones and floors can be worse. `tests/person.mjs` is the made-up person.

## What is where

| Part | Where |
| --- | --- |
| Turns motion readings into directions, movement and height | `js/feel.js` |
| Corners from taps, and where you stand in a known room | `js/solve.js` |
| The measuring screen | `js/scan.js`, `js/phone.js`, `js/camera.js` |
| How wide the camera sees, worked out on the way | `js/lens.js` |
| Rooms, doors, furniture: what touches, fits and clicks together | `js/shape.js`, `js/things.js` |
| Draws the plan, for the screen, previews, pictures and the PDF | `js/draw.js` |
| Editing the plan | `js/plan.js` |
| 3D, and furniture in the real room | `js/build.js`, `js/gl.js`, `js/room3d.js` |
| Picture, PDF and link | `js/share.js` |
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

The icon is `tools/icon.html`, photographed at 64, 180, 192 and 512 pixels.

Typeface: [Wix Madefor](https://github.com/wix-incubator/wixmadefor), SIL Open Font License.
