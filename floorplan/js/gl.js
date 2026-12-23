// A small 3D painter: flat, calm colours, thin dark edges, soft shadows on the floor. Sizes in metres, z points up.
const VS = 'attribute vec3 p; attribute vec3 n; attribute vec4 c; attribute float k; uniform mat4 M; varying vec3 vp, vn; varying vec4 vc; varying float vk; void main() { vp = p; vn = n; vc = c; vk = k; gl_Position = M * vec4(p, 1.); }';
const FS = `precision highp float; varying vec3 vp, vn; varying vec4 vc; varying float vk; uniform vec3 L; float h(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
void main() { vec3 c = vc.rgb; if (vk > 2.5) { float a = smoothstep(1., .2, length(vn.xy)); gl_FragColor = vec4(vc.rgb, 1.) * vc.a * a; return; }
  if (vk > .5 && vk < 1.5) { float w = .15; vec2 id = vec2(floor(vp.x / w), 0.); float y = vp.y / 1.4 + h(id) * 5.; id.y = floor(y); float e = min(min(fract(vp.x / w), 1. - fract(vp.x / w)) * w, min(fract(y), 1. - fract(y)) * 1.4); c *= mix(.93, 1.05, h(id)); c *= mix(.86, 1., smoothstep(0., .007, e)); }
  float l = vk > 1.5 ? 1. : .74 + .26 * max(0., dot(normalize(vn), L)) + .06 * vn.z; gl_FragColor = vec4(c * l, 1.) * vc.a; }`;
export const hex = (s, a = 1) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255).concat(a);

export class Mesh {
  constructor() { this.v = []; this.e = []; this.t = []; }
  tri(a, b, c, n, col, k = 0) { const o = col[3] < 1 ? this.t : this.v; for (const p of [a, b, c]) o.push(...p, ...n, ...col, k); }
  quad(a, b, c, d, col, k = 0) { const u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; n.forEach((v, i) => { n[i] = v / l; }); this.tri(a, b, c, n, col, k); this.tri(a, c, d, n, col, k); }
  edge(a, b, col) { for (const p of [a, b]) this.e.push(...p, 0, 0, 1, ...col, 2); }
  /** A box between two corners, in the piece's own space; T puts it in the room. */
  box(T, x0, y0, z0, x1, y1, z1, col, line) {
    const p = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => T(x, y)), a = p.map((q) => [...q, z0]), b = p.map((q) => [...q, z1]); this.quad(b[0], b[1], b[2], b[3], col); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(a[i], a[j], b[j], b[i], col); if (line) { this.edge(b[i], b[j], line); this.edge(a[i], b[i], line); this.edge(a[i], a[j], line); } }
  }
  /** A round one: r0 at the bottom, r1 at the top. */
  tube(T, x, y, z0, z1, r0, r1, col, line, n = 22) { const at = (i, r, z) => [...T(x + r * Math.cos(i * 2 * Math.PI / n), y + r * Math.sin(i * 2 * Math.PI / n)), z]; for (let i = 0; i < n; i++) { this.quad(at(i, r0, z0), at(i + 1, r0, z0), at(i + 1, r1, z1), at(i, r1, z1), col); this.tri([...T(x, y), z1], at(i, r1, z1), at(i + 1, r1, z1), [0, 0, 1], col); if (line) this.edge(at(i, r1, z1), at(i + 1, r1, z1), line); } }
  shadow(T, w, d, col) { const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ p: [...T(x * (w / 2 + 0.16), y * (d / 2 + 0.16)), 0.004], n: [x, y, 0] })); for (const i of [0, 1, 2, 0, 2, 3]) this.t.push(...p[i].p, ...p[i].n, ...col, 3); }
}
/** One transformation after another: first B, then A. */
export const times = (A, B) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = A[r] * B[c * 4] + A[4 + r] * B[c * 4 + 1] + A[8 + r] * B[c * 4 + 2] + A[12 + r] * B[c * 4 + 3]; return o; };
/** From a camera spot, its right, up and forward directions, and its focal lengths (as shares of half the picture). */
export function camera(eye, R, U, F, fx, fy, near = 0.05, far = 90, shift = 0) {
  const d = (v) => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]), V = [R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, d(R), d(U), -d(F), 1], P = [fx, 0, 0, 0, 0, fy, 0, 0, 0, shift, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]; return times(P, V);
}
export class Painter {
  /** `more` can hold settings for the canvas, for example that a headset will show it. */
  constructor(canvas, more = {}) {
    const g = this.g = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, ...more }); if (!g) throw new Error('no 3D here'); const P = this.P = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); g.attachShader(P, x); }
    ['p', 'n', 'c', 'k'].forEach((n, i) => g.bindAttribLocation(P, i, n)); g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(P) || 'shader'); this.M = g.getUniformLocation(P, 'M'); this.L = g.getUniformLocation(P, 'L'); this.parts = new Map();
  }
  /** Keeps a mesh under a name, so it can be drawn again and again. */
  load(name, m) { const g = this.g, old = this.parts.get(name) ?? { v: g.createBuffer(), e: g.createBuffer(), t: g.createBuffer() }; for (const k of ['v', 'e', 't']) { g.bindBuffer(g.ARRAY_BUFFER, old[k]); g.bufferData(g.ARRAY_BUFFER, new Float32Array(m[k]), g.DYNAMIC_DRAW); old[`${k}n`] = m[k].length / 11; } this.parts.set(name, old); }
  clear(w, h, col) { const g = this.g; g.viewport(0, 0, w, h); g.clearColor(col[0] * col[3], col[1] * col[3], col[2] * col[3], col[3]); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); }
  draw(M, names) {
    const g = this.g; g.useProgram(this.P); g.uniformMatrix4fv(this.M, false, M); g.uniform3f(this.L, -0.35, -0.55, 0.76); g.enable(g.DEPTH_TEST); g.enable(g.CULL_FACE); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); const parts = names.map((n) => this.parts.get(n)).filter(Boolean);
    const go = (b, n, mode) => { if (!n) return; g.bindBuffer(g.ARRAY_BUFFER, b); [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 1, 40]].forEach(([i, s, o]) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, s, g.FLOAT, false, 44, o); }); g.drawArrays(mode, 0, n); };
    g.disable(g.BLEND); g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1, 1); for (const p of parts) go(p.v, p.vn, g.TRIANGLES); g.disable(g.POLYGON_OFFSET_FILL); g.enable(g.BLEND); for (const p of parts) go(p.e, p.en, g.LINES); g.depthMask(false); g.disable(g.CULL_FACE); for (const p of parts) go(p.t, p.tn, g.TRIANGLES); g.depthMask(true); g.disable(g.BLEND);
  }
  free() { this.g.getExtension('WEBGL_lose_context')?.loseContext(); }
}
