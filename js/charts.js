// Stack charts — hand-built SVG, no libraries. Line + soft area with touch scrubbing, donut, sparkline.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
let gid = 0;

function scale(pts, w, h, padT, padB) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (y1 - y0 < 1e-6) { y0 -= 1; y1 += 1; }
  const pad = (y1 - y0) * 0.08; y0 -= pad; y1 += pad;
  const X = (x) => (x1 === x0 ? w / 2 : ((x - x0) / (x1 - x0)) * w);
  const Y = (y) => padT + (1 - (y - y0) / (y1 - y0)) * (h - padT - padB);
  return { X, Y };
}
// smooth path (monotone-ish cubic)
function path(P) {
  if (P.length < 2) return '';
  let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
  for (let i = 1; i < P.length; i++) {
    const [x0, y0] = P[i - 1], [x1, y1] = P[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx.toFixed(1)},${y0.toFixed(1)} ${cx.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

// Big area chart. onScrub(point|null) fires while a finger/mouse moves over it.
export function lineChart(host, pts, { color = '#3ddc97', height = 190, onScrub } = {}) {
  host.innerHTML = '';
  const w = Math.max(280, host.clientWidth || 340), h = height;
  const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, width: '100%', height: h, class: 'chart', preserveAspectRatio: 'none' });
  host.appendChild(svg);
  if (!pts || pts.length < 2) { svg.appendChild(el('line', { x1: 0, x2: w, y1: h * 0.6, y2: h * 0.6, stroke: 'rgba(255,255,255,.12)', 'stroke-dasharray': '3 5' })); return; }
  const { X, Y } = scale(pts, w, h, 14, 18);
  const P = pts.map(([x, y]) => [X(x), Y(y)]);
  const id = 'g' + ++gid;
  const defs = el('defs');
  const lg = el('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 });
  lg.append(el('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': '.26' }), el('stop', { offset: '70%', 'stop-color': color, 'stop-opacity': '.04' }), el('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': '0' }));
  defs.appendChild(lg); svg.appendChild(defs);
  // baseline at the first value
  const by = P[0][1];
  svg.appendChild(el('line', { x1: 0, x2: w, y1: by, y2: by, stroke: 'rgba(244,241,234,.16)', 'stroke-dasharray': '2 6', 'vector-effect': 'non-scaling-stroke' }));
  const d = path(P);
  svg.appendChild(el('path', { d: `${d} L${w},${h} L0,${h} Z`, fill: `url(#${id})` }));
  const line = el('path', { d, fill: 'none', stroke: color, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', class: 'draw' });
  svg.appendChild(line);
  const end = P[P.length - 1];
  svg.appendChild(el('circle', { cx: end[0], cy: end[1], r: 7, fill: color, opacity: '.18', class: 'pulse' }));
  svg.appendChild(el('circle', { cx: end[0], cy: end[1], r: 3.4, fill: color }));
  // scrubber
  const g = el('g', { opacity: 0 });
  const vl = el('line', { y1: 6, y2: h, stroke: 'rgba(244,241,234,.35)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' });
  const dot = el('circle', { r: 5, fill: '#0a0b0d', stroke: color, 'stroke-width': 2.2 });
  g.append(vl, dot); svg.appendChild(g);
  const pick = (cx) => {
    const r = svg.getBoundingClientRect(); const x = ((cx - r.left) / r.width) * w;
    let i = 0, best = 1e9; P.forEach((p, k) => { const dd = Math.abs(p[0] - x); if (dd < best) { best = dd; i = k; } });
    vl.setAttribute('x1', P[i][0]); vl.setAttribute('x2', P[i][0]); dot.setAttribute('cx', P[i][0]); dot.setAttribute('cy', P[i][1]);
    g.setAttribute('opacity', 1); onScrub?.(pts[i], i);
  };
  const stop = () => { g.setAttribute('opacity', 0); onScrub?.(null); };
  svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); pick(e.clientX); });
  svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e.clientX); });
  svg.addEventListener('pointerup', stop); svg.addEventListener('pointerleave', stop); svg.addEventListener('pointercancel', stop);
}

export function spark(pts, { color = '#3ddc97', w = 72, h = 26 } = {}) {
  if (!pts || pts.length < 2) return `<svg width="${w}" height="${h}"></svg>`;
  const { X, Y } = scale(pts, w, h, 3, 3);
  const P = pts.map(([x, y]) => [X(x), Y(y)]);
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${path(P)}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/></svg>`;
}

// donut: parts [{label, value, color}]
export function donut(parts, { size = 148, stroke = 16, center = '' } = {}) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  const r = (size - stroke) / 2, C = 2 * Math.PI * r;
  let off = 0; const gap = parts.filter((p) => p.value > 0).length > 1 ? 2.5 : 0;
  const segs = parts.filter((p) => p.value > 0).map((p) => {
    const len = total ? (p.value / total) * C : 0;
    const s = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${p.color}" stroke-width="${stroke}" stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-off}" stroke-linecap="butt"/>`;
    off += len; return s;
  }).join('');
  return `<svg class="donut" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><g transform="rotate(-90 ${size / 2} ${size / 2})"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="${stroke}"/>${segs}</g>${center}</svg>`;
}
