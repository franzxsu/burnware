# Sky

Point your phone at the sky and it names what you're looking at: planes (with where they're going), satellites, planets and stars. A web app for the home screen, no framework, nothing to install.

## How it works

- **Aiming** (`js/look.js`). An iPhone gives a smooth attitude whose north is wherever the phone faced at the start, and a compass that is slow, noisy and turns itself around once the camera looks more than 45° up. The attitude does all the moving; the compass only corrects north, and only in poses where it can be trusted. "Line up" lets you fix it by hand on the Moon, the Sun or a plane.
- **Planes** (`js/planes.js`, `../api/planes.mjs`). Positions come from adsb.fi, or adsb.lol when that one is busy, through a small Vercel function, because neither answers web pages. The place is rounded to about 10 km before it's sent. Between two answers every plane is moved along by its own speed and turn. Routes come from Virtual Radar Server's public list and are only shown when the plane is really on that route.
- **Satellites** (`js/sats.js`, `js/orbit.js`, `js/passes.js`). Orbits from CelesTrak (through copies on GitHub that are renewed every few hours), SGP4, sunlight and the Earth's shadow, and which passes you can really see from where you are.
- **Planets and stars** (`js/stars.js`). Astronomy Engine, and stars down to magnitude 5.
- **Offline** (`sw.js`). The whole app is kept on the phone. An update is downloaded and checked completely before it replaces the old copy.

## Working on it

```
node sky/tests/serve.mjs            # http://localhost:8790/sky/ with pretend planes over Manila
node --test sky/tests/*.test.mjs    # aiming, plane lookup, routes
node sky/tools/build-files.mjs      # after every change: makes files.json, so phones notice the update
```

`tools/build-data.py` and `tools/build-lib.mjs` make the files in `data/` and `lib/`. They only need to run again to refresh airports, airlines or the libraries.

## Thanks

Planes: [adsb.fi](https://adsb.fi) and [adsb.lol](https://adsb.lol) (ODbL 1.0). Flights, airports, airlines, plane types: [Virtual Radar Server standing data](https://github.com/vradarserver/standing-data) (CC0). Photos: [Planespotters.net](https://www.planespotters.net). Orbits: [CelesTrak](https://celestrak.org), copies by [mrmykey](https://github.com/mrmykey/tlecdn), [Nithin18Khan](https://github.com/Nithin18Khan/planetarium-data) and [caelo-works](https://github.com/caelo-works/tle-mirror). Satellite brightness: Mike McCants, via [satvisor-data](https://github.com/satvisorcom/satvisor-data). Stars and lines: [d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD-3-Clause, © Olaf Frohn). Clouds: [Open-Meteo](https://open-meteo.com) (CC BY 4.0). Libraries: [Astronomy Engine](https://github.com/cosinekitty/astronomy) and [satellite.js](https://github.com/shashwatak/satellite-js) (MIT). Compass and sea level tables: the World Magnetic Model 2025 and EGM96. The iPhone compass rule was measured by [darianwwu](https://github.com/AR-js-org/locar.js/pull/39). Typeface: [B612](https://github.com/polarsys/b612) (OFL), made for Airbus cockpits.
