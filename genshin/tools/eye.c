/* Finds the game's small round map on the big one. Everything works on "features": the colours of a picture with
   their local average and contrast taken out, so a dark TV, a yellow lamp or a different camera change little.
   Compiled to WebAssembly for the phone (tools/build-eye.sh) and natively for the tests. */
#include <stdint.h>
#define OUT __attribute__((visibility("default")))
typedef uint8_t u8; typedef int8_t i8; typedef int32_t i32; typedef uint32_t u32;

/* ---------- memory: one heap that only grows, with marks to go back to ---------- */
#ifdef __wasm__
extern u8 __heap_base;
static u8 *top = &__heap_base;
OUT void *grab(u32 n) {
  u8 *p = (u8 *)(((u32)top + 15) & ~15u); top = p + n;
  u32 have = __builtin_wasm_memory_size(0), want = ((u32)top + 65535) >> 16;
  if (want > have && __builtin_wasm_memory_grow(0, want - have) == (unsigned long)-1) { top = p; return 0; }
  return p;
}
OUT u32 mark(void) { return (u32)top; }
OUT void release(u32 m) { top = (u8 *)m; }
void *memset(void *d, int c, unsigned long n) { u8 *p = d; while (n--) *p++ = (u8)c; return d; }
void *memcpy(void *d, const void *s, unsigned long n) { u8 *p = d; const u8 *q = s; while (n--) *p++ = *q++; return d; }
#else
#include <stdlib.h>
#include <string.h>
static u8 *pool, *top; 
OUT void *grab(uint64_t n) { if (!pool) { pool = top = malloc(3000000000ull); } u8 *p = (u8 *)(((uintptr_t)top + 63) & ~(uintptr_t)63); top = p + n; return p; }
OUT uint64_t mark(void) { if (!pool) grab(1); return top - pool; }
OUT void release(uint64_t m) { top = pool + m; }
#endif
static inline float fsqrt(float x) { return __builtin_sqrtf(x); }
static inline float fabs1(float x) { return __builtin_fabsf(x); }
static inline int imin(int a, int b) { return a < b ? a : b; }
static inline int imax(int a, int b) { return a > b ? a : b; }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }

/* ---------- colours: Lab, through tables ---------- */
static float LIN[256], CB[4097]; static int ready;
static float cbrt1(float x) { float y = x < .01f ? .2f : .6f; for (int i = 0; i < 12; i++) y = (2 * y + x / (y * y)) / 3; return y; }
static float pow24(float x) { /* x^2.4 = x^2 * x^.4, with x^.4 = (x^2)^(1/5) by Newton */
  float t = x * x, y = .5f + .5f * x; for (int i = 0; i < 30; i++) { float y4 = y * y * y * y; y = (4 * y + t / y4) / 5; } return t * y; }
static void setup(void) {
  if (ready) return; ready = 1;
  for (int i = 0; i < 256; i++) { float v = i / 255.f; LIN[i] = v <= .04045f ? v / 12.92f : pow24((v + .055f) / 1.055f); }
  for (int i = 0; i <= 4096; i++) { float t = i / 4096.f; CB[i] = t > .008856f ? cbrt1(t) : 7.787f * t + 16.f / 116; }
}
static inline float fl(float t) { t = clampf(t, 0, 1) * 4095.99f; int i = (int)t; float f = t - i; return CB[i] + (CB[i + 1] - CB[i]) * f; }

/* ---------- blur: three boxes, close enough to a Gaussian ---------- */
static void boxes(float s, int *r) { /* half widths of three boxes with the same spread as a Gaussian of size s */
  float ideal = fsqrt(4 * s * s + 1); int lo = (int)ideal; if (!(lo & 1)) lo--; int hi = lo + 2;
  float m = (12 * s * s - 3 * lo * lo - 12 * lo - 9) / (-4 * lo - 4); int k = (int)(m + .5f);
  for (int i = 0; i < 3; i++) r[i] = ((i < k ? lo : hi) - 1) / 2;
}
static void down(const float *a, float *b, int w, int h, int r, float *acc) { /* box over columns, edges repeat */
  float k = 1.f / (2 * r + 1);
  for (int x = 0; x < w; x++) acc[x] = a[x] * (r + 1);
  for (int y = 1; y <= r; y++) { const float *p = a + (long)imin(y, h - 1) * w; for (int x = 0; x < w; x++) acc[x] += p[x]; }
  for (int y = 0; y < h; y++) {
    float *q = b + (long)y * w; const float *in = a + (long)imin(y + r + 1, h - 1) * w, *out = a + (long)imax(y - r, 0) * w;
    for (int x = 0; x < w; x++) { q[x] = acc[x] * k; acc[x] += in[x] - out[x]; }
  }
}
static void turn(const float *a, float *b, int w, int h) { /* transpose in small blocks */
  for (int Y = 0; Y < h; Y += 16) for (int X = 0; X < w; X += 16)
    for (int y = Y; y < imin(Y + 16, h); y++) for (int x = X; x < imin(X + 16, w); x++) b[(long)x * h + y] = a[(long)y * w + x];
}
/* t1, t2: room for w*h floats each; acc: room for max(w, h) */
static void blur(const float *a, float *o, int w, int h, float s, float *t1, float *t2, float *acc) {
  int r[3]; boxes(s, r);
  down(a, t1, w, h, r[0], acc); down(t1, t2, w, h, r[1], acc); down(t2, t1, w, h, r[2], acc);
  turn(t1, t2, w, h); down(t2, t1, h, w, r[0], acc); down(t1, t2, h, w, r[1], acc); down(t2, t1, h, w, r[2], acc); turn(t1, o, h, w);
}

/* ---------- features ---------- */
#define Q 40.f /* one step of a stored feature is 1/40 */
static const float EPS[3] = {3.f, 2.f, 2.f}, WCH[3] = {1.f, .7f, .7f};
/* rgba: w*h pixels. s: blur in pixels. disc > 0: only pixels closer than disc*w/2 to the middle count (the small map is
   round). out: 3 planes of w*h. */
OUT void feats(const u8 *rgba, int w, int h, float s, float disc, i8 *out) {
  setup(); long n = (long)w * h;
#ifdef __wasm__
  u32
#else
  uint64_t
#endif
  m = mark(); float *p[3], *t1 = grab(4 * n), *t2 = grab(4 * n), *acc = grab(4 * (w + h) + 64), *mean = grab(4 * n), *var = grab(4 * n), *wt = 0, *ws = 0;
  for (int c = 0; c < 3; c++) p[c] = grab(4 * n);
  for (long i = 0; i < n; i++) {
    float r = LIN[rgba[4 * i]], g = LIN[rgba[4 * i + 1]], b = LIN[rgba[4 * i + 2]];
    float X = fl((.4124f * r + .3576f * g + .1805f * b) / .9505f), Y = fl(.2126f * r + .7152f * g + .0722f * b), Z = fl((.0193f * r + .1192f * g + .9505f * b) / 1.089f);
    p[0][i] = 2.55f * (116 * Y - 16); p[1][i] = 500 * (X - Y); p[2][i] = 200 * (Y - Z);
  }
  if (disc > 0) {
    wt = grab(4 * n); ws = grab(4 * n); float R = disc * w / 2, cx = (w - 1) / 2.f, cy = (h - 1) / 2.f;
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) wt[(long)y * w + x] = clampf(R - fsqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) + .5f, 0, 1);
    blur(wt, ws, w, h, s, t1, t2, acc); for (long i = 0; i < n; i++) ws[i] = 1 / (ws[i] + 1e-4f);
  }
  for (int c = 0; c < 3; c++) {
    float *a = p[c], e = EPS[c], g = Q * WCH[c]; i8 *o = out + c * n;
    if (wt) { for (long i = 0; i < n; i++) var[i] = a[i] * wt[i]; blur(var, mean, w, h, s, t1, t2, acc); for (long i = 0; i < n; i++) mean[i] *= ws[i]; }
    else blur(a, mean, w, h, s, t1, t2, acc);
    for (long i = 0; i < n; i++) { float d = a[i] - mean[i]; a[i] = d; mean[i] = wt ? d * d * wt[i] : d * d; }
    blur(mean, var, w, h, s, t1, t2, acc); if (wt) for (long i = 0; i < n; i++) var[i] *= ws[i];
    for (long i = 0; i < n; i++) { float v = a[i] / (fsqrt(var[i] > 0 ? var[i] : 0) + e) * g; v = clampf(v, -127, 127); o[i] = (i8)(v < 0 ? v - .5f : v + .5f); }
  }
  release(m);
}

/* ---------- cutting the small map out of the camera picture ---------- */
/* The camera picture (W x H rgba). The point (u,v) of the cut (d x d, from -1 to 1 across the small map) is at
   c + S (u,v) in the picture; S is in pixels. Pixels are averaged over the area they cover, so TV pixels don't flicker. */
OUT void cut(const u8 *img, int W, int H, float cx, float cy, float a, float b, float c, float e, int d, float grow, u8 *out) {
  float st = 2.f * grow / d; float ux = a * st, uy = c * st, vx = b * st, vy = e * st; /* step along the cut, in picture pixels */
  float lu = fsqrt(ux * ux + uy * uy), lv = fsqrt(vx * vx + vy * vy); int nu = imin(imax((int)(lu * 1.6f + .9f), 1), 12), nv = imin(imax((int)(lv * 1.6f + .9f), 1), 12); float k = 1.f / (nu * nv);
  for (int y = 0; y < d; y++) for (int x = 0; x < d; x++) {
    float r = 0, g = 0, bl = 0;
    for (int j = 0; j < nv; j++) for (int i = 0; i < nu; i++) {
      /* samples spread over 1.5 cells: a soft edge instead of a hard one */
      float p = x - (d - 1) / 2.f + ((i + .5f) / nu - .5f) * 1.5f, q = y - (d - 1) / 2.f + ((j + .5f) / nv - .5f) * 1.5f, X = cx + p * ux + q * vx, Y = cy + p * uy + q * vy;
      X = clampf(X, 0, W - 1.001f); Y = clampf(Y, 0, H - 1.001f); int xi = (int)X, yi = (int)Y; float fx = X - xi, fy = Y - yi; const u8 *s = img + 4 * ((long)yi * W + xi), *t = s + 4 * W;
      float w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
      r += s[0] * w0 + s[4] * w1 + t[0] * w2 + t[4] * w3; g += s[1] * w0 + s[5] * w1 + t[1] * w2 + t[5] * w3; bl += s[2] * w0 + s[6] * w1 + t[2] * w2 + t[6] * w3;
    }
    u8 *o = out + 4 * ((long)y * d + x); o[0] = (u8)(r * k + .5f); o[1] = (u8)(g * k + .5f); o[2] = (u8)(bl * k + .5f); o[3] = 255;
  }
}

/* ---------- comparing ---------- */
/* The ring that counts: not the arrow in the middle, not the soft edge */
typedef struct { int d, n; i32 *run; int runs; } Ring; /* runs: row, from, to */
static void ringOf(Ring *g, int d, float in, float outr) {
  g->d = d; g->n = 0; g->runs = 0; g->run = grab(4 * 3 * 2 * d + 64); float c = (d - 1) / 2.f, R = d / 2.f;
  for (int y = 0; y < d; y++) { int from = -1;
    for (int x = 0; x <= d; x++) { float r = fsqrt((x - c) * (x - c) + (y - c) * (y - c)) / R; int on = x < d && r > in && r < outr;
      if (on) { g->n++; if (from < 0) from = x; } else if (from >= 0) { i32 *q = g->run + 3 * g->runs++; q[0] = y; q[1] = from; q[2] = x; from = -1; } } }
}
/* How lively the map is under the ring decides how much a score is worth. Worked out row by row with running sums, only on
   every second pixel of every second row (it changes slowly) and filled in between. */
typedef struct { const i8 *map; long n; int w, h, d, next; const Ring *g; i32 *s1, *s2; } Live;
static void liveRow(Live *L, int Y, int x0, int x1, float *o) { /* 1 / liveliness for x0..x1 in steps of 2; rows must go up */
  int d = L->d, w = L->w; const Ring *g = L->g; if (L->next < Y) L->next = Y;
  for (; L->next < Y + d; L->next++) { int k = L->next % d; for (int c = 0; c < 3; c++) { const i8 *p = L->map + c * L->n + (long)L->next * w; i32 *a = L->s1 + (long)(c * d + k) * (w + 1), *b = L->s2 + (long)(c * d + k) * (w + 1), A = 0, B = 0; a[0] = b[0] = 0; for (int x = 0; x < w; x++) { A += p[x]; B += p[x] * p[x]; a[x + 1] = A; b[x + 1] = B; } } }
  int m = (x1 - x0) / 2 + 1; for (int i = 0; i < m; i++) o[i] = 0;
  for (int c = 0; c < 3; c++) { i32 S[512], T[512];
    for (int at = 0; at < m; at += 512) { int e = imin(512, m - at); for (int i = 0; i < e; i++) S[i] = T[i] = 0;
      for (int q = 0; q < g->runs; q++) { const i32 *r = g->run + 3 * q; long j = (long)(c * d + (Y + r[0]) % d) * (w + 1) + x0 + 2 * at; const i32 *a1 = L->s1 + j + r[1], *a2 = L->s1 + j + r[2], *b1 = L->s2 + j + r[1], *b2 = L->s2 + j + r[2]; for (int i = 0; i < e; i++) { S[i] += a2[2 * i] - a1[2 * i]; T[i] += b2[2 * i] - b1[2 * i]; } }
      for (int i = 0; i < e; i++) o[at + i] += T[i] - (float)S[i] * S[i] / g->n; } }
}
#define FLOOR .08f /* plainer than this: nothing to compare */
typedef struct { int d, n; int16_t *t; float norm; Ring g; } Tpl;
/* the cut's features inside the ring, each colour with average 0; 16-bit so that sums can be done eight at a time */
static void tplOf(Tpl *t, const i8 *f, int d, float in, float outr) {
  ringOf(&t->g, d, in, outr); int P = (d + 7) & ~7; t->d = d; t->t = grab(2 * 3 * (long)P * d); float e2 = 0;
  for (int i = 0; i < 3 * P * d; i++) t->t[i] = 0;
  for (int c = 0; c < 3; c++) { float s = 0; for (int i = 0; i < t->g.runs; i++) { const i32 *r = t->g.run + 3 * i; for (int x = r[1]; x < r[2]; x++) s += f[(c * d + r[0]) * d + x]; } s /= t->g.n;
    for (int i = 0; i < t->g.runs; i++) { const i32 *r = t->g.run + 3 * i; for (int x = r[1]; x < r[2]; x++) { float v = f[(c * d + r[0]) * d + x] - s; int q = (int)(v < 0 ? v - .5f : v + .5f); t->t[(c * d + r[0]) * P + x] = (int16_t)q; e2 += (float)q * q; } } }
  t->norm = e2 > 0 ? 1 / fsqrt(e2) : 0;
}
#ifdef __wasm_simd128__
#include <wasm_simd128.h>
#endif
static inline i32 dot(const Tpl *t, const i8 *map, long n, int w, long at) {
  int d = t->d, P = (d + 7) & ~7;
#ifdef __wasm_simd128__
  v128_t s = wasm_i32x4_splat(0);
  for (int c = 0; c < 3; c++) for (int y = 0; y < d; y++) { const int16_t *a = t->t + (c * d + y) * P; const i8 *b = map + c * n + at + (long)y * w; for (int x = 0; x < P; x += 8) s = wasm_i32x4_add(s, wasm_i32x4_dot_i16x8(wasm_v128_load(a + x), wasm_i16x8_load8x8(b + x))); }
  s = wasm_i32x4_add(s, wasm_i32x4_shuffle(s, s, 2, 3, 0, 1)); s = wasm_i32x4_add(s, wasm_i32x4_shuffle(s, s, 1, 0, 3, 2)); return wasm_i32x4_extract_lane(s, 0);
#else
  i32 s = 0; for (int c = 0; c < 3; c++) for (int y = 0; y < d; y++) { const int16_t *a = t->t + (c * d + y) * P; const i8 *b = map + c * n + at + (long)y * w; for (int x = 0; x < d; x++) s += a[x] * b[x]; }
  return s;
#endif
}
/* 1 / liveliness at one place, worked out directly: for the few places that a closer look needs */
static float live1(const Ring *g, const i8 *map, long n, int w, long at, float floor2) {
  float v = 0; int d = g->d; (void)d;
  for (int c = 0; c < 3; c++) { i32 S = 0, T = 0; const i8 *p = map + c * n + at; for (int i = 0; i < g->runs; i++) { const i32 *r = g->run + 3 * i; const i8 *q = p + (long)r[0] * w; i32 a = 0, b = 0; for (int x = r[1]; x < r[2]; x++) { a += q[x]; b += q[x] * q[x]; } S += a; T += b; } v += T - (float)S * S / g->n; }
  v /= g->n * Q * Q; return v < floor2 ? 0 : 1 / fsqrt(v * g->n);
}
/* Looks in x0..x1, y0..y1 (for the cut's corner) and gives the best K places, at least `apart` pixels from each other:
   out = K x (score, x, y). map planes need 8 spare bytes at the end. */
OUT int search(const i8 *map, int w, int h, const i8 *f, int d, float in, float outr, int x0, int y0, int x1, int y1, int apart, int K, float *out) {
#ifdef __wasm__
  u32
#else
  uint64_t
#endif
  m = mark(); Tpl t; tplOf(&t, f, d, in, outr); long n = (long)w * h; int ow = w - d + 1, oh = h - d + 1, got = 0;
  x0 = imax(x0, 0); y0 = imax(y0, 0); x1 = imin(x1, ow - 1); y1 = imin(y1, oh - 1); if (x0 > x1 || y0 > y1 || t.norm == 0) { release(m); return 0; }
  int bw = x1 - x0 + 1, big = (long)bw * (y1 - y0 + 1) > 4000, half = bw / 2 + 2; float *row = grab(4 * 3 * (long)bw), *va = 0, *vb = 0; Live L = {map, n, w, h, d, y0, &t.g, 0, 0}; int doneB = -1;
  if (big) { L.s1 = grab(4 * (w + 1) * 3 * (long)d); L.s2 = grab(4 * (w + 1) * 3 * (long)d); va = grab(4 * half + 64); vb = grab(4 * half + 64); }
  for (int i = 0; i < 3 * bw; i++) row[i] = -1;
  float low = -1, per = t.norm / Q, floorv = FLOOR * t.g.n * Q * Q, scale = Q * Q;
  for (int y = y0; y <= y1 + 1; y++) {
    float *cur = row + (long)(y % 3) * bw, *mid = row + (long)((y + 2) % 3) * bw, *old = row + (long)((y + 1) % 3) * bw;
    if (y > y1) for (int x = 0; x < bw; x++) cur[x] = -1;
    else if (big) {
      int odd = (y - y0) & 1; if (!odd) { float *s = va; va = vb; vb = s; if (doneB < 0) liveRow(&L, y, x0, x1, va); int e = imin(y + 2, y1); if (e == y) for (int i = 0; i < half - 1; i++) vb[i] = va[i]; else liveRow(&L, e, x0, x1, vb); doneB = e; va[(x1 - x0) / 2 + 1] = va[(x1 - x0) / 2]; vb[(x1 - x0) / 2 + 1] = vb[(x1 - x0) / 2]; }
      for (int x = 0; x < bw; x++) { int i = x >> 1; float v = x & 1 ? (va[i] + va[i + 1]) * .5f : va[i]; if (odd) v = (v + (x & 1 ? (vb[i] + vb[i + 1]) * .5f : vb[i])) * .5f; cur[x] = v < floorv ? -1 : dot(&t, map, n, w, (long)y * w + x + x0) * per / fsqrt(v / scale); }
    } else for (int x = 0; x < bw; x++) { long at = (long)y * w + x + x0; float v = live1(&t.g, map, n, w, at, FLOOR); cur[x] = v > 0 ? dot(&t, map, n, w, at) * v * per : -1; }
    if (y == y0) continue;
    for (int x = 0; x < bw; x++) {
      float s = mid[x]; if (s <= low || s < .05f) continue;
      if ((x && (mid[x - 1] > s || cur[x - 1] > s || old[x - 1] > s)) || (x < bw - 1 && (mid[x + 1] > s || cur[x + 1] > s || old[x + 1] > s)) || cur[x] > s || old[x] > s) continue;
      int X = x + x0, Y = y - 1, i, drop = 0; /* keep the list sorted, one entry per neighbourhood */
      for (i = 0; i < got; i++) { float dx = out[3 * i + 1] - X, dy = out[3 * i + 2] - Y; if (dx * dx + dy * dy < apart * apart) { if (out[3 * i] >= s) { drop = 1; break; } for (int j = i; j < got - 1; j++) for (int q = 0; q < 3; q++) out[3 * j + q] = out[3 * j + 3 + q]; got--; i--; } }
      if (drop) continue;
      for (i = imin(got, K - 1); i > 0 && out[3 * i - 3] < s; i--) for (int q = 0; q < 3; q++) out[3 * i + q] = out[3 * i - 3 + q];
      if (i < K && (i < got || got < K)) { out[3 * i] = s; out[3 * i + 1] = X; out[3 * i + 2] = Y; if (got < K) got++; }
      if (got == K) low = out[3 * K - 3];
    }
  }
  release(m); return got;
}

/* ---------- lining up: how the cut must be stretched, turned and moved to lie on the map ---------- */
static int solve(double *A, double *b, int n) { /* Gauss with pivots, A is n x n */
  for (int i = 0; i < n; i++) { int p = i; for (int j = i + 1; j < n; j++) if ((A[j * n + i] < 0 ? -A[j * n + i] : A[j * n + i]) > (A[p * n + i] < 0 ? -A[p * n + i] : A[p * n + i])) p = j;
    double v = A[p * n + i]; if (v < 1e-9 && v > -1e-9) return 0; if (p != i) { for (int k = 0; k < n; k++) { double t = A[p * n + k]; A[p * n + k] = A[i * n + k]; A[i * n + k] = t; } double t = b[p]; b[p] = b[i]; b[i] = t; }
    for (int j = i + 1; j < n; j++) { double f = A[j * n + i] / A[i * n + i]; if (f == 0) continue; for (int k = i; k < n; k++) A[j * n + k] -= f * A[i * n + k]; b[j] -= f * b[i]; } }
  for (int i = n - 1; i >= 0; i--) { for (int k = i + 1; k < n; k++) b[i] -= A[i * n + k] * b[k]; b[i] /= A[i * n + i]; }
  return 1;
}
/* cut, map: features, both d x d, already roughly on top of each other. w (6 numbers) is where a map pixel (x, y from the
   middle, in units of d/2) lies in the cut: X = w0 x + w1 y + w2, Y = w3 x + w4 y + w5. Starts from the w given, `soft` holds
   the shape back towards it. Gives back how alike they are in the end (-1..1). */
OUT float align(const i8 *cutf, const i8 *mapf, int d, float in, float outr, int rounds, float soft, float *w) {
#ifdef __wasm__
  u32
#else
  uint64_t
#endif
  m = mark(); Ring g; ringOf(&g, d, in, outr); int n = d * d; float R = d / 2.f, c0 = (d - 1) / 2.f, start[6], score = -1, lim = 1e9f; for (int i = 0; i < 6; i++) start[i] = w[i];
  for (int round = 0; round <= rounds; round++) {
    double A[100] = {0}, B[10] = {0}, sii = 0, stt = 0, sit = 0, si[3] = {0}, st[3] = {0}; double nn = 0, dev = 0, gain = 0; (void)gain;
    for (int i = 0; i < g.runs; i++) { const i32 *r = g.run + 3 * i; float y = (r[0] - c0) / R;
      for (int px = r[1]; px < r[2]; px++) { float x = (px - c0) / R, X = (w[0] * x + w[1] * y + w[2]) * R + c0, Y = (w[3] * x + w[4] * y + w[5]) * R + c0; if (!(X >= 1 && Y >= 1 && X < d - 2.01f && Y < d - 2.01f)) continue;
        int xi = (int)X, yi = (int)Y; float fx = X - xi, fy = Y - yi, w00 = (1 - fx) * (1 - fy), w01 = fx * (1 - fy), w10 = (1 - fx) * fy, w11 = fx * fy; float v[3], gx[3], gy[3], t[3]; 
        for (int c = 0; c < 3; c++) { const i8 *p = cutf + c * n + yi * d + xi; float a = p[0], b = p[1], e = p[d], f = p[d + 1];
          v[c] = a * w00 + b * w01 + e * w10 + f * w11; gx[c] = ((b - p[-1]) * w00 + (p[2] - a) * w01 + (f - p[d - 1]) * w10 + (p[d + 2] - e) * w11) * .5f * R; gy[c] = ((e - p[-d]) * w00 + (f - p[1 - d]) * w01 + (p[2 * d] - a) * w10 + (p[2 * d + 1] - b) * w11) * .5f * R; t[c] = mapf[c * n + r[0] * d + px]; }
        for (int c = 0; c < 3; c++) { sii += v[c] * v[c]; stt += t[c] * t[c]; sit += v[c] * t[c]; si[c] += v[c]; st[c] += t[c]; } nn++;
        /* symbols and the arrow don't fit the map: the further off a pixel is, the less it counts */
        float off = 0; for (int c = 0; c < 3; c++) off += fabs1(t[c] - v[c]); dev += off; float k = off > lim ? lim / off : 1;
        for (int c = 0; c < 3; c++) { double J[10] = {gx[c] * x, gx[c] * y, gx[c], gy[c] * x, gy[c] * y, gy[c], v[c], c == 0, c == 1, c == 2}; for (int a = 0; a < 10; a++) { if (J[a] == 0) continue; for (int b = a; b < 10; b++) A[a * 10 + b] += k * J[a] * J[b]; B[a] += k * J[a] * t[c]; } } } }
    if (nn < 40) { release(m); return -1; }
    double ii = sii, tt = stt, it = sit; for (int c = 0; c < 3; c++) { ii -= si[c] * si[c] / nn; tt -= st[c] * st[c] / nn; it -= si[c] * st[c] / nn; }
    score = ii > 0 && tt > 0 ? (float)(it / (double)fsqrt((float)ii) / (double)fsqrt((float)tt)) : -1; if (round == rounds) break; lim = 1.2f * (float)(dev / nn);
    /* the shape can't be far from what it was: a weak spring on the four stretch numbers */
    double hold = soft * nn * Q * Q, gg = tt > 0 && ii > 0 ? it / ii : 1; if (gg < .2) gg = .2;
    for (int a = 0; a < 10; a++) for (int b = 0; b < a; b++) A[a * 10 + b] = A[b * 10 + a];
    static const int SH[4] = {0, 1, 3, 4}; for (int q = 0; q < 4; q++) { int a = SH[q]; A[a * 10 + a] += hold; B[a] += hold * (start[a] - w[a]) * gg; }
    if (!solve(A, B, 10) || B[6] < .05) break; float most = 0; for (int a = 0; a < 6; a++) { float s = clampf((float)(B[a] / B[6]), -.06f, .06f); w[a] += s; if (fabs1(s) > most) most = fabs1(s); } if (most < .0006f) { rounds = round + 1; }
  }
  release(m); return score;
}

/* Does the likeness come from everywhere, or only from one spot? Scores for eight slices of the ring, -1 where the map is plain. */
OUT void slices(const i8 *cutf, const i8 *mapf, int d, float in, float outr, float *out) {
  double s[8][3][5]; int n[8] = {0}; for (int a = 0; a < 8; a++) for (int c = 0; c < 3; c++) for (int k = 0; k < 5; k++) s[a][c][k] = 0;
  float c0 = (d - 1) / 2.f, R = d / 2.f; int N = d * d;
  for (int y = 0; y < d; y++) for (int x = 0; x < d; x++) { float u = x - c0, v = y - c0, r = fsqrt(u * u + v * v) / R; if (r <= in || r >= outr) continue;
    int a = (u < 0 ? 4 : 0) + (v < 0 ? 2 : 0) + (fabs1(u) < fabs1(v) ? 1 : 0); n[a]++; for (int c = 0; c < 3; c++) { double p = cutf[c * N + y * d + x], q = mapf[c * N + y * d + x], *t = s[a][c]; t[0] += p; t[1] += q; t[2] += p * p; t[3] += q * q; t[4] += p * q; } }
  for (int a = 0; a < 8; a++) { double pp = 0, qq = 0, pq = 0; for (int c = 0; c < 3; c++) { double *t = s[a][c]; pp += t[2] - t[0] * t[0] / n[a]; qq += t[3] - t[1] * t[1] / n[a]; pq += t[4] - t[0] * t[1] / n[a]; }
    double low = .06 * n[a] * Q * Q; if (qq < low) { out[a] = -1; continue; } if (pp < low) pp = low; out[a] = (float)(pq / ((double)fsqrt((float)pp) * (double)fsqrt((float)qq))); }
}

/* The arrow that stands for the player: bright cyan and always exactly in the middle of the small map, while everything else there
   moves along with the player. So the cyan of many pictures is averaged (acc, d x d, `keep` = how much of the old average stays)
   and the spot that remains is the arrow. im: a cut (d x d rgba) with room around the middle. hx,hy: where it is expected, reach: how
   far from there it may be (all in units of d/2). out: x, y, how clearly it stands out, its width, its area. */
OUT int arrow(const u8 *im, int d, float keep, float hx, float hy, float reach, float *acc, float *out) {
  float c = (d - 1) / 2.f, R = d / 2.f, lim = reach * R, mx = c + hx * R, my = c + hy * R; int n = d * d;
  for (int i = 0; i < n; i++) { const u8 *p = im + 4 * i; int r = p[0], g = p[1], b = p[2]; float v = imin(g, b) - r - .5f * imax(b - g, 0) - 1.6f * imax(g - b, 0); if (v < 0) v = 0; acc[i] = acc[i] * keep + v * (1 - keep); }
  float top = 0; int at = -1; double sum = 0; int cnt = 0; /* the peak, a little better the nearer it is to the expected place */
  for (int y = 1; y < d - 1; y++) for (int x = 1; x < d - 1; x++) { float e = ((x - mx) * (x - mx) + (y - my) * (y - my)) / (lim * lim); if (e >= 1) continue; int i = y * d + x; float v = (acc[i] * 2 + acc[i - 1] + acc[i + 1] + acc[i - d] + acc[i + d]) / 6; sum += v; cnt++; v *= 1 - .4f * e; if (v > top) { top = v; at = i; } }
  if (at < 0) return 0; float mean = (float)(sum / cnt), peak = (acc[at] * 2 + acc[at - 1] + acc[at + 1] + acc[at - d] + acc[at + d]) / 6, cut = mean + (peak - mean) * .5f; if (peak - mean < 14) return 0;
  /* only what hangs together with the peak */
#ifdef __wasm__
  u32
#else
  uint64_t
#endif
  m = mark(); u8 *seen = grab(n); i32 *st = grab(4 * n + 64); for (int i = 0; i < n; i++) seen[i] = 0; int top1 = 0, area = 0; st[top1++] = at; seen[at] = 1; float sx = 0, sy = 0, sw = 0, sq = 0;
  while (top1) { int i = st[--top1], x = i % d, y = i / d; float w = acc[i] - cut * .8f; sx += w * x; sy += w * y; sq += w * (x * x + y * y); sw += w; area++;
    if (x > 0 && !seen[i - 1] && acc[i - 1] > cut) seen[st[top1++] = i - 1] = 1; if (x < d - 1 && !seen[i + 1] && acc[i + 1] > cut) seen[st[top1++] = i + 1] = 1; if (y > 0 && !seen[i - d] && acc[i - d] > cut) seen[st[top1++] = i - d] = 1; if (y < d - 1 && !seen[i + d] && acc[i + d] > cut) seen[st[top1++] = i + d] = 1; }
  release(m); sx /= sw; sy /= sw; float q = sq / sw - sx * sx - sy * sy;
  out[0] = (sx - c) / R; out[1] = (sy - c) / R; out[2] = (peak - mean) / 255; out[3] = fsqrt(q > 0 ? q : 0) / R; out[4] = area / (float)n; return 1;
}
