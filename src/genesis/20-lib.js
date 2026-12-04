/* ============================================================
   Genesis, part 2: the building blocks both programs share.
   GLSL for the graphics card, and the same maths in JavaScript so
   the computer can feel the world (walking, carving, bouncing).
   Each function here is a shape or an operation; the generated
   code is made of calls to these.
   ============================================================ */
const LIB_GLSL = `
float sdBox(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdCyl(vec3 p, float r, float h) { vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
float sdTor(vec3 p, float R, float r) { return length(vec2(length(p.xz) - R, p.y)) - r; }
float sdHex(vec3 p, float r, float h) { const vec3 k = vec3(-0.8660254, 0.5, 0.57735027); p = abs(p); p.xy -= 2.0 * min(dot(k.xy, p.xy), 0.0) * k.xy; vec2 d = vec2(length(p.xy - vec2(clamp(p.x, -k.z * r, k.z * r), r)) * sign(p.y - r), p.z - h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
float sdCross(vec3 p, float w) { vec3 a = abs(p); return min(max(a.x, a.y), min(max(a.y, a.z), max(a.z, a.x))) - w; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
vec2 opU(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
vec2 opSU(vec2 a, vec2 b, float k) { float h = clamp(0.5 + 0.5 * (b.x - a.x) / k, 0.0, 1.0); return vec2(smin(a.x, b.x, k), mix(b.y, a.y, h)); }
float stairs(float a, float b, float r, float n) { float s = r / n; float u = b - r; return min(min(a, b), 0.5 * (u + a + abs(mod(u - a + s, 2.0 * s) - s))); }
vec3 rotAx(vec3 p, vec3 k, float a) { float c = cos(a), s = sin(a); return p * c + cross(k, p) * s + k * dot(k, p) * (1.0 - c); }
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y); }
float vnoise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
`;

/* the same, for JavaScript. Points are [x, y, z]. */
const S = {
  fract: (x) => x - Math.floor(x),
  clamp: (x, a, b) => (x < a ? a : x > b ? b : x),
  mix: (a, b, t) => a + (b - a) * t,
  len: (p) => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]),
  box(p, b) {
    const qx = Math.abs(p[0]) - b[0], qy = Math.abs(p[1]) - b[1], qz = Math.abs(p[2]) - b[2];
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0);
  },
  cyl(p, r, h) { const dx = Math.abs(Math.sqrt(p[0] * p[0] + p[2] * p[2])) - r, dy = Math.abs(p[1]) - h; const ox = Math.max(dx, 0), oy = Math.max(dy, 0); return Math.min(Math.max(dx, dy), 0) + Math.sqrt(ox * ox + oy * oy); },
  tor(p, R, r) { const a = Math.sqrt(p[0] * p[0] + p[2] * p[2]) - R; return Math.sqrt(a * a + p[1] * p[1]) - r; },
  hex(p, r, h) {
    const kx = -0.8660254, ky = 0.5, kz = 0.57735027;
    let x = Math.abs(p[0]), y = Math.abs(p[1]); const z = Math.abs(p[2]);
    const t = 2 * Math.min(kx * x + ky * y, 0); x -= t * kx; y -= t * ky;
    const cx = S.clamp(x, -kz * r, kz * r), ex = x - cx, ey = y - r;
    const dx = Math.sqrt(ex * ex + ey * ey) * Math.sign(y - r), dy = z - h;
    const ox = Math.max(dx, 0), oy = Math.max(dy, 0);
    return Math.min(Math.max(dx, dy), 0) + Math.sqrt(ox * ox + oy * oy);
  },
  cross(p, w) { const a = Math.abs(p[0]), b = Math.abs(p[1]), c = Math.abs(p[2]); return Math.min(Math.max(a, b), Math.min(Math.max(b, c), Math.max(c, a))) - w; },
  cap(p, h, r) { const y = p[1] - S.clamp(p[1], -h, h); return Math.sqrt(p[0] * p[0] + y * y + p[2] * p[2]) - r; },
  gyr(p, f, th) { return Math.abs(Math.sin(p[0] * f) * Math.cos(p[1] * f) + Math.sin(p[1] * f) * Math.cos(p[2] * f) + Math.sin(p[2] * f) * Math.cos(p[0] * f)) / f * 0.5 - th; },
  gyrS(p, f, th) { return (Math.sin(p[0] * f) * Math.cos(p[1] * f) + Math.sin(p[1] * f) * Math.cos(p[2] * f) + Math.sin(p[2] * f) * Math.cos(p[0] * f)) / f * 0.5 - th; },
  swz(p, f, th) { return Math.abs(Math.cos(p[0] * f) + Math.cos(p[1] * f) + Math.cos(p[2] * f)) / f * 0.55 - th; },
  smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; },
  smax(a, b, k) { return -S.smin(-a, -b, k); },
  stairs(a, b, r, n) { const s = r / n, u = b - r, m = u - a + s, md = m - 2 * s * Math.floor(m / (2 * s)); return Math.min(Math.min(a, b), 0.5 * (u + a + Math.abs(md - s))); },
  rotAx(p, k, a) {
    const c = Math.cos(a), s = Math.sin(a), d = (k[0] * p[0] + k[1] * p[1] + k[2] * p[2]) * (1 - c);
    return [p[0] * c + (k[1] * p[2] - k[2] * p[1]) * s + k[0] * d, p[1] * c + (k[2] * p[0] - k[0] * p[2]) * s + k[1] * d, p[2] * c + (k[0] * p[1] - k[1] * p[0]) * s + k[2] * d];
  },
  mul(M, p) { return [M[0] * p[0] + M[1] * p[1] + M[2] * p[2], M[3] * p[0] + M[4] * p[1] + M[5] * p[2], M[6] * p[0] + M[7] * p[1] + M[8] * p[2]]; },
  hash3(x, y, z) {
    x = S.fract(x * 0.1031); y = S.fract(y * 0.1031); z = S.fract(z * 0.1031);
    const d = x * (z + 31.32) + y * (y + 31.32) + z * (x + 31.32); x += d; y += d; z += d;
    return S.fract((x + y) * z);
  },
  hash2(x, y) {
    let a = S.fract(x * 0.1031), b = S.fract(y * 0.1031), c = S.fract(x * 0.1031);
    const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d;
    return S.fract((a + b) * c);
  },
  vn2(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = S.hash2(ix, iy), b = S.hash2(ix + 1, iy), c = S.hash2(ix, iy + 1), d = S.hash2(ix + 1, iy + 1);
    return S.mix(S.mix(a, b, fx), S.mix(c, d, fx), fy);
  },
  vn3(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const h = S.hash3, m = S.mix;
    return m(m(m(h(ix, iy, iz), h(ix + 1, iy, iz), fx), m(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), fx), fy),
      m(m(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), fx), m(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), fx), fy), fz);
  },
};
/* a rotation as a 3x3 matrix (rows), from an axis and an angle */
function axisAngle(k, a) {
  const l = Math.hypot(k[0], k[1], k[2]) || 1, x = k[0] / l, y = k[1] / l, z = k[2] / l, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c].map(q4);
}
const norm3 = (k) => { const l = Math.hypot(k[0], k[1], k[2]) || 1; return k.map(v => q4(v / l)); };
