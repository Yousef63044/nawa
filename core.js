/* ==========================================================================
   NAWA · core.js — the particle core
   One WebGL draw call. A 2D fallback. Nothing else.
   Exposes window.NawaCore.create(canvas, options) -> controller
   ========================================================================== */

(function (global) {
  'use strict';

  var TAU = Math.PI * 2;

  /* ---------- device tier -------------------------------------------------
     Decide how much work this device can carry before we build anything. */
  function tier() {
    var cores = navigator.hardwareConcurrency || 4;
    var mem = navigator.deviceMemory || 4;
    var small = Math.min(screen.width, screen.height) < 500;
    var dpr = global.devicePixelRatio || 1;
    var score = 0;
    score += cores >= 8 ? 2 : cores >= 5 ? 1 : 0;
    score += mem >= 8 ? 2 : mem >= 4 ? 1 : 0;
    score += dpr > 2.6 ? -1 : dpr < 1.5 ? 1 : 0;
    score += small ? -1 : 0;
    if (score >= 4) return { name: 'high', points: 4200, dpr: Math.min(dpr, 2) };
    if (score >= 1) return { name: 'mid', points: 2600, dpr: Math.min(dpr, 1.75) };
    return { name: 'low', points: 1500, dpr: Math.min(dpr, 1.35) };
  }

  /* ---------- geometry ---------------------------------------------------
     The shape is engineered, not random: a dense shell, three great-circle
     rings at different tilts, and a small dust cloud at the centre. */
  function buildGeometry(count) {
    var meridians = 34;
    var parallels = Math.max(10, Math.round(count * 0.52 / meridians));
    var lattice = meridians * parallels;
    var ringPts = Math.round(count * 0.24 / 3) * 3;
    var axisPts = 84;
    var dust = Math.max(60, count - lattice - ringPts - axisPts);
    var total = lattice + ringPts + axisPts + dust;

    var start = new Float32Array(total * 3);
    var target = new Float32Array(total * 3);
    var meta = new Float32Array(total * 2);
    var R = 1;
    var k = 0;
    var i, j;

    // The shell is a lattice, not a scatter: 34 meridians crossing even parallels.
    for (j = 0; j < meridians; j++) {
      var theta = (j / meridians) * TAU;
      var ct = Math.cos(theta), st = Math.sin(theta);
      for (i = 0; i < parallels; i++, k++) {
        var phi = Math.PI * (i + 0.5) / parallels;
        var sp = Math.sin(phi);
        var rr = R * (0.985 + Math.random() * 0.015);
        target[k * 3] = ct * sp * rr;
        target[k * 3 + 1] = Math.cos(phi) * rr;
        target[k * 3 + 2] = st * sp * rr;
        meta[k * 2] = 0.05 + Math.random() * 0.45;
        meta[k * 2 + 1] = 0.5 + Math.random() * 0.35;
      }
    }

    // Three orbits: the machine's gyroscope, snapped in after the shell.
    var tilts = [
      [0.34, 0.06, 0.0],
      [-0.28, 0.86, 0.52],
      [1.12, -0.36, -0.28]
    ];
    var perRing = Math.round(ringPts / 3);
    for (i = 0; i < ringPts; i++, k++) {
      var ring = Math.floor(i / perRing);
      var t = tilts[ring];
      var a = ((i % perRing) / perRing) * TAU + Math.random() * 0.01;
      var rad = R * (1.13 + Math.random() * 0.015);
      var px = Math.cos(a) * rad;
      var py = Math.sin(a) * rad * 0.012;
      var pz = Math.sin(a) * rad;
      var cx = Math.cos(t[0]), sx = Math.sin(t[0]);
      var cy = Math.cos(t[1]), sy = Math.sin(t[1]);
      var cz = Math.cos(t[2]), sz = Math.sin(t[2]);
      var y1 = py * cx - pz * sx;
      var z1 = py * sx + pz * cx;
      var x2 = px * cy + z1 * sy;
      var z2 = -px * sy + z1 * cy;
      target[k * 3] = x2 * cz - y1 * sz;
      target[k * 3 + 1] = x2 * sz + y1 * cz;
      target[k * 3 + 2] = z2;
      meta[k * 2] = 0.35 + Math.random() * 0.5;
      meta[k * 2 + 1] = 0.62 + Math.random() * 0.4;
    }

    // The rotation axis: a tick line through both poles.
    for (i = 0; i < axisPts; i++, k++) {
      var ay = -1.26 + (2.52 * i) / (axisPts - 1);
      target[k * 3] = 0;
      target[k * 3 + 1] = ay;
      target[k * 3 + 2] = 0;
      meta[k * 2] = 0.7 + Math.random() * 0.25;
      meta[k * 2 + 1] = 0.85 + (i % 6 === 0 ? 0.9 : 0);
    }

    // A soft cluster at the centre, so the core has weight.
    for (i = 0; i < dust; i++, k++) {
      var u = Math.random() * TAU;
      var v = Math.acos(2 * Math.random() - 1);
      var rd = R * 0.42 * Math.pow(Math.random(), 0.5);
      target[k * 3] = Math.sin(v) * Math.cos(u) * rd;
      target[k * 3 + 1] = Math.cos(v) * rd * 0.85;
      target[k * 3 + 2] = Math.sin(v) * Math.sin(u) * rd;
      meta[k * 2] = Math.random() * 0.3;
      meta[k * 2 + 1] = 0.42 + Math.random() * 0.4;
    }

    // Where each point arrives from: a wide, slow cloud.
    for (i = 0; i < total; i++) {
      var u2 = Math.random() * TAU;
      var v2 = Math.acos(2 * Math.random() - 1);
      var rs = 2.4 + Math.random() * 1.9;
      start[i * 3] = Math.sin(v2) * Math.cos(u2) * rs;
      start[i * 3 + 1] = Math.cos(v2) * rs * 0.72;
      start[i * 3 + 2] = Math.sin(v2) * Math.sin(u2) * rs;
    }

    return { start: start, target: target, meta: meta, total: total };
  }

  /* ---------- shaders ----------------------------------------------------- */
  var VERT = [
    'precision mediump float;',
    'attribute vec3 aStart;',
    'attribute vec3 aTarget;',
    'attribute vec2 aMeta;',
    'uniform mat3 uRot;',
    'uniform mat4 uProj;',
    'uniform float uProgress;',
    'uniform float uTime;',
    'uniform float uPulse;',
    'uniform float uDispersion;',
    'uniform float uScale;',
    'varying float vGlow;',
    'varying float vFade;',
    'void main() {',
    '  float d = aMeta.x;',
    '  float p = clamp((uProgress - d) / max(0.05, 1.0 - d * 0.7), 0.0, 1.0);',
    '  p = 1.0 - pow(1.0 - p, 3.0);',
    '  vec3 t = aTarget * (1.0 + uDispersion * (0.3 + 0.7 * aMeta.x));',
    '  vec3 pos = mix(aStart, t, p);',
    '  pos *= 1.0 + 0.014 * sin(uTime * 0.85 + d * 6.283) + uPulse * 0.14;',
    '  pos = uRot * pos;',
    '  vec4 mv = vec4(pos, 1.0);',
    '  mv.z -= 3.9;',
    '  gl_Position = uProj * mv;',
    '  gl_PointSize = min(aMeta.y * uScale / max(1.1, -mv.z), 18.0);',
    '  float depth = clamp(0.6 - pos.z * 0.32, 0.2, 1.0);',
    '  vGlow = depth * (0.4 + 0.6 * p) + uPulse * 0.9;',
    '  vFade = 0.22 + 0.78 * p;',
    '}'
  ].join('\n');

  var FRAG = [
    'precision mediump float;',
    'uniform vec3 uColor;',
    'varying float vGlow;',
    'varying float vFade;',
    'void main() {',
    '  vec2 c = gl_PointCoord - 0.5;',
    '  float r = length(c);',
    '  if (r > 0.5) discard;',
    '  float a = smoothstep(0.5, 0.0, r);',
    '  a = pow(a, 1.7);',
    '  vec3 col = mix(uColor * 0.55, uColor, clamp(vGlow, 0.0, 1.0));',
    '  gl_FragColor = vec4(col, a * vFade * (0.42 + 0.78 * clamp(vGlow, 0.0, 1.2)));',
    '}'
  ].join('\n');

  /* ---------- webgl path -------------------------------------------------- */
  function webgl(canvas, opts) {
    var attrs = { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', premultipliedAlpha: false };
    var gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
    if (!gl) return null;

    var prog = link(gl, VERT, FRAG);
    if (!prog) return null;

    var geo = buildGeometry(opts.points);
    var loc = {
      aStart: gl.getAttribLocation(prog, 'aStart'),
      aTarget: gl.getAttribLocation(prog, 'aTarget'),
      aMeta: gl.getAttribLocation(prog, 'aMeta'),
      uRot: gl.getUniformLocation(prog, 'uRot'),
      uProj: gl.getUniformLocation(prog, 'uProj'),
      uProgress: gl.getUniformLocation(prog, 'uProgress'),
      uTime: gl.getUniformLocation(prog, 'uTime'),
      uPulse: gl.getUniformLocation(prog, 'uPulse'),
      uDispersion: gl.getUniformLocation(prog, 'uDispersion'),
      uScale: gl.getUniformLocation(prog, 'uScale'),
      uColor: gl.getUniformLocation(prog, 'uColor')
    };

    var bufs = {};
    ['aStart', 'aTarget', 'aMeta'].forEach(function (name) {
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      var src = name === 'aStart' ? geo.start : name === 'aTarget' ? geo.target : geo.meta;
      gl.bufferData(gl.ARRAY_BUFFER, src, gl.STATIC_DRAW);
      bufs[name] = { buf: buf, size: name === 'aMeta' ? 2 : 3 };
    });

    gl.useProgram(prog);
    Object.keys(bufs).forEach(function (name) {
      var b = bufs[name];
      var a = loc[name];
      if (a < 0) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, b.size, gl.FLOAT, false, 0, 0);
    });

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.clearColor(0, 0, 0, 0);
    gl.uniform3f(loc.uColor, 0.72, 0.96, 1.0);

    return {
      gl: gl,
      count: geo.total,
      draw: function (state) {
        var w = canvas.width, h = canvas.height;
        gl.viewport(0, 0, w, h);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(prog);
        gl.uniformMatrix3fv(loc.uRot, false, state.rot);
        gl.uniformMatrix4fv(loc.uProj, false, perspective(45, w / h, 0.1, 20));
        gl.uniform1f(loc.uProgress, state.progress);
        gl.uniform1f(loc.uTime, state.time);
        gl.uniform1f(loc.uPulse, state.pulse);
        gl.uniform1f(loc.uDispersion, state.dispersion);
        gl.uniform1f(loc.uScale, h * 0.5 * state.dpr * 0.085);
        gl.drawArrays(gl.POINTS, 0, geo.total);
        if (global.__NAWA_GL_ERR === undefined) global.__NAWA_GL_ERR = gl.getError();
      }
    };
  }

  function link(gl, vs, fs) {
    var v = compile(gl, gl.VERTEX_SHADER, vs);
    var f = compile(gl, gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    var p = gl.createProgram();
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    return p;
  }

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }

  function perspective(fov, aspect, near, far) {
    var f = 1 / Math.tan(fov * Math.PI / 360);
    var nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }

  /* ---------- 2d fallback ------------------------------------------------- */
  function canvas2d(canvas, opts) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var geo = buildGeometry(Math.min(opts.points, 900));
    return {
      count: geo.total,
      draw: function (state) {
        var w = canvas.width, h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        var cx = w / 2, cy = h / 2;
        var scale = Math.min(w, h) * 0.30 * (1 + state.dispersion * 0.35);
        var rot = state.rot;
        var t = geo.target, s = geo.start, m = geo.meta;
        for (var i = 0; i < geo.total; i++) {
          var d = m[i * 2];
          var p = Math.min(1, Math.max(0, (state.progress - d) / Math.max(0.05, 1 - d * 0.7)));
          p = 1 - Math.pow(1 - p, 3);
          var x = s[i * 3] + (t[i * 3] - s[i * 3]) * p;
          var y = s[i * 3 + 1] + (t[i * 3 + 1] - s[i * 3 + 1]) * p;
          var z = s[i * 3 + 2] + (t[i * 3 + 2] - s[i * 3 + 2]) * p;
          var x2 = x * rot[0] + y * rot[3] + z * rot[6];
          var y2 = x * rot[1] + y * rot[4] + z * rot[7];
          var z2 = x * rot[2] + y * rot[5] + z * rot[8];
          var persp = 3.1 / Math.max(1.1, 3.1 - z2);
          var alpha = (0.25 + 0.75 * p) * Math.min(1, 0.3 + persp * 0.7);
          ctx.globalAlpha = alpha * 0.7;
          ctx.fillStyle = z2 > 0 ? '#bff8ff' : '#5fb6cf';
          var size = Math.max(0.6, Math.min(4.5, m[i * 2 + 1] * persp * 0.85));
          ctx.fillRect(cx + x2 * scale, cy + y2 * scale, size, size);
        }
        ctx.globalAlpha = 1;
      }
    };
  }

  /* ---------- controller -------------------------------------------------- */
  function create(canvas, options) {
    var opts = options || {};
    var reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var conf = tier();
    var dpr = Math.min(conf.dpr, 2);
    var engine = webgl(canvas, { points: conf.points }) || canvas2d(canvas, { points: conf.points });
    var ctx2d = engine ? null : true;

    if (!engine) {
      // No canvas at all: the CSS halo alone carries the hero.
      canvas.style.display = 'none';
      return { ok: false, pulse: function () {}, setDispersion: function () {}, setSpin: function () {}, start: function () {}, stop: function () {} };
    }

    var forced = typeof global.__NAWA_FORCE_PROGRESS === 'number' ? global.__NAWA_FORCE_PROGRESS : null;
    var state = {
      progress: forced !== null ? forced : (reduced ? 1 : 0),
      time: 0,
      pulse: 0,
      dispersion: 0,
      rot: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
      dpr: dpr
    };
    var spin = 1;
    var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    var running = false;
    var raf = 0;
    var last = 0;
    var elapsed = 0;
    var frames = 0;
    var slow = 0;
    var degraded = false;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var w = Math.max(1, Math.round(rect.width * dpr));
      var h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      var dt = Math.min(64, now - (last || now));
      last = now;
      elapsed += dt;
      state.time = elapsed / 1000;

      if (forced === null && state.progress < 1) state.progress = Math.min(1, state.progress + dt / 2200);

      // Ease pointer toward its target so the core never snaps.
      pointer.x += (pointer.tx - pointer.x) * 0.055;
      pointer.y += (pointer.ty - pointer.y) * 0.055;

      var yaw = state.time * 0.22 * spin + pointer.x * 0.5;
      var pitch = -0.18 + pointer.y * 0.34;
      var roll = Math.sin(state.time * 0.14) * 0.06;
      rotate(state.rot, yaw, pitch, roll);

      state.pulse *= 0.955;
      if (state.pulse < 0.002) state.pulse = 0;

      engine.draw(state);

      // Watch the first two seconds; if the device is straining, give up detail.
      if (!degraded && frames < 120) {
        frames++;
        if (dt > 34) slow++;
        if (frames === 120 && slow > 34) {
          degraded = true;
          dpr = 1;
          canvas.width = 0;
          resize();
        }
      }
    }

    function start() {
      if (running || reduced) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    resize();

    if (reduced) {
      rotate(state.rot, 0.6, -0.18, 0);
      engine.draw(state);
    }

    return {
      ok: true,
      start: start,
      stop: stop,
      pulse: function () { state.pulse = 1; },
      setDispersion: function (v) { state.dispersion = v; },
      setSpin: function (v) { spin = v; },
      pointer: function (x, y) { pointer.tx = x; pointer.ty = y; },
      resize: function () { resize(); if (reduced) engine.draw(state); },
      tier: conf.name
    };
  }

  function rotate(m, yaw, pitch, roll) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var cr = Math.cos(roll), sr = Math.sin(roll);
    // R = Ry * Rx * Rz, written out: column-major for WebGL.
    m[0] = cy * cr + sy * sp * sr;
    m[1] = cp * sr;
    m[2] = -sy * cr + cy * sp * sr;
    m[3] = -cy * sr + sy * sp * cr;
    m[4] = cp * cr;
    m[5] = sy * sr + cy * sp * cr;
    m[6] = sy * cp;
    m[7] = -sp;
    m[8] = cy * cp;
  }

  global.NawaCore = { create: create, tier: tier };
})(window);
