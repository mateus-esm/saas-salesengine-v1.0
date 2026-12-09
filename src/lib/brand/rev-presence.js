/* Rev Copilot 2. Web component sem dependências.
   <script src="rev-presence.js"></script>
   <rev-presence state="idle" theme="dark" size="164" label="Rev Copilot"></rev-presence>
   state: rest (marca parada, sem olhos) | off (desligado) | spin (carregando) | idle | working | analyzing | listening | waiting | winning
   theme: dark (fundo escuro) | light (fundo claro)
   Troque o atributo state a qualquer momento: a transição é contínua. Respeita prefers-reduced-motion. */
(function () {
function RevCore(svg, getState, opts) {
  opts = opts || {};
  var q = function (n) { return svg.querySelector('[data-p="' + n + '"]'); }, all = q('all'), C = [q('c0'), q('c1'), q('c2')], E = [q('e0'), q('e1')];
  var small = !!svg.getAttribute('data-small'), light = svg.getAttribute('data-tone') === 'light', PI = Math.PI, rad = PI / 180, sin = Math.sin;
  var T = small ? 4 : 2.8, A = small ? 100 : 92.5, r = 84 - T;
  var O = [255, 72, 30], H = light ? [20, 20, 20] : [255, 255, 255], G = light ? [200, 200, 204] : [76, 76, 81];
  var cur = null, last = 0, state = null, t0 = 0, raf = 0, phase = opts.phase || 0;
  var ease = function (x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  // camaras: 0 humano, 1 Copilot, 2 automacao | th: giro | s: abertura | off, da: excentricidade | v: olhos acesos | l: inclinacao dos olhos
  function pose(st, t) {
    var p = { th: 0, s: 55, off: 9, da: 0, v: 1, ox: 3, oy: 0, g: 19, w: 17, h: 38, l: 7, j: 0, y: 0, d3: 0, s3: 0, c3: 1, ax: 30 }, c = [O, O, O], u, e;
    if (st === 'off') { p.v = 0; c = [G, G, G]; }
    else if (st === 'rest') { p.v = 0; }
    else if (st === 'spin') { p.v = 0; p.th = 90 * t; u = t * 1.7; p.d3 = 1; p.s3 = sin(u); p.c3 = Math.cos(u); p.ax = 30 + 30 * sin(t * .55); }
    else if (st === 'working') { p.th = 115 * t; p.h = 31; p.ox = 6; p.l = 12; p.off = 11; u = t * 2.3; p.d3 = 1; p.s3 = sin(u); p.c3 = Math.cos(u); p.ax = 30 + 28 * sin(t * .7); }
    else if (st === 'analyzing') { p.th = 12 * sin(t * 1.1); p.ox = 3 + 9 * sin(t * 1.9); p.h = 22; p.l = 4; }
    else if (st === 'listening') { u = Math.abs(sin(t * 3.1) * sin(t * 1.7 + 1)); p.s = 55 + 6 * u; p.off = 5; p.w = 21; p.h = 32 + 6 * u; p.g = 20; p.l = 2; p.ox = 1; }
    else if (st === 'waiting') { p.da = 167; p.off = 13; c = [H, G, G]; p.ox = -3; p.h = 41; p.oy = -2; p.l = -3; u = t % 2.6; p.y = u < .5 ? -6 * sin(PI * u / .5) : 0; }
    else if (st === 'winning') { u = t % 3.2; e = ease(Math.min(1, u / 1.2)); p.th = 240 * (Math.floor(t / 3.2) + e); p.off = u < 1 ? 9 : 0; p.s = u < 1 ? 55 : 57; p.j = u > .6 && u < 3 ? 1 : 0; p.ox = 0; p.oy = 2; }
    else { p.off = 9 + 1.5 * sin(t * 1.4); p.th = 2 * sin(t * .9); u = Math.floor((t + 1) / 2.3) % 6; p.ox = [3, 8, 3, -4, 3, 5][u]; p.oy = [0, -1, 0, -1, 0, -4][u]; p.l = [7, 9, 7, -3, 7, 7][u]; }
    for (var i = 0; i < 3; i++) for (var k = 0; k < 3; k++) p['c' + i + k] = c[i][k];
    return p;
  }
  function draw(p) {
    var f = function (v) { return v.toFixed(2); }, s = small ? p.s - 2 : p.s, m = (A * A - s * s) / (2 * s - A), Q = s + m + T, off = small ? p.off * .55 : p.off;
    var oa = (35 + 3 * p.th + p.da) * rad, ox = off * Math.cos(oa), oy = off * Math.sin(oa);
    var sx = 1 - p.d3 * .16 * (1 - p.c3); all.setAttribute('transform', 'translate(0 ' + f(p.y) + ') rotate(' + f(p.ax) + ') scale(' + f(sx) + ' 1) rotate(' + f(-p.ax) + ')');
    C.forEach(function (n, i) {
      var t = (22 + p.th + 120 * i) * rad, cx = ox - m * Math.cos(t), cy = oy - m * Math.sin(t), d = Math.hypot(cx, cy), a = (r * r - Q * Q + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r * r - a * a)), x = cx / d, y = cy / d;
      var P = f(a * x - h * y) + ' ' + f(a * y + h * x), Z = f(a * x + h * y) + ' ' + f(a * y - h * x);
      n.setAttribute('d', 'M' + P + 'A' + r + ' ' + r + ' 0 0 1 ' + Z + 'A' + f(Q) + ' ' + f(Q) + ' 0 0 0 ' + P + 'Z');
      if (svg.getAttribute('data-paint')) return;
      var dz = p.d3 * p.s3 * Math.cos(t - (p.ax + 90) * rad), mixc = dz > 0 ? 255 : 30, amt = Math.min(.42, Math.abs(dz) * (dz > 0 ? .34 : .3)); var col = 'rgb(' + [0, 1, 2].map(function (k) { var v = p['c' + i + k]; return Math.round(v + (mixc - v) * amt); }).join(',') + ')'; n.setAttribute('fill', col); n.setAttribute('stroke', col);
    });
    var b = small ? 1.18 : 1, per = Math.max(-.1, Math.min(.14, .05 + p.ox * .008)), l = p.l * rad, j = p.j, k = 1 - j;
    E.forEach(function (n, i) {
      var z = i ? 1 : -1, sc = 1 - z * per * k, w = p.w * b * sc, h = Math.max(.1, p.h * (small ? 1.08 : 1) * p.v * sc), x = z * p.g * (small ? 1.14 : 1) + p.ox + p.d3 * 7 * p.s3, y = p.oy, L = Math.max(0, (h - w) / 2), X = Math.max(0, (w - h) / 2);
      var ax = L * sin(l) - X, ay = -L * Math.cos(l), sw = Math.min(w, h) * k + 10 * j;
      n.setAttribute('d', 'M' + f(x + ax * k - 10 * j) + ' ' + f(y + (ay - .01) * k + 6 * j) + 'Q' + f(x) + ' ' + f(y - 18 * j) + ' ' + f(x - ax * k + 10 * j) + ' ' + f(y - ay * k + 6 * j));
      n.setAttribute('stroke-width', f(sw)); n.setAttribute('opacity', f(Math.min(1, p.v * 2)));
    });
  }
  var AT = svg.getAttribute('data-at'); if (AT !== null) { draw(pose(getState() || 'idle', +AT)); return { stop: function () {}, at: function (s, t) { draw(pose(s, t)); } }; }
  function step(now) {
    now /= 1000; var st = getState() || 'idle';
    if (st !== state) { state = st; t0 = now - (cur ? 0 : phase); if (cur) cur.th -= 120 * Math.ceil(cur.th / 120 - .02); }
    var t = now - t0, p = pose(st, t), dt = Math.min(.05, now - last); last = now;
    if (!cur) cur = p; else { var a = 1 - Math.exp(-dt * 10), q_ = 1 - Math.exp(-dt * 24); for (var k in p) cur[k] += (p[k] - cur[k]) * (k === 'th' || k === 'y' ? q_ : a); }
    var d = {}; for (var m in cur) d[m] = cur[m];
    var b = (now + phase * 1.7) % 4.3; if (b < .16 && st !== 'winning') d.h = Math.max(4, d.h * Math.abs(b - .08) / .08);
    draw(d); raf = requestAnimationFrame(step);
  }
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var still = function () { var s = getState() || 'idle'; if (s !== state) { state = s; draw(pose(s, s === 'winning' ? 1.8 : .6)); } raf = requestAnimationFrame(still); }; still();
  } else raf = requestAnimationFrame(step);
  return { stop: function () { cancelAnimationFrame(raf); }, at: function (s, t) { cancelAnimationFrame(raf); draw(pose(s, t)); } };
}

var ART = {"dark": "<g data-p=\"all\"><path data-p=\"c0\" d=\"M77.47 -24.34A81.20 81.20 0 0 1 39.75 70.81A373.87 373.87 0 0 0 77.47 -24.34Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"5.6\" stroke-linejoin=\"round\"></path><path data-p=\"c1\" d=\"M-1.53 81.19A81.20 81.20 0 0 1 -78.05 -22.40A373.87 373.87 0 0 0 -1.53 81.19Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"5.6\" stroke-linejoin=\"round\"></path><path data-p=\"c2\" d=\"M-73.65 -34.20A81.20 81.20 0 0 1 59.15 -55.63A373.87 373.87 0 0 0 -73.65 -34.20Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"5.6\" stroke-linejoin=\"round\"></path><path data-p=\"e0\" d=\"M-14.63 -11.20Q-16.00 0.00 -17.37 11.19\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"18.26\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"1\"></path><path data-p=\"e1\" d=\"M23.18 -9.66Q22.00 0.00 20.82 9.65\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"15.74\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"1\"></path></g>", "light": "<g data-p=\"all\"><path data-p=\"c0\" d=\"M77.47 -24.34A81.20 81.20 0 0 1 39.75 70.81A373.87 373.87 0 0 0 77.47 -24.34Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"5.6\" stroke-linejoin=\"round\"></path><path data-p=\"c1\" d=\"M-1.53 81.19A81.20 81.20 0 0 1 -78.05 -22.40A373.87 373.87 0 0 0 -1.53 81.19Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"5.6\" stroke-linejoin=\"round\"></path><path data-p=\"c2\" d=\"M-73.65 -34.20A81.20 81.20 0 0 1 59.15 -55.63A373.87 373.87 0 0 0 -73.65 -34.20Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"5.6\" stroke-linejoin=\"round\"></path><path data-p=\"e0\" d=\"M-14.63 -11.20Q-16.00 0.00 -17.37 11.19\" fill=\"none\" stroke=\"#141414\" stroke-width=\"18.26\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"1\"></path><path data-p=\"e1\" d=\"M23.18 -9.66Q22.00 0.00 20.82 9.65\" fill=\"none\" stroke=\"#141414\" stroke-width=\"15.74\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"1\"></path></g>", "darkS": "<g data-p=\"all\"><path data-p=\"c0\" d=\"M75.82 -25.51A80.00 80.00 0 0 1 36.95 70.95A1255.50 1255.50 0 0 0 75.82 -25.51Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"8\" stroke-linejoin=\"round\"></path><path data-p=\"c1\" d=\"M-6.73 79.72A80.00 80.00 0 0 1 -78.87 -13.39A1255.50 1255.50 0 0 0 -6.73 79.72Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"8\" stroke-linejoin=\"round\"></path><path data-p=\"c2\" d=\"M-67.49 -42.96A80.00 80.00 0 0 1 52.67 -60.22A1255.50 1255.50 0 0 0 -67.49 -42.96Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"8\" stroke-linejoin=\"round\"></path><path data-p=\"e0\" d=\"M-17.29 -11.19Q-18.66 0.00 -20.03 11.18\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"21.54\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"1\"></path><path data-p=\"e1\" d=\"M25.84 -9.65Q24.66 0.00 23.48 9.64\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"18.58\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"1\"></path></g>", "lightS": "<g data-p=\"all\"><path data-p=\"c0\" d=\"M75.82 -25.51A80.00 80.00 0 0 1 36.95 70.95A1255.50 1255.50 0 0 0 75.82 -25.51Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"8\" stroke-linejoin=\"round\"></path><path data-p=\"c1\" d=\"M-6.73 79.72A80.00 80.00 0 0 1 -78.87 -13.39A1255.50 1255.50 0 0 0 -6.73 79.72Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"8\" stroke-linejoin=\"round\"></path><path data-p=\"c2\" d=\"M-67.49 -42.96A80.00 80.00 0 0 1 52.67 -60.22A1255.50 1255.50 0 0 0 -67.49 -42.96Z\" fill=\"#FF481E\" stroke=\"#FF481E\" stroke-width=\"8\" stroke-linejoin=\"round\"></path><path data-p=\"e0\" d=\"M-17.29 -11.19Q-18.66 0.00 -20.03 11.18\" fill=\"none\" stroke=\"#141414\" stroke-width=\"21.54\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"1\"></path><path data-p=\"e1\" d=\"M25.84 -9.65Q24.66 0.00 23.48 9.64\" fill=\"none\" stroke=\"#141414\" stroke-width=\"18.58\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\"1\"></path></g>"};
var n = 0;
class RevPresence extends HTMLElement {
  static get observedAttributes() { return ['theme', 'size', 'label']; }
  connectedCallback() { this.render(); }
  disconnectedCallback() { if (this.core) this.core.stop(); }
  attributeChangedCallback() { if (this.isConnected) this.render(); }
  render() {
    if (this.core) this.core.stop();
    var size = parseFloat(this.getAttribute('size')) || 96, th = this.getAttribute('theme') === 'light' ? 'light' : 'dark', small = size < 44, self = this;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = '<style>:host{display:inline-block;line-height:0}</style><svg role="img" width="' + size + '" height="' + size + '" viewBox="-86 -86 172 172" style="overflow:visible"' + (small ? ' data-small="1"' : '') + (th === 'light' ? ' data-tone="light"' : '') + '>' + ART[th + (small ? 'S' : '')].split('REVID').join('rev' + (++n)) + '</svg>';
    var svg = this.shadowRoot.querySelector('svg'); svg.setAttribute('aria-label', this.getAttribute('label') || 'Rev Copilot');
    this.core = RevCore(svg, function () { return self.getAttribute('state'); });
  }
}
if (!customElements.get('rev-presence')) customElements.define('rev-presence', RevPresence);
})();
