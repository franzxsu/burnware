/* ============================================================
   Genesis, part 12: the graphics card. Compiles each world's
   program (without freezing the page, where the browser allows),
   feeds it the camera, the clock, your carvings and the things
   flying about, and draws one big triangle that covers the screen.
   ============================================================ */
const GL = {
  init(cv) {
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    this.gl = gl; this.cv = cv; this.par = gl.getExtension('KHR_parallel_shader_compile');
    this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.vs = this.shader(gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }');
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; UI.toast('The graphics card took a break. Reload the page to come back.'); });
    return true;
  },
  shader(type, src) { const gl = this.gl, s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; },
  start(src) {
    const gl = this.gl, fs = this.shader(gl.FRAGMENT_SHADER, src), p = gl.createProgram();
    gl.attachShader(p, this.vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    return { p, fs, src, t0: performance.now() };
  },
  ready(job) { return !this.par || this.gl.getProgramParameter(job.p, this.par.COMPLETION_STATUS_KHR); },
  finish(job) {
    const gl = this.gl;
    if (!gl.getProgramParameter(job.p, gl.LINK_STATUS)) {
      const log = gl.getShaderInfoLog(job.fs) || gl.getProgramInfoLog(job.p) || 'unknown error'; gl.deleteProgram(job.p);
      const m = /0:(\d+)/.exec(log), lines = job.src.split('\n'); if (m) console.warn('Genesis shader error near:\n' + lines.slice(Math.max(0, m[1] - 3), +m[1] + 2).join('\n'));
      throw new Error(log);
    }
    const u = {}; for (const n of ['uR', 'uT', 'uP', 'uM', 'uSteps', 'uShadow', 'uNE', 'uE', 'uNO', 'uO', 'uOC']) u[n] = gl.getUniformLocation(job.p, n);
    if (this.prog) gl.deleteProgram(this.prog.p);
    this.prog = { p: job.p, u }; job.ms = Math.round(performance.now() - job.t0);
    return job;
  },
  draw(S) {
    const gl = this.gl, P = this.prog; if (!P || this.lost) return;
    gl.viewport(0, 0, S.w, S.h); gl.useProgram(P.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = P.u;
    gl.uniform2f(u.uR, S.w, S.h); gl.uniform1f(u.uT, S.T); gl.uniform3f(u.uP, S.pos[0], S.pos[1], S.pos[2]); gl.uniformMatrix3fv(u.uM, false, S.M);
    gl.uniform1f(u.uSteps, S.steps); gl.uniform1f(u.uShadow, S.shadow ? 1 : 0);
    gl.uniform1f(u.uNE, S.ne); gl.uniform4fv(u.uE, S.E); gl.uniform1f(u.uNO, S.no); gl.uniform4fv(u.uO, S.O); gl.uniform4fv(u.uOC, S.C);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  },
};
