// A pretend sky over Manila Bay for trying the app without the internet: real flight numbers and routes, made-up positions.
const FT = 0.3048, KT = 0.514444;
// flight, registration, type, where it is at the start (km east and north of the airport), feet, knots, track, feet per minute
const LIST = [
  ['PAL730', 'RP-C7777', 'B77W', -16, -1.5, 5300, 269, 251, 2000], ['CSN3091', 'B-303N', 'A20N', 18, 9, 2900, 172, 243, -850], ['CEB555', 'RP-C4152', 'A20N', 9, -22, 6850, 290, 172, 1900],
  ['CEB2902', 'RP-C3349', 'A321', 31, -13, 5200, 214, 288, -900], ['PAL428', 'RP-C9930', 'A21N', 24, 41, 21500, 402, 32, 1500], ['JAL746', 'JA702J', 'B772', -30, 62, 31000, 455, 28, 300],
  ['SIA915', '9V-SHN', 'A359', -52, -31, 24000, 440, 214, 1100], ['UAE333', 'A6-EPG', 'B77W', 46, 22, 9800, 260, 262, -1200], ['APG212', 'RP-C8987', 'A320', 6, 33, 15500, 370, 195, -1400],
  ['CPA907', 'B-LBK', 'A35K', -75, 48, 37000, 471, 142, 0], ['KAL623', 'HL7205', 'A21N', 12, 78, 35000, 448, 201, -200], ['EVA278', 'B-16701', 'B77W', 61, 66, 33000, 460, 352, 0],
  ['FDX5011', 'N869FD', 'B77L', -24, 38, 12800, 310, 170, -1500], ['', 'RP-C2868', 'EC30', 3.2, -5.5, 900, 95, 20, 0], ['RPC1172', 'RP-C1172', 'C172', -9, -14, 2100, 98, 80, 0],
  ['QTR932', 'A7-BEV', 'B77W', 88, -40, 38000, 490, 305, 0], ['PAL9999', 'RP-C8764', 'A320', 40, -60, 26000, 420, 330, -900], ['CEB1804', 'RP-C4100', 'A320', -5, -9, 0, 12, 60, 0],
];
const t0 = Date.now();
export const HOME = { lat: 14.5086, lon: 121.02 };
/** A sky as full as Tokyo's: most of it far away and low, some without a flight number. */
export function crowd(now = Date.now()) {
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, who = ['ANA', 'JAL', 'SKY', 'KAL', 'SFJ', 'CPA', 'JJP', 'APJ'], t = (now - t0) / 1000 % 600;
  return { msg: 'No error', now, ac: Array.from({ length: 64 }, (_, i) => {
    const d = 8 + r() ** 0.6 * 100, a = r() * 6.283, k = r() * 360, kt = 260 + r() * 220, go = kt * KT * t / 1000, n = d * Math.cos(a) + go * Math.cos(k * Math.PI / 180), e = d * Math.sin(a) + go * Math.sin(k * Math.PI / 180), ft = d < 30 ? 2500 + r() * 9000 : 9000 + r() * 30000, f = r();
    return { hex: (0x840000 + i * 11).toString(16), flight: f < 0.12 ? '@@@@@@@@' : f < 0.24 ? `JA${800 + i}E ` : `${who[i % 8]}${10 + i * 7}`.padEnd(8), r: `JA${800 + i}A`, t: ['B738', 'A20N', 'DH8D', 'B789', 'A35K'][i % 5], alt_baro: Math.round(ft / 25) * 25, alt_geom: Math.round(ft / 25) * 25 + 300, gs: kt, track: k, track_rate: 0, geom_rate: Math.round((r() - 0.5) * 3000), category: 'A3', lat: 35.6717 + n / 111.19, lon: 139.765 + e / (111.19 * Math.cos(35.6717 * Math.PI / 180)), seen_pos: 1, seen: 0.1 };
  }) };
}
export function traffic(now = Date.now(), late = 1.2) {
  const s = (now - t0) / 1000 % 240 - late; // starts over every four minutes
  return {
    msg: 'No error', now, total: LIST.length,
    ac: LIST.map(([flight, r, t, e, n, ft, kt, k, fpm], i) => {
      const w = i === 1 ? 0.25 : 0, a = (k + w * s) * Math.PI / 180, d = kt * KT * s / 1000, alt = Math.max(0, ft + fpm * s / 60);
      const north = n + d * Math.cos((k + w * s / 2) * Math.PI / 180), east = e + d * Math.sin((k + w * s / 2) * Math.PI / 180);
      return { hex: (0x758000 + i * 37).toString(16), type: 'adsb_icao', flight: flight.padEnd(8), r, t, desc: 'X', alt_baro: ft ? Math.round(alt / 25) * 25 : 'ground', alt_geom: ft ? Math.round(alt / 25) * 25 + 250 : undefined, gs: kt, track: (a * 180 / Math.PI + 360) % 360, track_rate: w, geom_rate: ft ? fpm : undefined, category: 'A3', lat: HOME.lat + north / 111.19, lon: HOME.lon + east / (111.19 * Math.cos(HOME.lat * Math.PI / 180)), seen_pos: late, seen: 0.1 };
    }),
  };
}
export { FT, KT };
