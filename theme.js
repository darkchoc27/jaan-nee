// ใส่ธีมและสีที่เลือกไว้ก่อนวาดหน้า เพื่อไม่ให้จอกะพริบ (ไม่เลือก = ตามเครื่อง และสีเขียวเดิมใน style.css)
try {
  const t = localStorage.getItem('jaan-nee.theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch { /* ใช้ตามเครื่อง */ }

// สีแอป: คำนวณชุดสีจากสี (0-359) กับโทน แล้วขยับความเข้มจนตัวหนังสืออ่านออก (tests/color.test.mjs ตรวจทุกสี)
var appColor = (() => {
  const KEY = 'jaan-nee.color', TONES = ['soft', 'vivid', 'deep', 'gray'], WHITE = '#ffffff';
  // ความสว่างกับความสดของ: ส่วนหัว, ถาด, ราง, แถบที่กินไป, ปุ่ม
  const LIGHT = {
    soft: [[0.88, 0.055], [0.93, 0.035], [0.82, 0.06], [0.55, 0.14], [0.5, 0.12]], vivid: [[0.5, 0.22], [0.57, 0.22], [0.66, 0.14], [0.94, 0.06], [0.5, 0.22]],
    bright: [[0.83, 0.17], [0.89, 0.12], [0.77, 0.14], [0.5, 0.13], [0.5, 0.14]], deep: [[0.36, 0.09], [0.43, 0.1], [0.55, 0.09], [0.88, 0.09], [0.36, 0.1]], gray: [[0.36, 0], [0.43, 0], [0.56, 0], [0.92, 0], [0.32, 0]],
  };
  const DARK = {
    soft: [[0.4, 0.045], [0.46, 0.05], [0.58, 0.05], [0.9, 0.05], [0.85, 0.07]], vivid: [[0.36, 0.12], [0.42, 0.13], [0.54, 0.12], [0.92, 0.08], [0.78, 0.16]],
    deep: [[0.29, 0.06], [0.36, 0.07], [0.5, 0.07], [0.86, 0.08], [0.76, 0.1]], gray: [[0.3, 0], [0.37, 0], [0.52, 0], [0.9, 0], [0.86, 0]],
  };
  const rgb = (L, C, h) => { // OKLCH เป็น sRGB แบบยังไม่ปรับแกมมา
    const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  };
  const inside = (c) => c.every((v) => v >= -0.0005 && v <= 1.0005);
  function hex(L, C, h) {
    if (!inside(rgb(L, C, h))) { let lo = 0, hi = C; for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (inside(rgb(L, mid, h))) lo = mid; else hi = mid; } C = lo; } // จอแสดงไม่ได้: ลดความสด ไม่เปลี่ยนสี
    return '#' + rgb(L, C, h).map((v) => { const x = Math.min(1, Math.max(0, v)); return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0'); }).join('');
  }
  const lum = (c) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // ขยับให้เข้มขึ้น (by < 0) หรืออ่อนลง จนตัดกับทุกสีใน others อย่างน้อย min
  function fit([L, C], h, by, others, min = 4.55) { let c = hex(L, C, h); while (others.some((o) => ratio(c, o) < min) && L > 0.02 && L < 0.99) { L += by; c = hex(L, C, h); } return c; }
  const near = (h, at, by) => Math.abs(((h - at + 540) % 360) - 180) < by;

  function palette(h, tone, dark) {
    const g = tone === 'gray' ? 0 : 1, sun = tone === 'vivid' && !dark && near(h, 92, 45); // ส้มถึงเหลืองสดต้องสว่าง ไม่งั้นกลายเป็นน้ำตาล
    const [head, plate, track, eaten, go] = (dark ? DARK : LIGHT)[sun ? 'bright' : tone], pale = !dark && (sun || tone === 'soft'); // pale: ส่วนหัวสีอ่อน ตัวหนังสือเข้ม
    const c = (L, C) => hex(L, C * g, h), p = {};
    p.bg = dark ? c(0.19, 0.016) : c(0.99, 0.006); p.band = dark ? c(0.245, 0.022) : c(0.955, 0.024); p.line = dark ? c(0.34, 0.028) : c(0.89, 0.03);
    p.ink = dark ? c(0.94, 0.012) : c(0.24, 0.035); p.soft = fit(dark ? [0.76, 0.03 * g] : [0.47, 0.04 * g], h, dark ? 0.01 : -0.01, [p.bg, p.band]);
    p['on-deep'] = pale ? c(0.27, 0.06) : WHITE;
    const dim = sun ? 0.09 * ((h - 92) / 45) ** 2 : 0; // ไล่เข้าหาสีข้างๆ ให้แถบสีเนียน
    p.deep = pale ? c(head[0] - dim, head[1]) : fit(head, h, -0.01, [WHITE], 5.6); p.tray = pale ? c(plate[0] - dim, plate[1]) : fit(plate, h, -0.01, [WHITE], 4.9);
    p.strip = pale ? fit([0.55, 0.13 * g], h, -0.01, [WHITE]) : p.deep; // แถบนาฬิกาของ iPhone เป็นตัวหนังสือขาวเสมอ
    p.mist = pale ? fit([0.42, 0.07 * g], h, -0.01, [p.deep, p.tray]) : fit([0.95, 0.025 * g], h, 0.01, [p.deep, p.tray]);
    p.honey = pale ? fit(near(h, 30, 38) ? [0.42, 0.05 * g] : eaten, h, -0.01, [WHITE]) : near(h, 30, 46) ? c(0.95, 0.03) : c(...eaten); p['on-honey'] = pale ? WHITE : c(0.22, 0.04); // แถบใกล้สีแดงต้องต่างจากสีเกินเป้า
    p.coral = pale ? '#c2321c' : '#f3a594'; p.track = fit([track[0] - dim, track[1] * g], h, pale ? 0.01 : -0.01, [p.honey, p.coral], 2.1);
    p['say-over'] = pale ? fit([0.45, 0.16], 30, -0.01, [p.deep]) : fit([0.89, 0.05], 30, 0.01, [p.deep]);
    p.dish = dark ? c(0.945, 0.012) : c(0.985, 0.008); p['dish-ink'] = c(0.42, 0.04); p['dish-num'] = c(0.42, 0.1);
    p.go = fit(go, h, dark ? 0.01 : -0.01, dark ? [p.bg, p.band] : [WHITE, p.bg, p.band]); p['on-go'] = dark ? c(0.2, 0.04) : WHITE;
    p.leaf = fit([0.42, go[1]], h, -0.01, [WHITE], 6.5); p['leaf-soft'] = c(0.93, 0.03);
    // กราฟปกติ: ถ้าสีแอปใกล้แดง (เกินเป้า) หรือเหลือง (ขาด) ใช้สีหม่นแทน จะได้ไม่สับสน
    p.good = fit([dark ? 0.82 : 0.48, near(h, 30, 38) || near(h, 85, 36) ? 0.025 * g : 0.13 * g], h, dark ? 0.01 : -0.01, [p.bg, p.band]);
    return Object.fromEntries(Object.entries(p).map(([k, v]) => ['--' + k, v]));
  }

  const parse = (v) => { const m = /^(\d{1,3})\.(\w+)$/.exec(v || ''); return m && m[1] < 360 && TONES.includes(m[2]) ? { h: Number(m[1]), tone: m[2] } : null; };
  let cur = null, tag = null, first = '';
  function paint() {
    const root = document.documentElement, meta = document.querySelector('meta[name=theme-color]');
    first ||= meta?.content || '';
    if (!cur) { delete root.dataset.color; if (tag) tag.textContent = ''; if (meta) meta.content = first; return; }
    const text = (dark) => Object.entries(palette(cur.h, cur.tone, dark)).map(([k, v]) => `${k}:${v}`).join(';'), dark = text(true);
    if (!tag) { tag = document.createElement('style'); document.head.append(tag); }
    tag.textContent = `:root[data-color]{${text(false)}}@media (prefers-color-scheme: dark){:root[data-color]:not([data-theme=light]){${dark}}}:root[data-color][data-theme=dark]{${dark}}`;
    root.dataset.color = cur.tone; if (meta) meta.content = palette(cur.h, cur.tone, false)['--strip'];
  }
  function set(next) { // คืน false ถ้าเปลี่ยนแล้วแต่จำลงเครื่องไม่ได้
    cur = next && parse(`${next.h}.${next.tone}`); paint();
    try { if (cur) localStorage.setItem(KEY, `${cur.h}.${cur.tone}`); else localStorage.removeItem(KEY); return true; } catch { return false; }
  }
  try { cur = parse(localStorage.getItem(KEY)); if (cur) paint(); } catch { cur = null; }
  return { KEY, TONES, palette, set, now: () => cur };
})();
