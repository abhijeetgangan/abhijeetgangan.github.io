/* Connection Machine LEDs; host.cmleds.occupancy(q) sets the share lit. */
(function () {
  'use strict';
  var REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FRACTION = { 0.125: '⅛', 0.25: '¼', 0.5: '½' };

  // CM-5 styles: rotary switch positions 5 and 7
  var MACHINES = {
    cm2: { name: 'CM-2', speed: 1, speeds: [0.125, 0.25, 0.5, 1],
           styles: [['rp', 'Random and pleasing', 'random and pleasing']] },
    cm5: { name: 'CM-5', speed: 4, speeds: [1, 2, 4, 8],
           styles: [['5', 'Random and pleasing', '(5) random and pleasing'],
                    ['7', 'Interleaved', '(7) interleaved display of random and pleasing']] }
  };

  function xorshift() {
    var s = (Math.random() * 4294967296 >>> 0) || 1;
    return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s >>> 0; };
  }

  // CM-2 side in inches: 2 x 2 faces of 8 + 8 columns x 32 LEDs
  function cm2(p) {
    var FACE = 28, GAP = 1.5, DY = 0.62, x0 = (FACE - 19) / 2, y0 = (FACE - 31 * DY) / 2, xy = [], rects = [];
    for (var f = 0; f < 4; f++) {
      var ox = (f & 1) * (FACE + GAP), oy = (f >> 1) * (FACE + GAP);
      rects.push([ox, oy, FACE, FACE]);
      for (var r = 0; r < 32; r++) for (var s = 0; s < 20; s++) {
        if (s < 8 || s > 11) xy.push(ox + x0 + s, oy + y0 + r * DY);
      }
    }
    var n = xy.length / 2, state = new Uint8Array(n), cut = 0, rand = xorshift();
    function step() { for (var i = 0; i < n; i++) state[i] = rand() < cut ? 1 : 0; }   // a coin flip per LED
    function occupancy(q) { cut = Math.round((q == null ? p : q) * 4294967296); }
    occupancy(null);
    step();
    return { w: 2 * FACE + GAP, h: 2 * FACE + GAP, r: 0.2, xy: new Float32Array(xy), rects: rects, state: state,
             interval: 40, step: step, fill: step, lit: p, occupancy: occupancy };
  }

  // CM-5: four cabinet ends of four 16 x 32 panels, 10 rows of the last shown, not to scale.
  // LFSR 1 + x + x^3 + x^12 + x^16 seeded 0xBAD; a 0 lights the LED.
  function cm5(mode) {
    var DX = 0.8, PITCH = 32.6, GAP = 3, SW = 16 * DX, SH = 3 * PITCH + 10, M = (SH - 4 * SW - 3 * GAP) / 6;
    var rows = new Uint16Array(16 * 32).fill(0xFFFF), vis = [], xy = [], rects = [];   // 16 panels of 32 rows
    var s = 0xBAD, cut = -1, rand = xorshift();
    for (var e = 0; e < 4; e++) {
      var x0 = e * (SW + 2 * M + GAP);
      rects.push([x0, 0, SW + 2 * M, SH + 2 * M]);
      for (var p = 0; p < 4; p++) for (var r = 0; r < (p < 3 ? 32 : 10); r++) {
        vis.push(32 * (4 * e + p) + r);
        for (var c = 0; c < 16; c++) xy.push(x0 + M + (c + 0.5) * DX, M + p * PITCH + r + 0.5);
      }
    }
    var state = new Uint8Array(16 * vis.length);
    function lfsr() {
      var x = s;
      s = ((x ^ x >> 1 ^ x >> 3 ^ x >> 12) & 1) << 15 | x >> 1;
      return (x | x >> 2) & 1;
    }
    function coin() { return rand() < cut ? 0 : 1; }   // lit at the set occupancy
    function shift(o, bit) {   // step the panel at row o
      var i, j, lo, hi;
      if (mode === 5) {   // mode 5: redraw, halves on separate JTAG chains
        for (i = o; i < o + 16; i++) for (j = 0; j < 16; j++) {
          lo = bit(); hi = bit();
          rows[i] = rows[i] << 1 | hi;
          rows[i + 16] = rows[i + 16] << 1 | lo;
        }
      } else {   // mode 7: 4-row bands shift left and right
        for (i = o + 31; i >= o; i--) rows[i] = i & 4 ? bit() << 15 | rows[i] >> 1 : rows[i] << 1 | bit();
      }
    }
    function step() {   // panels copy panel 0 unless an occupancy is set
      for (var k = 0; k < 16; k++) {
        if (cut >= 0) shift(32 * k, coin);
        else if (k) rows.copyWithin(32 * k, 0, 32);
        else shift(0, lfsr);
      }
      for (var i = 0; i < state.length; i++) state[i] = rows[vis[i >> 4]] >> (15 - (i & 15)) & 1 ^ 1;
    }
    function fill() { for (var k = mode === 7 ? 16 : 1; k--;) step(); }   // a full redraw
    fill();   // bit-exact from here on
    return { w: SH + 2 * M, h: SH + 2 * M, r: 0.3, xy: new Float32Array(xy), rects: rects,
             state: state, interval: 200, step: step, fill: fill, lit: 0.25,
             occupancy: function (q) { cut = q == null ? -1 : Math.round(q * 4294967296); } };
  }

  function sprite(radius, lit) {   // LED sprite, off or lit
    var R = Math.max(1, Math.ceil(radius * (lit ? 2.4 : 1))), c = document.createElement('canvas');
    c.width = c.height = 2 * R;
    var g = c.getContext('2d'), grad = g.createRadialGradient(R, R, 0, R, R, R);
    var stops = lit ? [[0, 'rgba(255,190,170,1)'], [0.22, 'rgba(255,52,34,1)'], [0.42, 'rgba(225,18,10,0.55)'],
                       [1, 'rgba(150,0,0,0)']]
                    : [[0, 'rgba(62,12,10,1)'], [0.75, 'rgba(36,6,5,1)'], [1, 'rgba(36,6,5,0)']];
    stops.forEach(function (t) { grad.addColorStop(t[0], t[1]); });
    g.fillStyle = grad;
    g.fillRect(0, 0, 2 * R, 2 * R);
    return c;
  }

  function mount(host) {
    var d = host.dataset, m, x = 1, q = null;
    var canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), bg = document.createElement('canvas');
    var k = 1, on = null, seen = true, t0 = 0, done = 0, raf = 0;
    canvas.setAttribute('role', 'img');
    host.textContent = '';
    host.appendChild(canvas);

    function layout() {   // fit the drawing to the host
      var dpr = window.devicePixelRatio || 1, w = host.clientWidth, h = Math.min(+d.maxHeight || w, w);
      var css = Math.min(w / m.w, h / m.h);
      if (!(css > 0)) return;
      host.style.height = h + 'px';
      canvas.style.width = m.w * css + 'px';
      canvas.style.height = m.h * css + 'px';
      canvas.width = bg.width = Math.round(m.w * css * dpr);
      canvas.height = bg.height = Math.round(m.h * css * dpr);
      k = canvas.width / m.w;
      var b = bg.getContext('2d'), off = sprite(m.r * k, false), R = off.width / 2;
      b.fillStyle = '#000';
      b.fillRect(0, 0, bg.width, bg.height);
      b.fillStyle = '#0b0b0b';
      m.rects.forEach(function (q) { b.fillRect(q[0] * k, q[1] * k, q[2] * k, q[3] * k); });
      for (var i = 0; i < m.xy.length; i += 2) b.drawImage(off, m.xy[i] * k - R, m.xy[i + 1] * k - R);
      on = sprite(m.r * k, true);
      draw();
    }
    function draw() {
      if (!on) return;
      var R = on.width / 2, xy = m.xy, st = m.state;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(bg, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0, n = st.length; i < n; i++) if (st[i]) ctx.drawImage(on, xy[2 * i] * k - R, xy[2 * i + 1] * k - R);
    }
    function tick(now) {
      raf = 0;
      if (!t0) t0 = now;
      var due = Math.floor((now - t0) * x / m.interval);
      if (due > done) {
        for (var n = Math.min(due - done, 64); n--;) m.step();   // catch up at most 64 steps
        done = due;
        draw();
      }
      go();
    }
    function go() { if (!raf && seen && !REDUCE && !document.hidden) raf = requestAnimationFrame(tick); }
    function halt() { if (raf) cancelAnimationFrame(raf); raf = t0 = done = 0; }

    var api = host.cmleds = {
      show: function (machine, mode) {   // keeps the speed and occupancy
        var c = MACHINES[machine] ? machine : 'cm2', s = c === 'cm2' ? 'rp' : mode === '5' ? '5' : '7';
        m = c === 'cm2' ? cm2(0.5) : cm5(+s);
        if (q != null) { m.occupancy(q); m.fill(); }
        api.machine = c;
        api.mode = s;
        api.interval = m.interval;   // ms per step at speed 1
        api.lit = m.lit;   // default share lit
        var t = MACHINES[c].styles.find(function (t) { return t[0] === s; });
        canvas.setAttribute('aria-label', MACHINES[c].name + ' LEDs, ' + t[2]);
        halt();
        layout();
        go();
      },
      speed: function (y) { x = y; halt(); go(); },
      occupancy: function (v) {   // 0 to 1, null for the default
        q = v;
        m.occupancy(v);
        if (REDUCE) { m.fill(); draw(); }
      }
    };
    api.show(d.machine, d.mode);

    new ResizeObserver(layout).observe(host);
    new IntersectionObserver(function (es) {
      seen = es[es.length - 1].isIntersecting;
      if (seen) go(); else halt();
    }).observe(host);
    document.addEventListener('visibilitychange', function () { if (document.hidden) halt(); else go(); });
  }

  function controls(bar) {   // Machine, Style left; Speed, Lit right
    var api = bar.closest('figure').querySelector('.widget.cm-leds').cmleds, pct = null;
    var cols = [0, 1].map(function () { return bar.appendChild(document.createElement('div')); });
    function row(label, col) {
      var l = document.createElement('span'), g = document.createElement('div');
      l.textContent = label;
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', label);
      cols[col].append(l, g);
      return g;
    }
    function buttons(g, items, pressed, pick) {   // items: [value, text, title]
      g.textContent = '';
      g.className = 'seg';
      items.forEach(function (it) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = it[1];
        if (it[2]) b.title = it[2];
        b.setAttribute('aria-pressed', it[0] === pressed);
        b.addEventListener('click', function () {
          g.childNodes.forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
          pick(it[0]);
        });
        g.appendChild(b);
      });
    }
    var gm = row('Machine', 0), gs = row('Style', 0), gv = REDUCE ? null : row('Speed', 1), gl = row('Lit', 1);
    var def = document.createElement('button'), range = document.createElement('input');
    var out = document.createElement('output');
    def.type = 'button';
    def.textContent = 'Default';
    range.type = 'range';
    range.setAttribute('aria-label', 'Share of LEDs lit');
    gl.append(def, range, out);

    function lit() {   // show the share lit
      var v = pct == null ? Math.round(api.lit * 100) : pct;
      def.setAttribute('aria-pressed', pct == null);
      range.value = v;
      out.textContent = v + '%';
    }
    function machine() {   // per-machine rows and speed
      var c = MACHINES[api.machine];
      api.speed(c.speed);
      buttons(gs, c.styles, api.mode, function (s) { api.show(api.machine, s); });
      if (gv) buttons(gv, c.speeds.map(function (x) {
        return [x, (FRACTION[x] || x) + '×', Math.round(api.interval / x) + ' ms per step'];
      }), c.speed, api.speed);
      lit();
    }
    buttons(gm, Object.keys(MACHINES).map(function (c) { return [c, MACHINES[c].name]; }), api.machine, function (c) {
      api.show(c);
      machine();
    });
    def.addEventListener('click', function () { pct = null; api.occupancy(null); lit(); });
    range.addEventListener('input', function () { pct = +range.value; api.occupancy(pct / 100); lit(); });
    machine();
  }

  window.CMLeds = { cm2: cm2, cm5: cm5 };   // for tests
  document.querySelectorAll('.widget.cm-leds').forEach(mount);
  document.querySelectorAll('.cm-ctl').forEach(controls);
})();
