import { FOODS } from './foods.js?v=17';
import { PRODUCTS, PRODUCTS_DATE } from './products.js?v=17';
import { RESTAURANTS, RESTAURANTS_DATE } from './restaurants.js?v=17';
import { MENUS, MENUS_DATE } from './menus.js?v=17';
import { searchOnline } from './off.js?v=17';
import {
  LABEL, UNIT, zero, nutrientsFor, sum, dayKey, addDays, goalsFor, activityBonus, assess, fmt, streakOf,
  normalize, parseText, toGrams, search, setFood, cupFood, SWEET, applyFix, readLabel, refit, pastMeals, fitting, verdict, weekReport, topSources,
  ageOn, bornOk,
} from './core.js?v=17';
import {
  PROVIDERS, FOOD_SCHEMA, HEALTH_SCHEMA, HEALTH_PROMPT, foodPrompt, pastePrompt, extractJson, readFoodAnswer, readHealthAnswer, askAI, shrink,
} from './ai.js?v=17';
import { MEALS, load, save, loadAI, saveAI, wipe, clean, cleanEntry, newId, loadBackup, saveBackup, backupDue } from './store.js?v=17';
import { BACKEND } from './config.js?v=17';
import { createBackend, STATS_KEY } from './backend.js?v=17';

const $ = (q, el = document) => el.querySelector(q);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = (v) => Math.round(v * 100) / 100;

let db = load();
let ai = loadAI();
let backup = loadBackup();
const VERSION = import.meta.url.split('?v=')[1] || '';
const backend = createBackend(BACKEND, { storage: localStorage, fetch: (...a) => fetch(...a), today: () => dayKey() });
let fb = { text: '', name: '', busy: false }; // ข้อความถึงเจ้าของแอปที่พิมพ์ค้างไว้
let tab = 'today', day = dayKey(), openedOn = day;
let intro = { step: 0, p: { sex: '', born: '', height: '', weight: '', target: '', activity: 0, rate: 0.5, addBack: true, water: 2000 } };
let mode = 'type', browse = { q: '', group: 'ทั้งหมด' };
const freshDraft = () => ({ text: '', items: [], unknown: [], questions: [], meal: mealNow(), photo: null, note: '', busy: false, error: '', scanned: false });
let draft = freshDraft(), parked = {}; // parked: ของที่ทำค้างในแท็บพิมพ์/ถ่ายรูป
const untouched = (d) => !d || !(d.text || d.photo || d.items.some((x) => !x.removed));

const SOLO = MENUS.filter((f) => !f.shop), CAFE = MENUS.filter((f) => f.shop);
const foods = () => { const mine = new Set(db.custom.map((f) => f.id)); return [...db.custom, ...FOODS, ...SOLO, ...PRODUCTS.filter((f) => !mine.has(f.id)), ...RESTAURANTS, ...CAFE].map((f) => (db.fixes[f.id] ? applyFix(f, db.fixes[f.id]) : f)); };
const foodById = (id) => allFoods().find((f) => f.id === id);
const menuById = new Map([...RESTAURANTS, ...MENUS].map((f) => [f.id, f]));
const isMenu = (id) => /^[rm]:/.test(id), rough = (f) => f.lo != null; // rough = ค่าประมาณที่มีช่วง
// ช่วงแคลอรี่ของเมนูร้าน ตามปริมาณที่กิน
const rangeText = (f, grams = f.units[0].g) => { if (f.fixed) return 'แก้ตัวเลขเอง'; const k = grams / f.units[0].g, lo = fmt(f.lo * k, 'kcal'), hi = fmt(f.hi * k, 'kcal'); return `ค่าประมาณ${lo === hi ? '' : ` ${lo}-${hi}`}`; };
let foodCache = { n: -1, list: [] };
function allFoods() { // คงตัวแปรเดิมไว้ให้ดัชนีค้นหาใช้ซ้ำได้
  if (foodCache.src !== db.custom || foodCache.n !== db.custom.length || foodCache.fixes !== db.fixes) foodCache = { src: db.custom, n: db.custom.length, fixes: db.fixes, list: foods() };
  return foodCache.list;
}
function groupFoods(g) { // แยกรายการตามหมวดก่อนค้น ผลของหมวดนั้นจะได้ไม่โดนหมวดอื่นเบียด
  const all = allFoods();
  if (g === 'ทั้งหมด') return all;
  foodCache.groups ??= {};
  return foodCache.groups[g] ??= all.filter((f) => f.group === g);
}
const labelDate = (m) => new Date(m + '-15T12:00').toLocaleDateString('th-TH', { month: 'short', year: '2-digit' });
function mealNow() { const h = new Date().getHours(); return h < 10 ? 'เช้า' : h < 15 ? 'กลางวัน' : h >= 17 && h < 21 ? 'เย็น' : 'ของว่าง'; }
const ageOf = (born) => ageOn(born, dayKey());
const goals = () => goalsFor({ ...db.profile, age: ageOf(db.profile.born) });
const entryN = (e) => nutrientsFor(e, e.grams);
const dayTotal = (k) => sum((db.logs[k] || []).map(entryN));
const bonus = (k) => activityBonus(db.profile, goals(), db.health[k]?.active);
function commit() { if (!save(db)) toast('บันทึกลงเครื่องไม่ได้ พื้นที่อาจเต็มหรือเปิดโหมดส่วนตัวอยู่'); }
function dateText(k) {
  if (k === dayKey()) return 'วันนี้';
  if (k === addDays(dayKey(), -1)) return 'เมื่อวาน';
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
}
let toastTimer;
function toast(text, undo) {
  clearTimeout(toastTimer);
  $('#toast').innerHTML = `<div><span>${esc(text)}</span>${undo ? '<button id="undo">เลิกทำ</button>' : ''}</div>`;
  if (undo) $('#undo').onclick = () => { $('#toast').innerHTML = ''; undo(); };
  toastTimer = setTimeout(() => { $('#toast').innerHTML = ''; }, undo ? 6000 : 3500);
}

/* ---------- โครงหน้า ---------- */
const ICON = {
  today: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>', add: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  progress: '<path d="M4 19V5M4 19h16M8 15l4-4 3 2 5-6"/>', settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
};
function render() {
  const setup = !db.profile;
  $('#tabs').hidden = setup;
  if (setup) { $('#main').innerHTML = introView(); return; }
  $('#tabs').innerHTML = [['today', 'วันนี้'], ['add', 'เพิ่มอาหาร'], ['progress', 'ความคืบหน้า'], ['settings', 'ตั้งค่า']]
    .map(([k, t]) => `<button data-a="tab" data-v="${k}" ${tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${t}</button>`).join('');
  $('#main').innerHTML = { today: todayView, add: addView, progress: progressView, settings: settingsView }[tab]();
  fixHeight();
}
function go(t) { tab = t; page = ''; $('#main').classList.remove('roomy'); render(); scrollTo(0, 0); }

// แอปที่เปิดจากหน้าโฮมของ iPhone: หลังแป้นพิมพ์เด้งขึ้น iOS อาจจำความสูงจอที่ขาดไปเท่าแถบนาฬิกาค้างไว้ แถบล่างจึงลอย
// แก้โดยบังคับให้วัดใหม่ ทำเฉพาะตอนที่ความสูงขาดจริง และไม่ทำขณะกำลังพิมพ์
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function heightStuck() {
  if (!standalone || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return false;
  const a = screen.width, b = screen.height, full = innerWidth > innerHeight ? Math.min(a, b) : Math.max(a, b), gap = full - innerHeight;
  return gap > 4 && gap < 120;
}
let fixing = 0;
function fixHeight() {
  const main = $('#main'), run = ++fixing;
  if (!heightStuck()) return;
  const y = scrollY;
  main.style.display = 'none'; void main.offsetHeight; main.style.display = ''; scrollTo(0, y);
  // ยังไม่หาย: ทำให้หน้ายาวเหมือนหน้าที่ใช้ได้ปกติ จนกว่าจะเปลี่ยนหน้า
  setTimeout(() => { if (run === fixing && heightStuck()) main.classList.add('roomy'); }, 60);
}
addEventListener('focusout', () => setTimeout(fixHeight, 200));
addEventListener('pageshow', () => setTimeout(fixHeight, 200));
addEventListener('resize', () => setTimeout(fixHeight, 200));
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(fixHeight, 200); });
// แอปบนหน้าจอโฮมค้างหน้าเก่าไว้ได้หลายวัน จึงเช็กรุ่นตอนเปิดกลับมา และโหลดใหม่เฉพาะตอนที่ไม่ได้พิมพ์อะไรค้าง
async function checkVersion() {
  try {
    const now = document.querySelector('script[type=module]').src.split('?v=')[1];
    const live = (await (await fetch('./', { cache: 'reload' })).text()).match(/app\.js\?v=(\d+)/)?.[1];
    if (!live || live === now || sessionStorage.tried === live || !db.profile || (tab === 'settings' && page) || fb.text.trim() || browse.q || !untouched(draft) || Object.values(parked).some((d) => !untouched(d)) || sheet.open) return;
    sessionStorage.tried = live; location.reload();
  } catch { /* ออฟไลน์: ใช้รุ่นเดิมต่อ */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
setTimeout(checkVersion, 1500);

/* ---------- เริ่มต้นใช้งาน ---------- */
const ACTIVITY = [[1.2, 'นั่งเป็นส่วนใหญ่', 'ทำงานโต๊ะ แทบไม่ได้ออกกำลังกาย'], [1.375, 'ขยับเบา ๆ', 'เดินบ่อย หรือออกกำลังกาย 1-3 วัน/สัปดาห์'], [1.55, 'ปานกลาง', 'ออกกำลังกาย 3-5 วัน/สัปดาห์'], [1.725, 'หนัก', 'ออกกำลังกายหนักเกือบทุกวัน']];
const field = (id, label, value, attrs = '', hint = '') => `<label class="field" for="${id}">${label}<input id="${id}" value="${esc(value)}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const NUM = 'type="text" inputmode="decimal" autocomplete="off"';
const readNum = (v) => Number(normalize(String(v)).trim().replace(',', '.'));
function planView(p) {
  const g = goalsFor({ ...p, age: ageOf(p.born) });
  const weeks = g.actualRate > 0.01 && p.weight > p.target ? Math.ceil((p.weight - p.target) / g.actualRate) : 0;
  return `<div class="plan"><p>เป้าต่อวันของคุณ</p><p class="big num">${fmt(g.kcal, 'kcal')} <small>kcal</small></p>
    <p>ร่างกายใช้ประมาณ ${fmt(g.tdee, 'kcal')} kcal/วัน ${weeks ? `ถ้าทำได้ตามนี้ จะถึง ${esc(p.target)} กก. ในราว ${weeks} สัปดาห์` : ''}</p>
    <div class="three num"><p>โปรตีน<b>${g.protein} g</b></p><p>คาร์บ<b>${g.carb} g</b></p><p>ไขมัน<b>${g.fat} g</b></p></div></div>
    ${g.warnings.map((w) => `<p class="msg warn">${esc(w)}</p>`).join('')}`;
}
function rateView(p) {
  return `<label class="field" for="rate">ความเร็วในการลด <span class="num">${p.rate ? `${p.rate} กก./สัปดาห์` : 'ไม่ลด รักษาน้ำหนัก'}</span>
    <input type="range" id="rate" min="0" max="1" step="0.05" value="${p.rate}"></label><p class="soft">0.25-0.5 กก./สัปดาห์ ทำต่อเนื่องได้ง่ายกว่าและหิวน้อยกว่า</p>`;
}
const SAMPLE = [{ kcal: 740, protein: 38, carb: 96, fat: 20, sugar: 14, sodium: 1150, fiber: 11, satfat: 6 }, { kcal: 1500, protein: 95, carb: 175, fat: 47, sugar: 38, sodium: 2000, fiber: 25, satfat: 17 }];
const INTRO = [
  { title: 'รู้ว่าจานนี้มีอะไร', body: () => `<p>ถ่ายรูปหรือพิมพ์ชื่ออาหารไทยและอินเดีย แล้วดูแคลอรี่กับสารอาหารเทียบกับเป้าของคุณ</p>${tray(...SAMPLE)}<p class="soft">ตัวเลขเป็นค่าประมาณ ไม่ใช่คำแนะนำทางการแพทย์ ถ้าตั้งครรภ์ มีโรคประจำตัว หรือเคยมีปัญหาการกิน ควรปรึกษาแพทย์ก่อนลดน้ำหนัก</p>
    <button class="link" data-a="restore">มีไฟล์สำรองอยู่แล้ว กู้คืน</button><input type="file" id="restore" accept=".json,application/json">`, ok: () => true },
  { title: 'เพศที่ใช้คำนวณ', body: (p) => `<p class="soft">ใช้ในสูตรคำนวณพลังงานเท่านั้น</p>${[['female', 'หญิง'], ['male', 'ชาย']].map(([v, t]) => `<button class="choice" data-a="i-set" data-k="sex" data-v="${v}" aria-pressed="${p.sex === v}">${t}</button>`).join('')}`, ok: (p) => p.sex },
  { title: 'ข้อมูลร่างกาย', body: (p) => `${field('born', 'วันเกิด', p.born, `type="date" max="${dayKey()}" min="1920-01-01"`)}<div class="two">${field('height', 'ส่วนสูง (ซม.)', p.height, NUM)}${field('weight', 'น้ำหนัก (กก.)', p.weight, NUM)}</div>`,
    ok: (p) => bornOk(p.born, dayKey()) && p.height >= 120 && p.height <= 230 && p.weight >= 30 && p.weight <= 300, hint: 'กรอกวันเกิด (อายุ 13 ปีขึ้นไป) ส่วนสูง 120-230 ซม. และน้ำหนัก 30-300 กก.' },
  { title: 'ปกติขยับตัวแค่ไหน', body: (p) => ACTIVITY.map(([v, t, d]) => `<button class="choice" data-a="i-set" data-k="activity" data-v="${v}" aria-pressed="${p.activity === v}">${t}<small>${d}</small></button>`).join(''), ok: (p) => p.activity },
  { title: 'อยากไปถึงน้ำหนักเท่าไร', body: (p) => `${field('target', 'น้ำหนักเป้าหมาย (กก.)', p.target, NUM, `ตอนนี้ ${esc(p.weight)} กก. น้ำหนักที่ BMI ปกติของคุณคือประมาณ ${Math.ceil(18.5 * (p.height / 100) ** 2)}-${Math.floor(22.9 * (p.height / 100) ** 2)} กก.`)}`, ok: (p) => p.target >= 30 && p.target <= 300, hint: 'กรอกน้ำหนัก 30-300 กก.' },
  { title: 'แผนของคุณ', body: (p) => `<div id="plan" class="stack">${planView(p)}</div>${rateView(p)}`, ok: () => true },
  { title: 'เลือกสีที่ชอบ', body: () => `<p class="soft">ไม่เลือกก็ได้ เปลี่ยนทีหลังได้ที่ ตั้งค่า แล้วแตะ ธีม</p>${colorView()}`, ok: () => true },
];
function introView() {
  const s = INTRO[intro.step];
  return `<div class="intro"><div class="steps" role="img" aria-label="ขั้นที่ ${intro.step + 1} จาก ${INTRO.length}">${INTRO.map((_, i) => `<i class="${i <= intro.step ? 'on' : ''}"></i>`).join('')}</div>
    <div class="body"><h1>${s.title}</h1>${s.body(intro.p)}<p id="intro-error" class="msg over" hidden></p></div>
    <div class="row">${intro.step ? '<button data-a="i-back">ย้อนกลับ</button>' : ''}<button class="go wide grow" data-a="i-next">${intro.step === INTRO.length - 1 ? 'เริ่มใช้แอป' : 'ต่อไป'}</button></div></div>`;
}

/* ---------- หน้าวันนี้ ---------- */
const shown = (k, v) => (v >= 10 || k === 'kcal' || k === 'sodium' ? Math.round(v) : Math.round(v * 10) / 10); // เลขเดียวกับที่ fmt แสดง
// ถาดหลุม: จานใหญ่คือแคลอรี่ หลุมเล็กคือสารอาหารอีก 7 ตัว
function tray(t, g, extra = 0) {
  const budget = g.kcal + extra, left = budget - t.kcal, over = left < 0, C = 2 * Math.PI * 88, part = Math.min(1, t.kcal / budget);
  const well = (k) => {
    const more = k === 'protein' || k === 'fiber', gap = shown(k, g[k]) - shown(k, t[k]), much = !more && gap < 0;
    return `<div class="well ${much ? 'over' : ''}"><h3>${LABEL[k]}</h3><p class="num"><b>${fmt(t[k], k)}</b> <span>/ ${fmt(g[k], k)} ${UNIT[k]}</span></p><i style="--w:${Math.min(100, t[k] / g[k] * 100).toFixed(1)}%"></i>
      <p class="num say">${more ? (gap > 0 ? `ขาดอีก ${fmt(gap, k)} ${UNIT[k]}` : 'ครบแล้ว') : gap ? `${much ? 'เกิน' : 'เหลือ'} ${fmt(Math.abs(gap), k)} ${UNIT[k]}` : 'พอดีเป้า'}</p></div>`;
  };
  return `<div class="tray"><div class="plate"><p>กินไป<b class="num">${fmt(t.kcal, 'kcal')}</b></p>
    <svg viewBox="0 0 204 204" role="img" aria-label="${over ? 'เกินเป้า' : 'เหลือ'} ${fmt(Math.abs(left), 'kcal')} กิโลแคลอรี่"><circle class="rim" cx="102" cy="102" r="102"/><circle class="dish" cx="102" cy="102" r="78"/><circle class="track" cx="102" cy="102" r="88" fill="none" stroke-width="16"/>
      <circle class="eaten ${over ? 'over' : ''}" cx="102" cy="102" r="88" fill="none" stroke-width="16" stroke-linecap="round" stroke-dasharray="${part ? part * C : 0} ${C}" transform="rotate(-90 102 102)" ${part ? '' : 'opacity="0"'}/>
      <text x="102" y="78" font-size="17" fill="var(--dish-ink)">${over ? 'เกินเป้า' : 'เหลือ'}</text><text x="102" y="118" font-size="42" font-weight="700" fill="${over ? '#b5483a' : 'var(--dish-num)'}">${fmt(Math.abs(left), 'kcal')}</text><text x="102" y="142" font-size="16" fill="var(--dish-ink)">kcal</text></svg>
    <p>เป้า<b class="num">${fmt(budget, 'kcal')}</b></p></div>
    <div class="wells">${['protein', 'carb', 'fat', 'sugar', 'sodium', 'fiber', 'satfat'].map(well).join('')}</div></div>`;
}
function bar(k, v, goal, look) {
  const more = k === 'fiber' || k === 'protein' || k === 'carb', over = !more && v > goal;
  return `<div class="bar ${look ?? (over ? 'over' : '')}"><b>${LABEL[k]}</b><span class="num">${fmt(v, k)} / ${fmt(goal, k)} ${UNIT[k]}</span><i style="--w:${Math.min(100, v / goal * 100).toFixed(1)}%"></i></div>`;
}
const amountText = (e) => (e.unit === 'กรัม' ? `${fmt(e.grams, 'kcal')} กรัม` : `${r2(e.qty)} ${e.unit} (${Math.round(e.grams)} g)`);
function backupBar() {
  const n = day === dayKey() ? backupDue(db, backup, day) : 0;
  return n ? `<section class="remind"><p><b>${backup.last ? `ไม่ได้สำรองมา ${n} วันแล้ว` : 'ยังไม่เคยสำรองข้อมูล'}</b><br>กดสำรอง แล้วเลือก “บันทึกไปยังไฟล์” เก็บใน iCloud Drive</p>
    <div class="row"><button class="go grow" data-a="backup">สำรองเลย</button><button data-a="backup-later">ไว้พรุ่งนี้</button></div></section>` : '';
}
function statsBar() {
  return backend.needsAsk() && day === dayKey() ? `<section class="remind"><p><b>ช่วยส่งสถิติให้แอปดีขึ้นไหม</b><br>ส่งแค่ว่าวันนี้มีคนเปิดแอป ชื่อเมนูที่บันทึก และคำที่ค้นไม่เจอ ไม่มีชื่อคุณ น้ำหนัก หรือปริมาณที่กิน เปลี่ยนใจได้ในหน้าตั้งค่า</p>
    <div class="two"><button data-a="stats-no">ไม่ส่ง</button><button data-a="stats-yes">ส่งได้</button></div></section>` : '';
}
function colorTip() { // ขึ้นเมื่อไม่มีแถบอื่น จะได้ไม่ซ้อนกัน และหายไปเมื่อกดปุ่มใดปุ่มหนึ่ง
  return day === dayKey() && needsColorTip() ? `<section class="remind"><p><b>เปลี่ยนสีแอปได้แล้ว</b><br>เลือกสีที่ชอบได้เอง เปลี่ยนกลับเมื่อไรก็ได้</p>
    <div class="row"><button class="go grow" data-a="color-go">เลือกสี</button><button data-a="color-no">ไม่เป็นไร</button></div></section>` : '';
}
function backedUp() { backup = { last: dayKey(), later: '' }; saveBackup(backup); render(); }
function todayView() {
  const g = goals(), t = dayTotal(day), extra = bonus(day), list = db.logs[day] || [], st = streakOf(db.logs, dayKey());
  const h = db.health[day] || {}, w = db.water[day] || 0, wg = db.profile.water;
  return `<section class="hero"><div class="row"><button class="icon" data-a="day" data-v="-1" aria-label="วันก่อนหน้า">‹</button><p class="date grow">${dateText(day)}</p>
      <button class="icon" data-a="day" data-v="1" aria-label="วันถัดไป" ${day >= dayKey() ? 'disabled' : ''}>›</button></div>
      ${tray(t, g, extra)}
      ${extra ? `<p class="line num">เป้านี้รวมจากออกกำลังกายแล้ว ${fmt(extra, 'kcal')} kcal</p>` : ''}
      ${st ? `<p class="line"><span class="streak">บันทึกต่อเนื่อง ${st} วัน</span></p>` : ''}</section>
    ${statsBar() + backupBar() || colorTip()}
    <section class="stack">${list.length ? MEALS.filter((m) => list.some((e) => e.meal === m)).map((m) => {
    const es = list.filter((e) => e.meal === m);
    return `<div><div class="row"><h2 class="grow">${m}</h2><b class="num">${fmt(sum(es.map(entryN)).kcal, 'kcal')} kcal</b></div>${es.map((e) => `<button class="entry" data-a="edit" data-v="${esc(e.id)}"><span>${esc(e.name)}<small>${amountText(e)}${e.est ? ' <em class="est">AI ประเมิน</em>' : e.fixed ? ' <em class="est">แก้ตัวเลขเอง</em>' : isMenu(e.foodId) ? ' <em class="est">ค่าประมาณ</em>' : ''}</small></span><b class="num">${fmt(entryN(e).kcal, 'kcal')}</b></button>`).join('')}</div>`;
  }).join('') : '<h2>ยังไม่ได้บันทึกอาหาร</h2><p class="soft">พิมพ์ เช่น “อาลูโกบี 1 ถ้วย โรตี 2 แผ่น” หรือถ่ายรูปจานอาหาร</p>'}
      <button class="go wide" data-a="add-day">เพิ่มอาหาร</button>${day === dayKey() ? '<button class="wide" data-a="fit">เหลือเท่านี้ กินอะไรได้</button>' : ''}</section>
    <section class="stack band"><div class="row"><h2 class="grow">น้ำดื่ม</h2><b class="num">${fmt(w, 'kcal')} / ${fmt(wg, 'kcal')} ml</b></div>
      <div class="glasses" aria-hidden="true">${Array.from({ length: Math.min(12, Math.ceil(wg / 250)) }, (_, i) => `<i class="${w >= (i + 1) * 250 ? 'full' : ''}"></i>`).join('')}</div>
      <div class="wrap"><button data-a="water" data-v="250">+ 1 แก้ว (250)</button><button data-a="water" data-v="500">+ 1 ขวด (500)</button><button data-a="water" data-v="-250" ${w ? '' : 'disabled'}>- 250</button></div></section>
    <section class="stack"><div class="row"><h2 class="grow">Apple Health</h2><button data-a="health">${h.steps || h.active || h.exercise ? 'แก้ไข' : 'กรอกข้อมูล'}</button></div>
      ${h.steps || h.active || h.exercise ? `<p class="num">${[h.steps && `${fmt(h.steps, 'kcal')} ก้าว`, h.active && `Active ${fmt(h.active, 'kcal')} kcal`, h.exercise && `ออกกำลังกาย ${h.exercise} นาที`].filter(Boolean).join(' · ')}</p>` : '<p class="soft">ก้าวเดิน พลังงานที่ใช้ เวลาออกกำลังกาย และน้ำหนัก</p>'}</section>`;
}

/* ---------- เพิ่มอาหาร ---------- */
function addView() {
  return `<section class="top"><h1>เพิ่มอาหาร</h1>${day !== dayKey() ? `<p class="soft">กำลังบันทึกของ${dateText(day)}</p>` : ''}</section>
    <section class="stack"><div class="seg">${[['type', 'พิมพ์'], ['photo', 'ถ่ายรูป'], ['fav', 'โปรด/กินซ้ำ']].map(([k, t]) => `<button data-a="mode" data-v="${k}" aria-pressed="${mode === k}">${t}</button>`).join('')}</div>
    ${{ type: typeView, photo: photoView, fav: favView }[mode]()}</section>
    <div id="draft">${mode === 'fav' ? '' : draftView()}</div>${mode === 'type' ? `<section class="stack" id="browse">${browseView()}</section>` : ''}`;
}
function typeView() {
  return `<label class="field" for="q">กินอะไรไปบ้าง<textarea id="q" placeholder="เช่น อาลูโกบี 1 ถ้วย โรตี 2 แผ่น ข้าวสวย 150 กรัม" autocomplete="off" autocapitalize="off" spellcheck="false">${esc(draft.text)}</textarea></label>
    <div id="unknown" class="stack">${unknownView()}</div>`;
}
function unknownView() {
  return draft.unknown.map((u, i) => `<div class="stack"><p>${u.shop && u.suggestions.length ? `“${esc(u.text)}” คือรายการไหน` : `ไม่พบ “${esc(u.text)}” ในฐานข้อมูล${u.suggestions.length ? ' หมายถึงเมนูไหน' : ''}`}</p>
    <div class="wrap">${u.suggestions.map((f) => `<button class="chip" data-a="pick-suggest" data-i="${i}" data-v="${esc(f.id)}">${esc(f.th)}</button>`).join('')}${u.brand ? `<button class="chip" data-a="brand-all" data-v="${esc(u.brand)}">ดูครบ ${u.count} เมนู</button>` : `<button class="chip" data-a="custom" data-v="${esc(u.text)}">เพิ่มเมนูนี้เอง</button>`}</div></div>`).join('');
}
function browseList() {
  const all = groupFoods(browse.group), typed = browse.q.trim(), inside = typed ? search(browse.q, all, 300) : all;
  const other = typed && browse.group !== 'ทั้งหมด' ? search(browse.q, allFoods(), 300).filter((f) => !all.includes(f)) : [], list = [...inside, ...other];
  if (!list.length) return `<p class="soft">ไม่พบเมนูนี้ในแอป</p><button data-a="custom" data-v="${esc(browse.q)}">เพิ่มเมนูเอง</button>${onlineView()}`;
  const shown = list.slice(0, browse.n || 12);
  return shown.map((f, i) => (other.length && i === inside.length ? '<h3>จากหมวดอื่น</h3>' : '') + foodRow(f, 'add-food', f.id)).join('')
    + (list.length > shown.length ? `<button class="link" data-a="browse-all">ดูเพิ่ม (แสดง ${shown.length} จาก ${list.length.toLocaleString('en-US')})</button>` : '') + onlineView();
}
function foodRow(f, action, value) {
  const s = f.cup?.sizes[f.cup.def];
  if (rough(f) && !f.fixed) return `<button class="entry" data-a="${action}" data-v="${esc(value)}"><span>${esc(f.th)}<small>1 ${s ? `แก้ว ${s.ml ? s.ml + ' มล.' : ''}` : `${esc(f.units[0].name)} (${f.units[0].g} g)`} · <span class="est">${rangeText(f)}</span></small></span><b class="num">${fmt(f.per100.kcal * f.units[0].g / 100, 'kcal')}</b></button>`;
  return `<button class="entry" data-a="${action}" data-v="${esc(value)}"><span>${esc(f.th)}<small>${f.en ? esc(f.en) + ' · ' : ''}1 ${esc(f.units[0].name)} (${f.units[0].g} g)${f.fixed ? ' · <span class="est">แก้ตัวเลขเอง</span>' : f.label ? ' · ข้อมูลเมื่อ ' + labelDate(f.label) : ''}</small></span><b class="num">${fmt(f.per100.kcal * f.units[0].g / 100, 'kcal')}</b></button>`;
}
// ค้นฉลากสดจาก Open Food Facts เมื่อผู้ใช้กดเท่านั้น
let online = { q: '' };
function onlineView() {
  if (!browse.q.trim()) return '';
  const o = online.q === browse.q ? online : {};
  return `<div class="online">${o.busy ? '<p class="busy" role="status">กำลังค้นฉลากออนไลน์</p>' : o.foods ? `<h3>${o.foods.length ? 'จากฉลากออนไลน์' : o.found ? 'เจอสินค้า แต่ฉลากกรอกไม่ครบหรือตัวเลขขัดกัน จึงไม่นำมาใช้' : 'ไม่พบในฐานข้อมูลฉลากออนไลน์'}</h3>${o.foods.length ? `<div>${o.foods.map((f, i) => foodRow(f, 'add-online', i)).join('')}</div>` : '<p class="soft">กด “เพิ่มเมนูเอง” แล้วกรอกตามฉลากบนซองได้</p>'}`
    : `${o.error ? `<p class="msg over" role="alert">${esc(o.error)}</p>` : ''}<button data-a="online">ค้นฉลากล่าสุดออนไลน์</button><p class="soft">ของออกใหม่ที่ยังไม่มีในแอป ใส่ชื่อหรือเลขใต้บาร์โค้ดก็ได้</p>`}</div>`;
}
function browseView() {
  const gs = ['ทั้งหมด', 'ไทย', 'ต่างชาติ', 'อินเดีย', 'ของหวาน', 'เครื่องดื่ม', 'วัตถุดิบ', ...(db.custom.length ? ['ของฉัน'] : [])];
  return `<div class="row"><h2 class="grow">เลือกจากฐานข้อมูล</h2><button data-a="custom" data-v="">เพิ่มเมนูเอง</button></div>
    <input id="bq" type="search" value="${esc(browse.q)}" placeholder="ชื่อเมนู ยี่ห้อ หรือเลขบาร์โค้ด" aria-label="ค้นหาเมนู">
    <div class="wrap">${gs.map((x) => `<button class="chip" data-a="group" data-v="${x}" aria-pressed="${browse.group === x}">${x}</button>`).join('')}</div><div id="blist">${browseList()}</div>`;
}
// พักเรื่องถ่ายรูปไว้ก่อน เปลี่ยนเป็น false เพื่อเปิดใช้อีกครั้ง (key ที่เคยใส่ยังอยู่ในเครื่อง)
const PHOTO_SOON = true;
const soon = (text) => `<div class="soon"><svg viewBox="0 0 24 24" aria-hidden="true">${SICON.ai}</svg><h2>Coming soon</h2><p class="soft">${text}</p></div>`;
function photoView() {
  if (PHOTO_SOON) return `${soon('ถ่ายรูปให้แอปคำนวณ กำลังจะมา ระหว่างนี้พิมพ์ชื่ออาหารได้เลย')}<button class="wide" data-a="mode" data-v="type">พิมพ์ชื่ออาหาร</button>`;
  const p = ai.provider, ready = p === 'paste' || ai[p].key;
  const pick = `<div><input type="file" id="photo" accept="image/*"><label class="btn ${draft.photo ? 'alt' : ''}" for="photo">${draft.photo ? 'เปลี่ยนรูป' : 'ถ่ายรูปหรือเลือกรูป'}</label></div>`;
  const note = `<label class="field" for="note">บอกเพิ่มให้แม่นขึ้น (ไม่บังคับ)<input id="note" value="${esc(draft.note)}" placeholder="เช่น ข้าวครึ่งเดียว ไม่ใส่น้ำตาล"></label>`;
  const who = `<div class="row"><p class="soft grow">ใช้ ${esc(PROVIDERS[p].name)}</p><button class="link" data-a="ai">เปลี่ยน AI</button></div>`;
  const err = draft.error ? `<p class="msg over" role="alert">${esc(draft.error)}</p>` : '';
  if (p === 'paste') {
    return `${who}<ol><li><p>ใส่ข้อมูลเพิ่ม แล้วคัดลอกคำสั่ง</p>${note}<button class="go wide" data-a="copy-prompt" style="margin-top:8px">คัดลอกคำสั่ง</button></li>
      <li><p>เปิด <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer">Claude</a> แนบรูปอาหาร วางคำสั่ง แล้วส่ง</p></li>
      <li><label class="field" for="answer">คัดลอกคำตอบทั้งหมดมาวางที่นี่<textarea id="answer" placeholder='{"items":[...'></textarea></label><button class="go wide" data-a="use-answer" style="margin-top:8px">ใช้คำตอบนี้</button></li></ol>${err}`;
  }
  if (!ready) return `${who}<div class="msg warn">ต้องใส่ API key ของ ${esc(PROVIDERS[p].name)} ก่อน หรือเลือกแบบคัดลอก-วางที่ใช้บัญชี Claude เดิมได้เลย</div><button class="go wide" data-a="ai">ตั้งค่า AI</button><p class="soft">การพิมพ์ชื่ออาหารใช้ได้เลยโดยไม่ต้องมี AI</p>`;
  return `${who}${draft.photo ? `<img class="photo" src="${draft.photo.dataUrl}" alt="รูปอาหารที่เลือก">` : ''}${pick}${draft.photo ? note : `<p class="soft">ถ่ายจากมุมเฉียงให้เห็นทั้งจาน วางช้อนไว้ข้าง ๆ จะช่วยให้กะขนาดได้แม่นขึ้น รูปจะถูกส่งไปที่ ${p === 'gemini' ? 'Google' : 'Anthropic'} และไม่ถูกเก็บในแอป</p>`}
    ${draft.busy ? '<p class="busy" role="status">กำลังดูรูป อาจใช้เวลาหลายวินาที</p>' : draft.photo ? `<button class="go wide" data-a="scan">${draft.scanned ? 'วิเคราะห์ใหม่' : 'คำนวณจากรูป'}</button>` : ''}${err}`;
}
const active = () => draft.items.filter((x) => !x.removed);
function itemRow(x) {
  const f = x.food, us = [...f.units.map((u) => u.name), 'กรัม'];
  return `<div class="item" data-id="${x.id}"><div class="row"><button class="name grow" data-a="swap" data-id="${x.id}" aria-label="${esc(f.th)} แตะเพื่อเปลี่ยนเมนู">${esc(f.th)}</button><b class="num" data-kcal="${x.id}">${fmt(f.per100.kcal * x.grams / 100, 'kcal')} kcal</b></div>
    <div class="amount"><button class="icon" data-a="step" data-id="${x.id}" data-v="-1" aria-label="ลดปริมาณ">−</button><input data-qty="${x.id}" ${NUM} value="${r2(x.qty)}" aria-label="ปริมาณ ${esc(f.th)}"><button class="icon" data-a="step" data-id="${x.id}" data-v="1" aria-label="เพิ่มปริมาณ">+</button>
      <select data-unit="${x.id}" aria-label="หน่วย">${us.map((u) => `<option ${u === x.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select><button class="icon danger" data-a="drop" data-id="${x.id}" aria-label="ลบ ${esc(f.th)}">✕</button></div>
    <small><span data-g="${x.id}">${Math.round(x.grams)}</span> กรัม${f.estimated ? ' · <span class="est">ไม่มีในฐานข้อมูล ใช้ค่าที่ AI ประเมิน</span>' : ''}${f.missing?.length ? ` · <span class="est">ฉลากไม่ระบุ${f.missing.map((k) => LABEL[k]).join(' ')} จึงนับเป็น 0</span>` : ''}${x.confidence === 'low' ? ' · <span class="est">AI ไม่แน่ใจ ตรวจปริมาณอีกครั้ง</span>' : ''}${x.guessed ? ' · <span class="est">หน่วยนี้เป็นการกะ ตรวจน้ำหนักอีกครั้ง</span>' : ''}${rough(f) && !f.fixed ? ` · <span class="est" data-range="${x.id}">${rangeText(f, x.grams)}</span>` : f.fixed ? ' · <span class="est">แก้ตัวเลขเอง</span>' : ''}</small>${f.cup ? cupView(x) : ''}<div class="wrap"><button class="chip" data-a="fix" data-id="${x.id}">แก้สารอาหาร</button>${rough(f) && !f.fixed ? `<button class="chip" data-a="source" data-id="${x.id}">ดูที่มา</button>` : ''}${f.parts ? `<button class="chip" data-a="parts" data-id="${x.id}">ปรับของในชุด</button>` : ''}</div></div>`;
}
// แก้วนี้: ขนาด ความหวาน ท็อปปิ้ง (x.cup = สิ่งที่เลือก)
function cupView(x) {
  const c = x.food.cup, { size = c.def, sweet = c.normal, tops = [] } = x.cup || {}, s = c.sizes[size], kind = c.sizes.some((z) => /เย็น|ปั่น|ร้อน/.test(z.name)) ? 'แบบ' : 'ขนาด';
  const chip = (k, v, on, text) => `<button class="chip" data-a="cup" data-id="${x.id}" data-k="${k}" data-v="${esc(v)}" aria-pressed="${on}">${text}</button>`;
  const row = (name, body) => `<div role="group" aria-label="${name}ของ ${esc(x.food.th)}"><h3>${name}</h3><div class="wrap">${body}</div></div>`;
  const shown = c.tops.filter((t) => x.topsOpen || tops.includes(t.id));
  return `<div class="cup">${c.sizes.length > 1 ? row(kind, c.sizes.map((z, i) => chip('size', i, i === size, `${esc(z.name)}${z.ml ? ` <small>${z.ml} มล.</small>` : ''}`)).join('')) : ''}
    ${s.z ? row('ความหวาน', SWEET.map((v) => chip('sweet', v, v === sweet, `${v}%${v === c.normal && v !== 100 ? ' <small>ปกติ</small>' : ''}`)).join('')) : ''}
    ${c.tops.length ? row('ท็อปปิ้ง', shown.map((t) => chip('top', t.id, tops.includes(t.id), `${esc(t.th)} <small>+${Math.round(t.n[0])}</small>`)).join('') + `<button class="chip" data-a="cup-tops" data-id="${x.id}" aria-expanded="${!!x.topsOpen}">${x.topsOpen ? 'ย่อรายการ' : 'เลือกท็อปปิ้ง'}</button>`) : ''}</div>`;
}
function totalView() {
  const g = goals(), t = sum(active().map((x) => nutrientsFor(x.food, x.grams))), before = dayTotal(day), budget = { ...g, kcal: g.kcal + bonus(day) };
  const left = budget.kcal - before.kcal - t.kcal;
  return `<div class="row"><p class="big num grow">${fmt(t.kcal, 'kcal')} <small>kcal</small></p><p class="num" style="text-align:end">${Math.round(t.kcal / budget.kcal * 100)}% ของวัน<br><b>${left >= 0 ? 'เหลือ' : 'เกิน'} ${fmt(Math.abs(left), 'kcal')}</b></p></div>
    <div class="bars">${['protein', 'carb', 'fat', 'sugar', 'sodium', 'satfat', 'fiber'].map((k) => bar(k, t[k], g[k])).join('')}</div>
    ${assess(t, before, budget).map((m) => `<p class="msg ${m.level}">${esc(m.text)}</p>`).join('')}`;
}
function draftView() {
  const items = active();
  if (!items.length) return draft.scanned && mode === 'photo' && !draft.busy ? '<section><p class="soft">ไม่พบอาหารในรูปนี้ ลองถ่ายใหม่ให้เห็นอาหารชัดขึ้น หรือพิมพ์ชื่อแทน</p></section>' : '';
  return `${draft.questions.length ? `<section class="stack">${draft.questions.map((q, i) => `<div class="stack"><h3>${esc(q.question)}</h3><div class="wrap">${q.options.map((o, j) => `<button class="chip" data-a="answer" data-i="${i}" data-j="${j}" aria-pressed="${q.chosen === j}">${esc(o.label)}</button>`).join('')}</div></div>`).join('')}</section>` : ''}
    <section>${items.map(itemRow).join('')}${mode === 'photo' ? '<button class="link" data-a="add-more">เพิ่มอีกอย่างที่ AI มองไม่เห็น</button>' : ''}</section>
    <section class="stack band"><div id="total" class="stack">${totalView()}</div>
      <div class="seg">${MEALS.map((m) => `<button data-a="meal" data-v="${m}" aria-pressed="${draft.meal === m}">${m}</button>`).join('')}</div>
      <button class="go wide" data-a="save">บันทึกมื้อนี้</button><button data-a="fav-save">เก็บเป็นเมนูโปรด</button></section>`;
}
let pastAll = false;
// บันทึกซ้ำต้องใช้ตัวเลขล่าสุดที่ผู้ใช้แก้ไว้ (ชุดที่ปรับของข้างในแล้วไม่นับ)
const sameFood = (name, f) => !!f && (f.th === name || f.th.slice(0, 80) === name);
function renew(e) { const f = db.fixes[e.foodId] && foodById(e.foodId); return f && sameFood(e.name, f) ? refit(e, db.fixes[e.foodId]) : e; }
function favView() {
  const count = new Map();
  for (const k of Object.keys(db.logs).sort().slice(-60)) for (const e of db.logs[k]) { const c = count.get(e.name) || { n: 0 }; count.set(e.name, { n: c.n + 1, e }); }
  const often = [...count.values()].sort((a, b) => b.n - a.n).slice(0, 12), past = pastMeals(db.logs, day, draft.meal), some = past.slice(0, pastAll ? 30 : 3);
  return `<div class="seg">${MEALS.map((m) => `<button data-a="meal" data-v="${m}" aria-pressed="${draft.meal === m}">${m}</button>`).join('')}</div>
    <h2>ทำซ้ำทั้งมื้อ</h2>${past.length ? `<div>${some.map((p) => `<button class="entry" data-a="repeat" data-day="${p.day}" data-v="${p.meal}"><span>${p.meal}${p.day === dayKey() ? 'วันนี้' : p.day === addDays(dayKey(), -1) ? 'เมื่อวาน' : ' ' + dateText(p.day)}<small>${esc(p.entries.map((e) => e.name).join(', '))}</small></span><b class="num">${fmt(sum(p.entries.map((e) => entryN(renew(e)))).kcal, 'kcal')}</b></button>`).join('')}${past.length > some.length ? '<button class="link" data-a="past-all">ดูมื้อก่อนหน้านี้</button>' : ''}</div>` : '<p class="soft">มื้อที่บันทึกแล้วจะมาอยู่ตรงนี้ แตะครั้งเดียวได้ทั้งมื้อ</p>'}
    <h2>เมนูโปรด</h2>${db.favs.length ? `<div>${db.favs.map((f) => `<div class="row"><button class="entry" data-a="fav-log" data-v="${esc(f.id)}"><span>${esc(f.name)}<small>${esc(f.items.map((e) => e.name).join(', '))}</small></span><b class="num">${fmt(sum(f.items.map((e) => entryN(renew(e)))).kcal, 'kcal')}</b></button><button class="icon danger" data-a="fav-del" data-v="${esc(f.id)}" aria-label="ลบ ${esc(f.name)}">✕</button></div>`).join('')}</div>` : '<p class="soft">กด “เก็บเป็นเมนูโปรด” ตอนบันทึกอาหาร แล้วครั้งหน้าแตะครั้งเดียวจบ</p>'}
    <h2>กินบ่อย</h2>${often.length ? `<div>${often.map(({ e: old, n }) => [renew(old), n]).map(([e, n]) => `<button class="entry" data-a="again" data-v="${esc(e.id)}"><span>${esc(e.name)}<small>${amountText(e)} · ${n} ครั้ง</small></span><b class="num">${fmt(entryN(e).kcal, 'kcal')}</b></button>`).join('')}</div>` : '<p class="soft">เมนูที่บันทึกแล้วจะมาอยู่ตรงนี้</p>'}`;
}
function refreshDraft() { const d = $('#draft'); if (d) d.innerHTML = draftView(); }
function reparse() {
  const old = draft.items, { items, unknown } = parseText(draft.text, allFoods()), used = new Set();
  const typed = items.map((x) => { // เก็บค่าที่ผู้ใช้แก้เองไว้ ถ้าข้อความส่วนนั้นไม่เปลี่ยน
    const keep = old.find((o) => !used.has(o) && !o.manual && o.food.id === x.food.id && o.src === x.grams);
    if (keep) { used.add(keep); return keep; }
    return { ...x, id: newId(), src: x.grams };
  });
  draft.items = [...typed, ...old.filter((o) => o.manual)];
  draft.unknown = unknown;
}
function addFood(f, amount) { draft.items.push({ food: f, ...toGrams(f, amount), id: newId(), manual: true }); }
const asEntry = (x) => ({ id: newId(), meal: draft.meal, foodId: x.food.id, name: x.food.th, qty: x.qty, unit: x.unit, grams: x.grams, per100: x.food.per100, units: x.food.units, est: !!x.food.estimated, ...(x.food.fixed && { fixed: true }) });
const BUILT_IN = new Map([...FOODS, ...PRODUCTS, ...RESTAURANTS, ...MENUS].map((f) => [f.id, f.th]));
const menuNames = (entries) => entries.filter((e) => !e.est && BUILT_IN.has(e.foodId)).map((e) => BUILT_IN.get(e.foodId));
let flushTimer;
function sendSoon(ms = 8000) { clearTimeout(flushTimer); flushTimer = setTimeout(sendStats, ms); } // รอให้พ้นช่วงกดเลิกทำก่อน
function sendStats() { if (db.profile) backend.flush(!Object.keys(db.logs).some((k) => k < dayKey())); }
let missTimer;
function missSoon(find) { clearTimeout(missTimer); missTimer = setTimeout(() => { for (const w of find()) backend.miss(w); sendSoon(); }, 3000); } // พิมพ์จบแล้วจริง ๆ จึงนับ
function log(entries, text) {
  const k = day, names = menuNames(entries);
  db.logs[k] = [...(db.logs[k] || []), ...entries]; commit();
  backend.menus(names); sendSoon();
  toast(text, () => { backend.unmenus(names); const ids = new Set(entries.map((e) => e.id)); db.logs[k] = db.logs[k].filter((e) => !ids.has(e.id)); commit(); render(); });
}
function useAnswer(raw) {
  const { items, questions } = readFoodAnswer(raw, allFoods());
  draft.items = items.map((x) => ({ ...x, id: newId(), manual: true }));
  draft.questions = questions.map((q) => ({ ...q, target: draft.items[q.item].id }));
  draft.scanned = true; draft.error = '';
}

/* ---------- ความคืบหน้า ---------- */
function weightChart() {
  const pts = Object.entries(db.weights).filter(([, v]) => v).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-60);
  if (pts.length < 2) return `<p class="soft">${pts.length ? `บันทึกแล้ว 1 ครั้ง ${pts[0][1]} กก. ` : ''}บันทึกน้ำหนักอย่างน้อย 2 วันเพื่อดูแนวโน้ม</p>`;
  const W = 340, H = 180, L = 34, R = 12, T = 14, B = 26, day0 = Date.parse(pts[0][0]), span = Date.parse(pts.at(-1)[0]) - day0 || 1;
  const vals = [...pts.map((p) => p[1]), db.profile.target], lo = Math.floor(Math.min(...vals) - 0.5), hi = Math.ceil(Math.max(...vals) + 0.5);
  const x = (k) => L + (Date.parse(k) - day0) / span * (W - L - R), y = (v) => T + (hi - v) / (hi - lo) * (H - T - B), ty = y(db.profile.target);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="น้ำหนักจาก ${pts[0][1]} เป็น ${pts.at(-1)[1]} กิโลกรัม">
    ${[lo, hi].map((v) => `<text x="0" y="${y(v) + 4}">${v}</text><line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/>`).join('')}
    <line x1="${L}" x2="${W - R}" y1="${ty}" y2="${ty}" stroke="var(--turmeric)" stroke-width="2" stroke-dasharray="6 5"/><text x="${L + 4}" y="${ty - 6}">เป้า ${db.profile.target}</text>
    <polyline points="${pts.map(([k, v]) => `${x(k).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--good)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.length <= 20 ? pts.map(([k, v]) => `<circle cx="${x(k)}" cy="${y(v)}" r="4" fill="var(--good)"/>`).join('') : ''}
    <text x="${L}" y="${H - 4}">${dateText(pts[0][0])}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${dateText(pts.at(-1)[0])}</text></svg>`;
}
/* สรุปสารอาหาร 7 วัน */
const week7 = () => weekReport(db.logs, goals(), dayKey(), bonus);
function weekBars(key, days, goalOf) { // days: { k, logged, n }
  const max = Math.max(...days.map((d) => Math.max(d.n[key], goalOf(d)))) * 1.05, now = dayKey();
  return `<div class="week">${days.map((d) => { const v = d.n[key], is = d.logged ? verdict(key, v, goalOf(d)) : ''; // วันนี้ยังไม่จบ จึงไม่บอกว่าขาด
    return `<div class="${is === 'short' && d.k === now ? '' : is} ${d.k === now ? 'now' : ''}"><span class="num">${d.logged ? (v >= 10 ? Math.round(v) : fmt(v, key)) : ''}</span><i style="--h:${(v / max * 100).toFixed(1)}%" ${d.logged ? '' : 'hidden'}></i><span style="grid-row:3">${d.k === now ? 'วันนี้' : new Date(d.k + 'T12:00').toLocaleDateString('th-TH', { weekday: 'narrow' })}</span></div>`; }).join('')}</div>`;
}
// ผลของสารอาหาร 1 ตัว: เกินหรือขาดเฉลี่ยวันละเท่าไร และเป็นกี่วัน
function weekLine(r, k) {
  const gap = Math.abs(shown(k, r.avg[k]) - shown(k, r.goal[k]));
  const is = gap ? verdict(k, r.avg[k], r.goal[k]) : 'ok', amount = `${fmt(gap, k)} ${UNIT[k]}`;
  const days = [r.over[k] && `เกิน ${r.over[k]}`, r.short[k] && `ขาด ${r.short[k]}`].filter(Boolean).join(' และ');
  const main = is === 'over' ? `<b class="t-over">เกินวันละ ${amount}</b>` : is === 'short' ? `<b class="t-short">ขาดวันละ ${amount}</b>`
    : `<b class="t-ok">${!gap ? 'พอดีเป้า' : r.avg[k] > r.goal[k] ? 'ถึงเป้าแล้ว' : `${verdict(k, 0, 1) === 'ok' ? 'ไม่เกิน' : 'ใกล้เป้า'} ต่ำกว่าเป้าวันละ ${amount}`}</b>`;
  return { is, text: `${main}${days ? ` · ${days} จาก ${r.logged} วัน` : ''}` };
}
const changeText = (c) => (c === null ? '' : Math.abs(c) < 5 ? 'พอ ๆ กับสัปดาห์ก่อน' : `${c > 0 ? 'มากกว่า' : 'น้อยกว่า'}สัปดาห์ก่อน ${Math.abs(c)}%`);
// รายการที่ฉลากไม่ได้บอกสารอาหารตัวนี้ จึงถูกนับเป็น 0
const blanks = (list, k) => { const by = new Map(allFoods().filter((f) => f.missing?.includes(k)).map((f) => [f.id, f])); return list.filter((e) => sameFood(e.name, by.get(e.foodId))).length; };
function weekView(r) {
  if (!r.logged) return '<section class="stack"><h2>สารอาหาร 7 วัน</h2><p class="soft">จดอาหารไว้ พรุ่งนี้จะเริ่มเห็นค่าเฉลี่ยตรงนี้</p></section>';
  const keys = Object.keys(LABEL), line = Object.fromEntries(keys.map((k) => [k, weekLine(r, k)]));
  const names = (is) => keys.filter((k) => line[k].is === is).map((k) => `<span class=nb>${LABEL[k]}</span>`).join(' · ');
  return `<section class="stack"><div><h2>สารอาหาร 7 วัน</h2><p class="soft">เฉลี่ยต่อวันจาก ${r.logged} วันที่จด ไม่รวมวันนี้${r.logged < 3 ? ' จดหลายวันขึ้นจะแม่นขึ้น' : ''}</p></div>
    <dl class="sums">${[['over', 'เกิน'], ['short', 'ขาด'], ['ok', 'อยู่ในเป้า']].map(([is, t]) => `<div><dt class="t-${is}">${t}</dt><dd>${names(is) || 'ไม่มี'}</dd></div>`).join('')}</dl>
    <p class="soft">แตะแต่ละตัวเพื่อดูว่ามาจากเมนูไหน</p>
    <div class="nuts">${keys.map((k) => `<button class="tap" data-a="week-of" data-v="${k}">${bar(k, r.avg[k], r.goal[k], line[k].is)}<small>${line[k].text}${r.change[k] === null ? '' : `<br>${changeText(r.change[k])}`}</small></button>`).join('')}</div>
    <p class="soft">วันที่จดไม่ครบจะทำให้ค่าเฉลี่ยต่ำกว่าที่กินจริง</p></section>`;
}
function weekSheet(k) {
  const r = week7(), top = topSources(r.entries, k), n = blanks(r.entries, k), s = weekLine(r, k);
  open(`${LABEL[k]} 7 วัน`, `<p class="num">เฉลี่ยวันละ <b>${fmt(r.avg[k], k)} ${UNIT[k]}</b> จากเป้า ${fmt(r.goal[k], k)} ${UNIT[k]}<br>${s.text}</p>
    ${weekBars(k, r.days, (d) => (k === 'kcal' ? d.kcalGoal : r.goal[k]))}
    ${r.over[k] || r.short[k] ? `<p class="soft">${[r.over[k] && 'แท่งสีแดงคือวันที่เกินเป้า', r.short[k] && 'แท่งสีเหลืองคือวันที่ได้ไม่ถึง 90% ของเป้า'].filter(Boolean).join('<br>')}</p>` : ''}
    ${n ? `<p class="msg warn">มี ${n} รายการที่ฉลากไม่ได้บอก${LABEL[k]} ค่าจริงอาจสูงกว่านี้</p>` : ''}
    <div><h3>มาจากเมนูไหนมากที่สุด</h3>${top.map((x) => `<div class="entry"><span>${esc(x.name)}<small class="num">กิน ${x.n} ครั้ง รวม ${fmt(x.v, k)} ${UNIT[k]}</small></span><b class="num">${Math.round(x.share * 100)}%</b></div>`).join('') || `<p class="soft">เมนูที่จดไว้ไม่มี${LABEL[k]}</p>`}</div>`);
}
function progressView() {
  const today = dayKey(), r = week7(), now = { k: today, logged: !!db.logs[today]?.length, n: dayTotal(today), kcalGoal: goals().kcal + bonus(today) };
  const p = db.profile, first = Object.keys(db.weights).sort()[0], start = first ? db.weights[first] : p.weight, diff = r2(start - p.weight), st = streakOf(db.logs, today);
  return `<section class="top"><h1>${diff > 0 ? `ลดไปแล้ว ${diff} กก.` : 'ความคืบหน้า'}</h1></section>
    <section class="stack"><div class="row"><div class="grow"><h2>น้ำหนัก</h2><p class="num">ตอนนี้ ${p.weight} กก. ${p.weight > p.target ? `อีก ${r2(p.weight - p.target)} กก. ถึงเป้า` : 'ถึงเป้าแล้ว'}</p></div><button class="go" data-a="weigh">บันทึกน้ำหนัก</button></div>${weightChart()}</section>
    <section class="stack band"><div><h2>แคลอรี่ 7 วัน</h2><p class="num">${r.logged ? `เฉลี่ย ${fmt(r.avg.kcal, 'kcal')} จากเป้า ${fmt(r.goal.kcal, 'kcal')} kcal (ไม่รวมวันนี้)` : now.logged ? 'ค่าเฉลี่ยจะเริ่มพรุ่งนี้' : 'ยังไม่มีข้อมูล'}</p></div>
      ${weekBars('kcal', [...r.days, now], (d) => d.kcalGoal)}${r.logged ? '<p class=soft>สีแดงคือเกินเป้า สีเหลืองคือได้ไม่ถึง 90% ของเป้า</p>' : ''}</section>
    ${weekView(r)}
    <section class="stack band"><h2>บันทึกต่อเนื่อง ${st} วัน</h2><p class="soft">${st ? 'บันทึกอย่างน้อย 1 รายการต่อวันเพื่อให้ต่อเนื่อง' : 'บันทึกอาหารวันนี้เพื่อเริ่มนับ'}</p></section>`;
}

/* ---------- ตั้งค่า ---------- */
// หน้าแรกเป็นรายการหมวด แตะแล้วเปิดหน้าของหมวดนั้น (page = '' คือหน้ารายการ)
let page = '';
const SICON = {
  goal: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>', menus: '<path d="M6 3v7a2 2 0 0 0 4 0V3M8 12v9M17 3c-2 1-3 4-3 7h3zM17 10v11"/>',
  theme: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19"/>', ai: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  data: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>', feedback: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>', about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
};
const THEME_KEY = 'jaan-nee.theme', THEMES = [['auto', 'ตามเครื่อง'], ['light', 'สว่าง'], ['dark', 'มืด']];
const themeNow = () => document.documentElement.dataset.theme || 'auto';
const SEEN_KEY = 'jaan-nee.color-seen', TONES = [['soft', 'นุ่ม'], ['vivid', 'สด'], ['deep', 'เข้ม'], ['gray', 'เทา']], HUE0 = 5; // แถบสีเริ่มที่แดง
const colorSeen = () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* จะแนะนำอีกครั้งตอนเปิดใหม่ */ } };
const needsColorTip = () => { try { return !appColor.now() && !localStorage.getItem(SEEN_KEY); } catch { return false; } };
const hueName = (h) => [[12, 'ชมพูแดง'], [42, 'แดง'], [75, 'ส้ม'], [112, 'เหลือง'], [132, 'เขียวอ่อน'], [165, 'เขียว'], [205, 'เขียวน้ำทะเล'], [245, 'ฟ้า'], [280, 'น้ำเงิน'], [325, 'ม่วง'], [360, 'ชมพู']].find(([to]) => h < to)[1];
const colorName = () => { const c = appColor.now(); return !c ? 'เขียวเดิม' : c.tone === 'gray' ? 'เทา' : `${hueName(c.h)} ${TONES.find(([k]) => k === c.tone)[1]}`; };
const isDark = () => themeNow() === 'dark' || (themeNow() === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
const START = { h: 155, tone: 'vivid' }; // จุดเริ่มของแถบตอนยังไม่เคยเลือก
function rainbow() { const t = (appColor.now() || START).tone, tone = t === 'gray' ? 'vivid' : t; return `linear-gradient(90deg,${Array.from({ length: 61 }, (_, i) => appColor.palette((i * 6 + HUE0) % 360, tone, isDark())[isDark() ? '--go' : { deep: '--track', vivid: '--tray' }[tone] || '--deep']).join(',')})`; }
function colorView() {
  const c = appColor.now(), h = (c || START).h;
  return `<div id="color" class="stack"><div class="row"><h2 class="grow">สีแอป</h2><b id="color-name" aria-live="polite">${colorName()}</b></div>${tray(SAMPLE[0], { ...SAMPLE[1], sugar: 12 })}
    <input type="range" id="hue" min="0" max="359" step="1" value="${(h - HUE0 + 360) % 360}" aria-label="เลือกสี" aria-valuetext="${colorName()}" style="--rainbow:${rainbow()}" ${c?.tone === 'gray' ? 'disabled' : ''}>
    <div class="seg" role="group" aria-label="โทนสี">${TONES.map(([k, t]) => `<button data-a="tone" data-v="${k}" aria-pressed="${c?.tone === k}">${t}</button>`).join('')}</div>
    <button class="wide" data-a="color-reset" ${c ? '' : 'disabled'}>กลับเป็นสีเขียวเดิม</button></div>`;
}
function refreshColor() { // แก้เฉพาะจุด ไม่วาดใหม่ นิ้วที่ลากอยู่จะได้ไม่หลุด
  const box = $('#hue'); if (!box) return;
  const c = appColor.now(); $('#color-name').textContent = colorName(); box.setAttribute('aria-valuetext', colorName()); box.disabled = c?.tone === 'gray';
  document.querySelectorAll('[data-a=tone]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === c?.tone)); $('[data-a=color-reset]').disabled = !c;
  const r = rainbow(); if (box.dataset.r !== r) { box.dataset.r = r; box.style.setProperty('--rainbow', r); }
}
let colorTimer;
function pickColor(c) { const kept = appColor.set(c); refreshColor(); clearTimeout(colorTimer); if (!kept) colorTimer = setTimeout(() => toast('เปลี่ยนสีแล้ว แต่จำไว้ในเครื่องไม่ได้'), 400); }
function settingsList() {
  const p = db.profile, mine = db.custom.length, fixed = Object.keys(db.fixes).length, due = backupDue(db, { ...backup, later: '' }, dayKey());
  return [
    ['goal', 'เป้าหมายของฉัน', `${fmt(goals().kcal, 'kcal')} kcal ต่อวัน ${p.rate && p.weight > p.target ? `ลดถึง ${p.target} กก.` : 'รักษาน้ำหนัก'}`],
    ['menus', 'เมนูของฉัน', mine || fixed ? [mine && `เพิ่มเอง ${mine}`, fixed && `แก้ตัวเลข ${fixed}`].filter(Boolean).join(' · ') : 'ยังไม่มีเมนูที่เพิ่มหรือแก้เอง'],
    ['theme', 'ธีม', `${THEMES.find(([k]) => k === themeNow())[1]} · ${colorName()}`],
    ['ai', 'AI อ่านรูป', PHOTO_SOON ? 'Coming soon' : PROVIDERS[ai.provider].name + (ai.provider === 'paste' ? '' : ai[ai.provider].key ? ' · ใส่ key แล้ว' : ' · ยังไม่มี key')],
    ['data', 'ข้อมูลและการสำรอง', backup.last ? `สำรองล่าสุด ${dateText(backup.last)}` : 'ยังไม่เคยสำรอง', due],
    ...(backend.on ? [['feedback', 'ส่งความเห็น', fb.text.trim() ? 'มีข้อความที่ยังไม่ได้ส่ง' : 'อยากให้แอปเพิ่มหรือแก้อะไร']] : []),
    ['about', 'ที่มาของตัวเลข', 'ฐานข้อมูลอาหารและข้อจำกัด'],
  ];
}
const PAGES = {
  goal: () => {
    const p = db.profile;
    return `<section class="stack"><div id="plan" class="stack">${planView(p)}</div>${rateView(p)}</section>
    <section class="stack"><h2>เป้าหมาย</h2><div class="two">${field('s-target', 'น้ำหนักเป้าหมาย (กก.)', p.target, NUM)}${field('s-water', 'เป้าน้ำดื่ม (ml)', p.water, NUM)}</div></section>
    <section class="stack"><h2>ร่างกาย</h2><p class="soft">ใช้คำนวณพลังงานเท่านั้น แก้แล้วเป้าด้านบนเปลี่ยนทันที</p>
      <div class="field" role="group" aria-labelledby="s-sex-h"><b id="s-sex-h">เพศที่ใช้คำนวณ</b><div class="seg">${[['female', 'หญิง'], ['male', 'ชาย']].map(([k, t]) => `<button data-a="s-sex" data-v="${k}" aria-pressed="${p.sex === k}">${t}</button>`).join('')}</div></div>
      ${field('s-born', 'วันเกิด', p.born, `type="date" max="${dayKey()}" min="1920-01-01"`)}<p id="born-error" class="msg over" role="alert" hidden></p>
      ${field('s-height', 'ส่วนสูง (ซม.)', p.height, NUM)}
      <label class="field" for="s-activity">การขยับตัว<select id="s-activity">${ACTIVITY.map(([v, t]) => `<option value="${v}" ${p.activity === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" id="s-addback" ${p.addBack ? 'checked' : ''}><span>บวกแคลจากการออกกำลังกาย<br><small>บวกคืนครึ่งเดียว เฉพาะส่วนที่เกินจากระดับการขยับตัวด้านบน เพื่อไม่ให้นับซ้ำ</small></span></label></section>`;
  },
  menus: () => `<section class="stack"><h2>เมนูที่เพิ่มเอง</h2>${db.custom.length ? `<div>${db.custom.map((f) => `<div class="row"><p class="grow">${esc(f.th)} <small>${fmt((db.fixes[f.id] || f).per100.kcal, 'kcal')} kcal/100 g</small></p><button class="icon danger" data-a="custom-del" data-v="${esc(f.id)}" aria-label="ลบ ${esc(f.th)}">✕</button></div>`).join('')}</div>` : '<p class="soft">ยังไม่มี เมนูที่เพิ่มจะค้นเจอเหมือนเมนูอื่นในแอป</p>'}<button data-a="custom">เพิ่มเมนูเอง</button></section>
    <section class="stack"><h2>เมนูที่แก้ตัวเลขเอง</h2>${Object.keys(db.fixes).length ? `<p class="soft">กด ✕ เพื่อกลับไปใช้ค่าเดิมของแอป</p><div>${Object.entries(db.fixes).map(([id, f]) => `<div class="row"><p class="grow">${esc(f.name)} <small>${fmt(f.per100.kcal * f.units[0].g / 100, 'kcal')} kcal ต่อ 1 ${esc(f.units[0].name)}</small></p><button class="icon danger" data-a="unfix" data-v="${esc(id)}" aria-label="กลับไปใช้ค่าเดิมของ ${esc(f.name)}">✕</button></div>`).join('')}</div>` : '<p class="soft">ยังไม่มี แตะเมนูแล้วเลือก “แก้สารอาหาร” เพื่อใส่ตัวเลขของคุณเอง</p>'}</section>`,
  theme: () => `<section class="stack"><div class="seg" role="group" aria-label="ธีม">${THEMES.map(([k, t]) => `<button data-a="theme" data-v="${k}" aria-pressed="${themeNow() === k}">${t}</button>`).join('')}</div><p class="soft">“ตามเครื่อง” จะสลับสว่างหรือมืดตามที่ตั้งไว้ใน iPhone</p></section><section>${colorView()}</section>`,
  ai: () => `<section>${soon('ให้ AI ช่วยอ่านอาหารจากรูป กำลังจะมา')}</section>`,
  data: () => `<section class="stack"><p>ไดอารี่อยู่ใน iPhone เครื่องนี้เท่านั้น แอปจะเตือนให้สำรองทุก 7 วัน ไฟล์สำรองไม่มี API key</p>
      <p><b>สำรองล่าสุด: ${backup.last ? dateText(backup.last) : 'ยังไม่เคย'}</b></p>
      <button class="go wide" data-a="backup">สำรองข้อมูล</button><button class="wide" data-a="restore">กู้คืนจากไฟล์</button><input type="file" id="restore" accept=".json,application/json"></section>
    ${backend.on ? `<section><label class="check"><input type="checkbox" id="stats-ok" ${backend.consent ? 'checked' : ''}><span>ส่งสถิติแบบไม่ระบุชื่อ<br><small>วันที่เปิดแอป ชื่อเมนูในแอปที่บันทึก และคำที่ค้นไม่เจอ ไม่ส่งน้ำหนัก ปริมาณ หรือเมนูที่เพิ่มเอง</small></span></label></section>` : ''}
    <section class="stack"><p class="soft">ลบแล้วกู้คืนไม่ได้ ถ้ายังไม่มีไฟล์สำรอง</p><button class="wide danger" data-a="wipe">ลบข้อมูลทั้งหมด</button></section>`,
  feedback: () => `<section class="stack"><p class="soft">เมนูที่ขาด ตัวเลขที่ผิด หรือสิ่งที่ใช้แล้วไม่ถูกใจ บอกได้เลย</p>
      <label class="field" for="fb-text">ข้อความ<textarea id="fb-text" maxlength="1000" placeholder="เช่น อยากได้เมนูร้านส้มตำ">${esc(fb.text)}</textarea></label>
      ${field('fb-name', 'ชื่อ (ไม่บังคับ)', fb.name, 'maxlength="40" autocomplete="off"')}
      <button class="go wide" data-a="fb-send" ${fb.busy ? 'disabled' : ''}>${fb.busy ? 'กำลังส่ง' : 'ส่งข้อความ'}</button><p class="soft">เจ้าของแอปอ่านได้คนเดียว ไม่ต้องใส่ข้อมูลส่วนตัว</p></section>`,
  about: () => `<section class="stack"><h2>อาหารทั่วไป</h2><p>ค่าอาหาร ${(FOODS.length + SOLO.length).toLocaleString('en-US')} รายการ รวมของหวานและเครื่องดื่มทั่วไป เป็นค่าประมาณจากสูตรทั่วไป แต่ละร้านต่างกันได้มาก โดยเฉพาะน้ำมัน น้ำตาล และโซเดียม ค่าน้ำตาลเป็นน้ำตาลทั้งหมด รวมที่มีตามธรรมชาติในผลไม้และนม แอปนี้ไม่ใช่คำแนะนำทางการแพทย์</p></section>
    <section class="stack"><h2>เมนูร้านอาหาร</h2><p>เมนูร้านอาหาร ${RESTAURANTS.length.toLocaleString('en-US')} รายการจาก 12 ร้าน เป็นค่าประมาณทั้งหมด เพราะหาตารางโภชนาการเต็มของสาขาในไทยไม่พบ กด “ดูที่มา” ที่เมนูเพื่อดูวิธีคิด ตรวจเมนูเมื่อ ${new Date(RESTAURANTS_DATE + 'T12:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })} แอปนี้ไม่เกี่ยวข้องกับร้านเหล่านี้</p></section>
    <section class="stack"><h2>ร้านกาแฟและร้านชา</h2><p>เครื่องดื่ม ${CAFE.length} รายการจาก ${CAFES.length} ร้าน (${CAFES.map(esc).join(', ')}) เป็นค่าประมาณทั้งหมด ร้านไม่เผยตัวเลขของสาขาในไทย เลือกขนาด ความหวาน และท็อปปิ้งในแก้วได้ น้ำหนักเป็นกรัมไม่รวมน้ำแข็ง ตรวจเมนูเมื่อ ${new Date(MENUS_DATE + 'T12:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })} แอปนี้ไม่เกี่ยวข้องกับร้านเหล่านี้</p></section>
    <section class="stack"><h2>เซเว่นและร้านสะดวกซื้อ</h2><p>อาหารและเครื่องดื่มในเซเว่นและร้านสะดวกซื้อ ${PRODUCTS.length.toLocaleString('en-US')} รายการ มาจากฉลากที่อาสาสมัครกรอกใน <a href="https://th.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a> (สัญญาอนุญาต <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL</a>) อัปเดต ${new Date(PRODUCTS_DATE + 'T12:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })} ถ้าไม่ตรงกับซองจริง ให้เชื่อซอง</p></section>`,
};
function settingsView() {
  const list = settingsList(), at = PAGES[page] && list.find(([k]) => k === page);
  if (at) return `<section class="top"><button class="link back" data-a="page" data-v="">‹ ตั้งค่า</button><h1>${at[1]}</h1></section>${PAGES[page]()}`;
  return `<section class="top"><h1>ตั้งค่า</h1></section><section class="menu">${list.map(([k, t, now, warn]) => `<button ${k === 'ai' && !PHOTO_SOON ? 'data-a="ai"' : `data-a="page" data-v="${k}"`}><svg viewBox="0 0 24 24" aria-hidden="true">${SICON[k]}</svg><span class="grow">${t}<small ${warn ? 'class="t-short"' : ''}>${esc(now)}</small></span><i aria-hidden="true">›</i></button>`).join('')}</section>`;
}

/* ---------- แผ่นด้านล่าง ---------- */
const sheet = $('#sheet');
function open(title, html) {
  sheet.innerHTML = `<div class="stack"><div class="row"><h2 id="sheet-title" class="grow">${esc(title)}</h2><button class="icon" data-a="close" aria-label="ปิด">✕</button></div>${html}<p id="sheet-error" class="msg over" role="alert" hidden></p></div>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
function sheetError(t) { const e = $('#sheet-error'); if (e) { e.textContent = t; e.hidden = false; e.scrollIntoView({ block: 'nearest' }); } }
let onConfirm = null;
function ask(title, text, button, fn) { onConfirm = fn; open(title, `<p>${esc(text)}</p><button class="wide danger" data-a="confirm">${esc(button)}</button><button class="wide" data-a="close">ยกเลิก</button>`); }
let aiPick;
function aiSheet() {
  const p = aiPick;
  open('AI สำหรับอ่านรูป', `${[['gemini', 'Gemini', 'ส่งรูปอัตโนมัติ มีรุ่นที่ใช้ฟรีแบบจำกัดจำนวน ในแบบฟรี Google นำข้อมูลไปปรับปรุงบริการได้'], ['paste', 'Claude แบบคัดลอก-วาง', 'ใช้บัญชี Claude เดิม ไม่ต้องมี key แต่ต้องสลับแอป'], ['claude', 'Claude (API key)', 'ส่งรูปอัตโนมัติ จ่ายตามการใช้ แยกจากค่าสมาชิก Claude']].map(([v, t, d]) => `<button class="choice" data-a="ai-pick" data-v="${v}" aria-pressed="${p === v}">${t}<small>${d}</small></button>`).join('')}
    ${p === 'paste' ? '' : `<p><a href="${PROVIDERS[p].keyUrl}" target="_blank" rel="noopener noreferrer">เปิดหน้าสร้าง API key</a></p>
      ${field('ai-key', 'API key', ai[p].key, 'type="password" autocomplete="off" autocapitalize="off" spellcheck="false"', 'เก็บในเครื่องนี้ และส่งไปที่ผู้ให้บริการ AI เจ้านี้เท่านั้น')}
      ${field('ai-model', 'รุ่น AI', ai[p].model || PROVIDERS[p].model, 'autocomplete="off" autocapitalize="off" spellcheck="false"', p === 'claude' ? 'รุ่นที่ถูกกว่า: claude-sonnet-5-6 หรือ claude-haiku-5-5' : 'เปลี่ยนได้ถ้า Google ออกรุ่นใหม่')}`}
    <button class="go wide" data-a="ai-save">บันทึก</button>`);
}
function healthSheet(v = db.health[day] || {}) {
  const auto = !PHOTO_SOON && ai.provider !== 'paste' && ai[ai.provider].key;
  open(`Apple Health ${dateText(day)}`, `${auto ? '<input type="file" id="health-shot" accept="image/*"><label class="btn alt" for="health-shot">อ่านจากภาพแคปหน้าจอ</label><p id="health-busy" class="busy" hidden>กำลังอ่านตัวเลข</p>' : PHOTO_SOON ? '' : '<p class="soft">ถ้าใส่ API key แล้ว จะอ่านจากภาพแคปหน้าจอให้ได้ด้วย</p>'}
    ${field('h-active', 'Active Energy (kcal)', v.active || '', NUM, 'ไม่ใช่ Resting Energy')}<div class="two">${field('h-steps', 'ก้าวเดิน', v.steps || '', NUM)}${field('h-exercise', 'ออกกำลังกาย (นาที)', v.exercise || '', NUM)}</div>${field('h-weight', 'น้ำหนัก (กก.)', v.weight || db.weights[day] || '', NUM)}
    <button class="go wide" data-a="health-save">บันทึก</button>`);
}
function setWeight(k, v) {
  if (!Object.keys(db.weights).length && k === dayKey() && v !== db.profile.weight) db.weights[addDays(k, -1)] = db.profile.weight;
  db.weights[k] = v; const last = Object.keys(db.weights).sort().at(-1); db.profile.weight = db.weights[last];
}
let customBack = null;
function customSheet(name) {
  open('เพิ่มเมนูเอง', `<p class="soft">ดูตัวเลขจากฉลากหรือแหล่งที่เชื่อถือได้ ใส่ตามปริมาณที่ระบุ แล้วแอปแปลงให้เอง</p>${field('c-name', 'ชื่อเมนู', name, 'autocomplete="off" maxlength="60"')}
    <div class="two">${field('c-unit', 'หน่วย', 'จาน', 'maxlength="15"', 'เช่น จาน ถ้วย ชิ้น')}${field('c-g', '1 หน่วยหนัก (กรัม)', '', NUM)}</div><h3>สารอาหารใน 1 หน่วย</h3>
    <div class="two">${Object.keys(LABEL).map((k) => field('c-' + k, `${LABEL[k]} (${UNIT[k]})`, '', NUM)).join('')}</div><button class="go wide" data-a="custom-save">บันทึกเมนู</button>`);
}
let pickFor = null; // id ของรายการที่จะเปลี่ยน หรือ null = เพิ่มใหม่
function pickSheet(id) { pickFor = id; open(id ? 'เปลี่ยนเป็นเมนูไหน' : 'เพิ่มอาหาร', '<input id="pq" type="search" placeholder="ค้นหาเมนู" aria-label="ค้นหาเมนู"><div id="plist"></div>'); pickList(''); }
function pickList(q) {
  const cur = draft.items.find((x) => x.id === pickFor), list = search(q || cur?.food.th || 'ข้าว', allFoods(), 20).filter((f) => f !== cur?.food);
  $('#plist').innerHTML = list.map((f) => `<button class="entry" data-a="pick" data-v="${esc(f.id)}"><span>${esc(f.th)}<small>${rough(f) ? `<span class="est">${rangeText(f)}</span>` : esc(f.en || f.group)}</small></span><b class="num">${rough(f) ? fmt(f.per100.kcal * f.units[0].g / 100, 'kcal') : fmt(f.per100.kcal, 'kcal') + '/100 g'}</b></button>`).join('') || '<p class="soft">ไม่พบเมนูนี้</p>';
}
/* เมนูร้าน: ที่มาของตัวเลข และของในชุด */
let INFO = null;
const BASIS = { b: 'เทียบกับแบรนด์เดียวกันในต่างประเทศเป็นหลัก ขนาดและสูตรในไทยอาจต่าง', t: 'มีข้อมูลบางส่วนจากร้านในไทย เช่น น้ำหนักหรือโปรตีน ที่เหลือประมาณ', r: 'คำนวณจากส่วนประกอบ น้ำหนักและสูตรซอสเป็นการประเมิน' };
// แหล่งของเมนูนี้ รวมแหล่งของเมนูย่อยในชุดด้วย
function sourcesOf(f, seen = new Set()) {
  const [, , anchor, parts] = INFO.items[f.id]; if (anchor) seen.add(anchor);
  for (const [name, , , , src] of parts) {
    const sub = src === 'เมนูในร้าน' && RESTAURANTS.find((x) => x.shop === f.shop && x.bare === name && x !== f);
    if (sub) sourcesOf(sub, seen); else seen.add(/^USDA/.test(src) ? 'USDA' : src);
  }
  return seen;
}
let MENU_INFO = null;
async function menuSource(id) {
  const f = menuById.get(id); open(f.th, '<p class="busy" role="status">กำลังเปิดที่มา</p>');
  const mine = $('#sheet-title');
  try { MENU_INFO ??= (await import('./menus-info.js?v=17')).MENU_INFO; } catch { if (mine.isConnected) open(f.th, '<p class="msg over">เปิดที่มาไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่</p>'); return; }
  if (!mine.isConnected || !sheet.open) return;
  const [note, sold, size, parts, refs, own] = MENU_INFO.items[id], link = (i, text) => { const s = MENU_INFO.src[i]; return s ? `<a href="${esc(s[1])}" target="_blank" rel="noopener noreferrer">${esc(text || s[0])}</a>` : ''; };
  const s = f.cup?.sizes[f.cup.def], used = [...new Set([own, ...refs.map((r) => r[2])])].filter((i) => i >= 0);
  open(f.th, `<p><b class="num">${fmt(f.per100.kcal * f.units[0].g / 100, 'kcal')} kcal</b> ต่อ 1 ${esc(f.units[0].name)}${f.cup && f.cup.sizes.length > 1 ? ` ${esc(size)}` : ''}${s?.z && f.cup.normal !== 100 ? ` หวาน ${f.cup.normal}%` : ''} · <span class="est">${rangeText(f)}</span></p>
    ${s?.z && f.cup.normal !== 100 ? `<p class="soft">หวานปกติของร้านคือ ${f.cup.normal}% ของสูตรเดิม ตั้งแต่ 11 ก.พ. 2569 ตารางด้านล่างคิดที่หวาน 100% (${fmt(s.n[0], 'kcal')} kcal)</p>` : ''}
    ${note ? `<p class="soft">${esc(note)}</p>` : ''}
    ${parts.length ? `<table class="src"><thead><tr><th>คิดจาก</th><th>กรัม</th><th>kcal</th></tr></thead><tbody>${parts.map(([n, g, k]) => `<tr><td>${esc(n)}</td><td class="num">${r2(g)}</td><td class="num">${fmt(k, 'kcal')}</td></tr>`).join('')}</tbody></table>` : `<p>ใช้ตัวเลขจาก ${link(own)}</p>`}
    ${refs.length ? `<table class="src"><thead><tr><th>เทียบกับ</th><th>kcal</th></tr></thead><tbody>${refs.map(([n, k, i]) => `<tr><td>${esc(n)}<small>${esc(MENU_INFO.src[i]?.[0] || '')}</small></td><td class="num">${fmt(k, 'kcal')}</td></tr>`).join('')}</tbody></table>` : '<p class="soft">ไม่พบค่าจากแหล่งอื่นมาเทียบ</p>'}
    ${used.length || sold >= 0 ? `<div><h3>ตรวจเองได้ที่</h3><ul class="links">${sold >= 0 ? `<li>${link(sold)}</li>` : ''}${used.map((i) => `<li>${link(i)}</li>`).join('')}</ul></div>` : ''}`);
}
async function sourceSheet(f) {
  if (f.id.startsWith('m:')) return menuSource(f.id);
  open(f.th, '<p class="busy" role="status">กำลังเปิดที่มา</p>');
  const mine = $('#sheet-title');
  try { INFO ??= (await import('./restaurants-info.js?v=17')).INFO; } catch { if (mine.isConnected) open(f.th, '<p class="msg over">เปิดที่มาไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่</p>'); return; }
  if (!mine.isConnected || !sheet.open) return;
  const m = menuById.get(f.id), [basis, note, anchor, parts] = INFO.items[f.id], all = sourcesOf(m), used = [...all].filter((s) => INFO.src[s]);
  open(m.th, `<p><b class="num">${fmt(m.per100.kcal * m.units[0].g / 100, 'kcal')} kcal</b> ต่อ 1 ${esc(m.units[0].name)} · <span class="est">${rangeText(m)}</span></p><p>${BASIS[basis]}${anchor ? ` และปรับพลังงานให้ตรงกับ ${esc(INFO.src[anchor][0])}` : ''}</p>${note ? `<p class="soft">${esc(note)}</p>` : ''}
    <table class="src"><thead><tr><th>${m.parts ? 'ในชุดมี' : 'คิดจาก'}</th><th>กรัม</th><th>kcal</th></tr></thead><tbody>${parts.map(([n, q, g, k, s]) => `<tr><td>${esc(n)}${q && q !== 1 ? ` × ${q}` : ''}<small>${esc(INFO.src[s]?.[0] || s)}</small></td><td class="num">${fmt(g, 'kcal')}</td><td class="num">${fmt(k, 'kcal')}</td></tr>`).join('')}</tbody></table>
    <div><h3>ตรวจเองได้ที่</h3><ul class="links"><li><a href="${esc(INFO.shops[m.shop])}" target="_blank" rel="noopener noreferrer">เมนูของ ${esc(m.shop)}</a></li>${used.map((s) => `<li><a href="${esc(INFO.src[s][1])}" target="_blank" rel="noopener noreferrer">${esc(INFO.src[s][0])}</a></li>`).join('')}${all.has('USDA') ? '<li><a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener noreferrer">USDA FoodData Central</a> ค่าวัตถุดิบ ค้นด้วยเลขรหัสท้ายคำว่า USDA</li>' : ''}</ul></div>`);
}
let setEdit = null; // { x, base, qtys }
function partsSheet(x) { const base = menuById.get(x.food.id); setEdit = { x, base, qtys: [...(x.partQty || base.parts.map((p) => p.qty))] }; partsView(); }
function partsView() {
  const { base, qtys } = setEdit, f = setFood(base, qtys, menuById);
  open('ของในชุด', `<p class="soft">${esc(base.th)} ใส่เท่าที่กินจริงต่อ 1 ชุด</p><div>${base.parts.map((p, i) => { const m = p.food || menuById.get(p.id), n = m.bare || m.th; return `<div class="part"><span>${esc(n)}<small>${fmt(m.per100.kcal * m.units[0].g / 100, 'kcal')} kcal</small></span><button class="icon" data-a="part" data-i="${i}" data-v="-1" aria-label="ลด ${esc(n)}" ${qtys[i] ? '' : 'disabled'}>−</button><b class="num">${r2(qtys[i])}</b><button class="icon" data-a="part" data-i="${i}" data-v="1" aria-label="เพิ่ม ${esc(n)}">+</button></div>`; }).join('')}</div>
    <p class="row"><span class="grow">รวม 1 ชุด</span><b class="num">${f ? fmt(f.per100.kcal * f.units[0].g / 100, 'kcal') : 0} kcal</b></p><button class="go wide" data-a="parts-save" ${f ? '' : 'disabled'}>ใช้ตามนี้</button>`);
}
/* แก้สารอาหารตามหน้ากล่อง */
let labelEdit = null;
const PACKED = /^(แพ็ก|ขวด)$/;
function fixSheet(src) { // src: { id, name, per100, units, missing, unit, item | entry }
  const known = foodById(src.id), main = src.units.find((u) => u.name === 'แพ็ก' || u.name === 'ขวด') || src.units.find((u) => u.name === src.unit) || src.units[0];
  labelEdit = { ...src, keep: sameFood(src.name, known), set: !!(menuById.get(src.id)?.parts || menuById.get(src.id)?.cup), main, basis: 'whole', n: 1, g: String(r2(main.g)), values: {}, touched: new Set() };
  const f = labelEdit, name = esc(main.name);
  open('แก้สารอาหาร', `<p><b>${esc(src.name)}</b></p>
    <div class="stack"><h3>ฉลากบอกค่าต่อ</h3><div class="wrap">${[['whole', `1 ${name}`], ...(main.name !== 'หน่วยบริโภค' && (PACKED.test(main.name) || known?.pack) ? [['serving', '1 หน่วยบริโภค']] : []), ['100', '100 กรัม']].map(([v, t]) => `<button class="chip" data-a="fix-basis" data-v="${v}" aria-pressed="${v === 'whole'}">${t}</button>`).join('')}</div></div>
    <div id="fx-n-box" hidden>${field('fx-n', `1 ${name} มีกี่หน่วยบริโภค`, 1, NUM, 'ดูบรรทัด “จำนวนหน่วยบริโภคต่อ...” บนฉลาก')}</div>
    ${field('fx-g', `1 ${name} หนัก (กรัม)`, f.g, NUM)}
    <div class="two">${Object.keys(LABEL).map((k) => field('fx-' + k, `${LABEL[k]} (${UNIT[k]})`, fixShown(k), NUM)).join('')}</div>
    <p class="soft">แก้เฉพาะช่องที่ไม่ตรง ช่องที่ฉลากไม่บอกปล่อยว่างได้${f.keep ? ' แอปจะจำไว้ใช้ครั้งต่อไป รายการที่บันทึกไปแล้วในวันอื่นไม่เปลี่ยน' : ' แก้เฉพาะรายการนี้'}${f.set && f.keep ? ` ${menuById.get(src.id).cup ? 'แก้วนี้จะเลือกขนาด ความหวาน และท็อปปิ้งไม่ได้' : 'ชุดนี้จะปรับของข้างในไม่ได้'}จนกว่าจะกลับไปใช้ค่าเดิม` : ''}</p>
    <div id="fx-sum" class="stack">${fixSum()}</div><button class="go wide" data-a="fix-save">บันทึกตัวเลขนี้</button>${f.keep && db.fixes[src.id] ? '<button class="wide" data-a="fix-reset">กลับไปใช้ค่าเดิมของแอป</button>' : ''}`);
}
// ช่องที่ยังไม่ได้แตะ แปลงตามแบบฉลากที่เลือกให้เอง ช่องที่พิมพ์แล้วไม่ไปยุ่ง
const fixExact = (k) => { const f = labelEdit; if (f.missing?.includes(k)) return null; return f.basis === '100' ? f.per100[k] : f.per100[k] * f.main.g / 100 / (f.basis === 'serving' && f.n > 0 ? f.n : 1); };
function fixShown(k) { const v = fixExact(k); return v === null ? '' : k === 'kcal' || k === 'sodium' ? Math.round(v) : Math.round(v * 10) / 10; }
function fixRead() {
  const f = labelEdit, values = {};
  for (const k of Object.keys(LABEL)) values[k] = f.touched.has(k) ? (f.values[k].trim() ? readNum(f.values[k]) : null) : fixExact(k);
  return readLabel({ units: f.units, unit: f.main.name, g: readNum(f.g), basis: f.basis, n: f.n, values });
}
function fixSum() {
  const r = fixRead(); if (r.error) return `<p class="msg over">${esc(r.error)}</p>`;
  const g = readNum(labelEdit.g), n = nutrientsFor(r.fix, g);
  return `<p class="row"><span class="grow">รวมทั้ง 1 ${esc(labelEdit.main.name)} (${r2(g)} g)</span><b class="num">${fmt(n.kcal, 'kcal')} kcal</b></p>${r.warnings.map((w) => `<p class="msg warn">${esc(w)}</p>`).join('')}`;
}
function fixRefresh(all) { if (all) for (const k of Object.keys(LABEL)) if (!labelEdit.touched.has(k)) $('#fx-' + k).value = fixShown(k); $('#fx-sum').innerHTML = fixSum(); }
// ใส่ตัวเลขใหม่ (หรือค่าเดิมของแอป) ให้ทุกที่ที่กำลังทำอยู่
function useFood(f, only) {
  for (const x of [draft, ...Object.values(parked)].flatMap((d) => d.items)) {
    if (only ? x !== only : x.food.id !== f.id || !sameFood(x.food.th, f)) continue;
    const u = f.units.find((y) => y.name === x.unit), was = x.food.units.find((y) => y.name === x.unit);
    if (u) { x.grams = x.qty * u.g; if (was) x.src = x.src * u.g / was.g; }
    x.food = f; x.confidence = '';
  }
}
function unfix(id) { const { [id]: _, ...rest } = db.fixes; db.fixes = rest; const f = foodById(id); if (f) useFood(f); return f; }

/* เหลือเท่านี้ กินอะไรได้ */
let fit = { from: 'ทุกร้าน', sodium: true, n: 20 };
const SHOPS = [...new Set(RESTAURANTS.map((f) => f.shop))], CAFES = [...new Set(CAFE.map((f) => f.shop))];
function fitLeft() { const g = goals(), t = dayTotal(dayKey()); return { kcal: g.kcal + bonus(dayKey()) - t.kcal, sodium: g.sodium - t.sodium }; }
function fitSheet() {
  const l = fitLeft(); fit.n = 20;
  if (l.kcal < 1) return open('วันนี้ครบแคลอรี่แล้ว', '<p>ถ้ายังหิว กินได้ แค่บันทึกไว้ตามจริง เกินวันเดียวไม่ได้ทำให้แผนพัง</p>');
  open('เหลือเท่านี้ กินอะไรได้', `<div class="two"><p>แคลอรี่เหลือ<br><b class="num">${fmt(l.kcal, 'kcal')} kcal</b></p><p>โซเดียมเหลือ<br><b class="num">${l.sodium > 0 ? fmt(l.sodium, 'sodium') + ' mg' : 'เต็มแล้ว'}</b></p></div>
    <label class="field" for="fit-from">จากร้านไหน<select id="fit-from">${['ทุกร้าน', ...SHOPS, 'เซเว่น', 'อาหารไทย', 'อาหารต่างชาติ', 'อาหารอินเดีย', 'ของหวาน', ...CAFES, ...(db.custom.length ? ['เมนูของฉัน'] : [])].map((s) => `<option ${s === fit.from ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" id="fit-sodium" ${fit.sodium ? 'checked' : ''}><span>ไม่ให้โซเดียมเกินด้วย</span></label><div id="fitlist">${fitList()}</div>`);
}
function fitList() {
  const s = fit.from, own = { เซเว่น: (f) => f.seven, อาหารไทย: (f) => f.group === 'ไทย', อาหารอินเดีย: (f) => f.group === 'อินเดีย', อาหารต่างชาติ: (f) => f.group === 'ต่างชาติ', ของหวาน: (f) => f.group === 'ของหวาน', เมนูของฉัน: (f) => f.group === 'ของฉัน' }[s] || ((f) => f.shop && (s === 'ทุกร้าน' ? !f.id.startsWith('m:') : f.shop === s));
  const list = fitting(allFoods().filter(own), fitLeft(), fit.sodium);
  if (!list.length) return `<p class="soft">ไม่มีเมนูที่พอดีกับที่เหลือ ลองเปลี่ยนร้าน${fit.sodium ? ' หรือเอาเครื่องหมายหน้าโซเดียมออก' : ''}</p>`;
  return `<p class="soft">${list.length.toLocaleString('en-US')} เมนู เรียงจากโปรตีนมากไปน้อย เมนูร้านเทียบจากแคลอรี่สูงสุดของช่วงประมาณ</p>${list.slice(0, fit.n).map(({ food: f, unit: u, n }) => `<button class="entry" data-a="fit-add" data-v="${esc(f.id)}" data-u="${esc(u.name)}"><span>${esc(f.th)}<small>โปรตีน ${fmt(n.protein, 'protein')} g · โซเดียม ${f.missing?.includes('sodium') ? 'ฉลากไม่ระบุ' : fmt(n.sodium, 'sodium') + ' mg'}${rough(f) ? ` · <span class="est">${rangeText(f)}</span>` : ''}</small></span><b class="num">${fmt(n.kcal, 'kcal')}</b></button>`).join('')}${list.length > fit.n ? '<button class="link" data-a="fit-more">ดูเพิ่ม</button>' : ''}`;
}
let editing = null;
function editSheet(e) {
  editing = { ...e };
  open(e.name, `<div class="two"><label class="field" for="e-qty">ปริมาณ<input id="e-qty" ${NUM} value="${r2(e.qty)}"></label><label class="field" for="e-unit">หน่วย<select id="e-unit">${[...e.units.map((u) => u.name), 'กรัม'].map((u) => `<option ${u === e.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label></div>
    <div class="seg">${MEALS.map((m) => `<button data-a="e-meal" data-v="${m}" aria-pressed="${m === e.meal}">${m}</button>`).join('')}</div><div id="e-n" class="bars">${editN()}</div><div class="wrap"><button class="chip" data-a="edit-fix">แก้สารอาหาร</button>${menuById.has(e.foodId) && !e.fixed ? '<button class="chip" data-a="edit-source">ค่าประมาณ ดูที่มา</button>' : ''}</div>
    <button class="go wide" data-a="e-save">บันทึก</button><button class="wide danger" data-a="e-del">ลบรายการนี้</button>`);
}
function editN() { const n = entryN(editing), g = goals(); return Object.keys(LABEL).map((k) => bar(k, n[k], g[k])).join(''); }
const gramsPer = (o, unit) => (unit === 'กรัม' ? 1 : o.units.find((u) => u.name === unit)?.g || 1);
function changeUnit(x, units, unit) { const g = gramsPer({ units }, unit); x.unit = unit; x.qty = r2(x.grams / g); x.grams = x.qty * g; x.guessed = false; }
function changeQty(x, units, v) { const q = readNum(v); if (!(q >= 0) || q > 20000) return false; x.qty = q; x.grams = q * gramsPer({ units }, x.unit); x.guessed = false; return true; }

/* ---------- การกระทำ ---------- */
// ยังไม่ได้ใส่อะไร: เลือกมื้อตามเวลาตอนนี้ ไม่ค้างเป็นมื้อก่อน (มื้อที่เพิ่งกดเลือกเองใน 30 นาทีไม่เปลี่ยน)
let pickedAt = 0;
function freshMeal() { if (untouched(draft) && Date.now() - pickedAt > 18e5) draft.meal = mealNow(); }
const item = (id) => draft.items.find((x) => x.id === id);
const act = {
  tab: (d) => { if (d.v === 'add' && tab === 'add') return; if (d.v === 'today') day = dayKey(); if (d.v === 'add') freshMeal(); go(d.v); },
  'i-set': (d) => { intro.p[d.k] = d.k === 'activity' ? Number(d.v) : d.v; render(); },
  'i-back': () => { intro.step--; render(); scrollTo(0, 0); },
  'i-next': () => {
    const s = INTRO[intro.step];
    if (!s.ok(intro.p)) { const e = $('#intro-error'); e.textContent = s.hint || 'เลือกหนึ่งข้อก่อน'; e.hidden = false; return; }
    if (intro.step < INTRO.length - 1) { intro.step++; render(); scrollTo(0, 0); return; }
    db.profile = clean({ profile: intro.p }).profile; db.weights[dayKey()] = db.profile.weight; commit(); colorSeen();
    navigator.storage?.persist?.().catch(() => {}); go('today');
  },
  day: (d) => { const k = addDays(day, Number(d.v)); if (k <= dayKey()) { day = k; render(); } },
  'add-day': () => { freshMeal(); go('add'); },
  water: (d) => { db.water[day] = Math.max(0, (db.water[day] || 0) + Number(d.v)); commit(); render(); },
  mode: (d) => { if (mode === d.v) return; const meal = draft.meal; parked[mode] = draft; mode = d.v; draft = parked[mode] || freshDraft(); delete parked[mode]; draft.meal = meal; render(); },
  'pick-suggest': (d) => { const u = draft.unknown[d.i], f = allFoods().find((x) => x.id === d.v); draft.text = normalize(draft.text).replace(u.text, () => ` ${f.th} `).replace(/ +/g, ' ').trim(); reparse(); render(); },
  custom: (d) => { customBack = tab; customSheet(d.v); },
  'custom-save': () => {
    const name = $('#c-name').value.trim(), unit = $('#c-unit').value.trim(), g = readNum($('#c-g').value);
    if (!name || !unit || !(g > 0 && g <= 5000)) return sheetError('กรอกชื่อ หน่วย และน้ำหนักเป็นกรัมให้ครบ');
    if (!(readNum($('#c-kcal').value) >= 0) || !$('#c-kcal').value.trim()) return sheetError('กรอกแคลอรี่ของ 1 หน่วย');
    const per100 = zero();
    for (const k in per100) { const v = $('#c-' + k).value.trim() ? readNum($('#c-' + k).value) : 0; if (!(v >= 0)) return sheetError(`ช่อง${LABEL[k]}ต้องเป็นตัวเลข`); per100[k] = v / g * 100; }
    if (per100.kcal > 900.5) return sheetError('แคลอรี่สูงเกินไปเมื่อเทียบกับน้ำหนัก ตรวจตัวเลขอีกครั้ง');
    const f = { id: 'my:' + newId(), th: name, en: '', alias: [], group: 'ของฉัน', per100, units: [{ name: unit, g }] };
    db.custom = [...db.custom, f]; commit(); sheet.close();
    if (customBack === 'add') { const n = normalize(name).trim(); if (mode === 'type' && normalize(draft.text).includes(n)) reparse(); else addFood(f); }
    render(); toast('เพิ่มเมนูแล้ว');
  },
  'custom-del': (d) => { const old = db.custom, was = db.fixes, { [d.v]: _, ...rest } = was; db.custom = old.filter((f) => f.id !== d.v); db.fixes = rest; commit(); render(); toast('ลบเมนูแล้ว', () => { db.custom = old; db.fixes = was; commit(); render(); }); },
  group: (d) => { browse.group = d.v; browse.n = 0; $('#browse').innerHTML = browseView(); },
  'brand-all': (d) => { browse = { q: d.v, group: 'ทั้งหมด', n: 40 }; $('#browse').innerHTML = browseView(); $('#browse').scrollIntoView({ block: 'start' }); },
  'browse-all': () => { browse.n = (browse.n || 12) + 100; $('#blist').innerHTML = browseList(); },
  'add-food': (d) => { const f = allFoods().find((x) => x.id === d.v); addFood(f); refreshDraft(); toast(`เพิ่ม${f.th}แล้ว`); $('#draft').scrollIntoView({ block: 'start' }); },
  online: async () => {
    const q = browse.q, mine = online = { q, busy: true }, show = () => { if (online === mine && browse.q === q && $('#blist')) $('#blist').innerHTML = browseList(); };
    show();
    try { Object.assign(mine, await searchOnline(q), { busy: false }); } catch (e) { mine.busy = false; mine.error = e.message; }
    show();
  },
  'add-online': (d) => { // เก็บไว้ใน "ของฉัน" ครั้งหน้าใช้ได้เลยไม่ต้องค้นใหม่
    const f = { ...online.foods[d.v], group: 'ของฉัน' };
    db.custom = [...db.custom.filter((x) => x.id !== f.id), f]; commit();
    addFood(f); refreshDraft(); $('#browse').innerHTML = browseView(); toast(`เพิ่ม${f.th}แล้ว`); $('#draft').scrollIntoView({ block: 'start' });
  },
  'add-more': () => pickSheet(null),
  swap: (d) => pickSheet(d.id),
  pick: (d) => {
    const f = allFoods().find((x) => x.id === d.v), x = item(pickFor);
    if (x) { Object.assign(x, f.shop || f.cup ? toGrams(f) : { unit: 'กรัม', qty: Math.round(x.grams), grams: Math.round(x.grams) }, { food: f, guessed: false, partQty: null, cup: null, topsOpen: false }); x.confidence = ''; x.manual = true; } else addFood(f);
    sheet.close(); refreshDraft();
  },
  fix: (d) => { const x = item(d.id), f = x.food; fixSheet({ id: f.id, name: f.th, per100: f.per100, units: f.units, missing: f.missing, unit: x.unit, item: x }); },
  'edit-fix': () => { if (!editing.units.length) editing.units = [{ name: 'ที่', g: Math.max(1, editing.grams) }]; const e = editing, f = foodById(e.foodId); fixSheet({ id: e.foodId, name: e.name, per100: e.per100, units: e.units, missing: sameFood(e.name, f) ? f.missing : [], unit: e.unit, entry: e }); },
  'fix-basis': (d) => { labelEdit.basis = d.v; sheet.querySelectorAll('[data-a=fix-basis]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === d.v)); $('#fx-n-box').hidden = d.v !== 'serving'; fixRefresh(true); },
  'fix-save': () => {
    const f = labelEdit, r = fixRead(); if (r.error) return sheetError(r.error);
    if (f.keep) { db.fixes = { ...db.fixes, [f.id]: { name: f.name, ...r.fix } }; useFood(foodById(f.id)); } else if (f.item) useFood(applyFix(f.item.food, r.fix), f.item);
    if (f.entry) db.logs[day] = db.logs[day].map((e) => (e.id === f.entry.id ? cleanEntry(refit(f.entry, r.fix)) : e));
    commit(); sheet.close(); if (f.entry) render(); else refreshDraft();
    toast(f.keep ? 'แก้แล้ว ครั้งต่อไปใช้ตัวเลขนี้' : 'แก้เฉพาะรายการนี้แล้ว');
  },
  'fix-reset': () => {
    const s = labelEdit, f = unfix(s.id);
    if (s.entry && f) db.logs[day] = db.logs[day].map((e) => (e.id === s.entry.id ? cleanEntry({ ...refit(s.entry, f), fixed: false }) : e));
    commit(); sheet.close(); if (s.entry) render(); else refreshDraft(); toast('กลับไปใช้ค่าเดิมแล้ว');
  },
  unfix: (d) => { const old = db.fixes; unfix(d.v); commit(); render(); toast('กลับไปใช้ค่าเดิมแล้ว', () => { db.fixes = old; const f = foodById(d.v); if (f) useFood(f); commit(); render(); }); },
  fit: () => fitSheet(),
  'fit-more': () => { fit.n += 40; $('#fitlist').innerHTML = fitList(); },
  'fit-add': (d) => { const f = foodById(d.v); sheet.close(); if (mode !== 'type') act.mode({ v: 'type' }); freshMeal(); addFood(f, { qty: 1, unit: { name: d.u } }); go('add'); $('#draft').scrollIntoView({ block: 'start' }); toast('ตรวจปริมาณ แล้วกดบันทึกมื้อนี้'); },
  repeat: (d) => { const xs = (db.logs[d.day] || []).filter((e) => e.meal === d.v); if (!xs.length) return; log(xs.map((e) => ({ ...renew(e), id: newId(), meal: draft.meal })), `บันทึกมื้อ${draft.meal} ${xs.length} รายการแล้ว`); go('today'); },
  'past-all': () => { pastAll = true; render(); },
  source: (d) => sourceSheet(item(d.id).food),
  'edit-source': () => sourceSheet(menuById.get(editing.foodId)),
  parts: (d) => partsSheet(item(d.id)),
  part: (d) => { const i = Number(d.i), top = sheet.scrollTop; setEdit.qtys[i] = Math.max(0, r2(setEdit.qtys[i] + 0.5 * Number(d.v))); partsView(); sheet.scrollTop = top; const b = sheet.querySelectorAll(`[data-a=part][data-i="${i}"]`); (b[d.v === '1' ? 1 : 0].disabled ? b[1] : b[d.v === '1' ? 1 : 0]).focus({ preventScroll: true }); },
  'parts-save': () => {
    const { x, base, qtys } = setEdit, f = setFood(base, qtys, menuById); if (!f) return;
    const n = x.grams / x.food.units[0].g; // จำนวนชุดเท่าเดิม
    x.food = f; x.partQty = qtys; x.qty = x.unit === 'กรัม' ? Math.round(n * f.units[0].g) : x.qty; x.grams = x.unit === 'กรัม' ? x.qty : n * f.units[0].g;
    sheet.close(); refreshDraft();
  },
  // เลือกของในแก้ว จำนวนแก้วเท่าเดิม
  cup: (d) => {
    const x = item(d.id), c = x.food.cup, now = { size: c.def, sweet: c.normal, tops: [], ...x.cup }, n = x.grams / x.food.units[0].g;
    x.cup = d.k === 'top' ? { ...now, tops: now.tops.includes(d.v) ? now.tops.filter((t) => t !== d.v) : [...now.tops, d.v] } : { ...now, [d.k]: Number(d.v) };
    const f = cupFood(foodById(x.food.id), x.cup), g = f.units[0].g; x.food = f; x.grams = n * g; if (x.unit === 'กรัม') { x.qty = Math.round(x.grams); x.grams = x.qty; }
    refreshDraft(); $(`[data-a=cup][data-id="${d.id}"][data-k="${d.k}"][data-v="${d.v}"]`)?.focus({ preventScroll: true });
  },
  'cup-tops': (d) => { const x = item(d.id); x.topsOpen = !x.topsOpen; refreshDraft(); $(`[data-a=cup-tops][data-id="${d.id}"]`)?.focus({ preventScroll: true }); },
  step: (d) => { const x = item(d.id), by = x.unit === 'กรัม' ? 10 : 0.5; changeQty(x, x.food.units, Math.max(by, r2(x.qty + by * Number(d.v)))); refreshDraft(); $(`[data-a=step][data-id="${d.id}"][data-v="${d.v}"]`)?.focus({ preventScroll: true }); },
  drop: (d) => { const x = item(d.id); if (x.manual) draft.items = draft.items.filter((y) => y !== x); else x.removed = true; draft.questions = draft.questions.filter((q) => q.target !== d.id); refreshDraft(); },
  meal: (d) => { draft.meal = d.v; pickedAt = Date.now(); if (mode === 'fav') return render(); document.querySelectorAll('[data-a=meal]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === d.v)); },
  answer: (d) => {
    const q = draft.questions[d.i], o = q.options[d.j], x = item(q.target); if (!x) return;
    q.base ??= { food: x.food, grams: x.grams }; // ตอบใหม่ได้โดยเริ่มจากค่าเดิม
    x.food = o.food || q.base.food; x.grams = o.grams || q.base.grams; x.qty = Math.round(x.grams); x.unit = 'กรัม'; x.confidence = '';
    draft.items = draft.items.filter((y) => y.from !== q.target + d.i);
    if (o.add && o.addGrams) draft.items.push({ food: o.add, qty: o.addGrams, unit: 'กรัม', grams: o.addGrams, id: newId(), manual: true, from: q.target + d.i });
    q.chosen = Number(d.j); refreshDraft();
  },
  save: () => {
    const xs = active().filter((x) => x.grams > 0); if (!xs.length) return toast('ใส่ปริมาณก่อนบันทึก');
    log(xs.map(asEntry), `บันทึกมื้อ${draft.meal}แล้ว`); draft = freshDraft(); pickedAt = 0; go('today');
  },
  'fav-save': () => { const xs = active().filter((x) => x.grams > 0); if (!xs.length) return; open('เก็บเป็นเมนูโปรด', `${field('f-name', 'ชื่อ', xs.map((x) => x.food.th).join(' + ').slice(0, 60), 'maxlength="60"')}<button class="go wide" data-a="fav-ok">เก็บ</button>`); },
  'fav-ok': () => { db.favs.push({ id: newId(), name: $('#f-name').value.trim() || 'เมนูโปรด', items: active().filter((x) => x.grams > 0).map(asEntry) }); commit(); sheet.close(); toast('เก็บเป็นเมนูโปรดแล้ว'); },
  'fav-log': (d) => { const f = db.favs.find((x) => x.id === d.v); log(f.items.map((e) => ({ ...renew(e), id: newId(), meal: draft.meal })), `บันทึก${f.name}แล้ว`); go('today'); },
  'fav-del': (d) => { const old = db.favs; db.favs = old.filter((f) => f.id !== d.v); commit(); render(); toast('ลบเมนูโปรดแล้ว', () => { db.favs = old; commit(); render(); }); },
  again: (d) => { const e = Object.values(db.logs).flat().find((x) => x.id === d.v); log([{ ...renew(e), id: newId(), meal: draft.meal }], `บันทึก${e.name}แล้ว`); render(); }, // อยู่หน้าเดิม กดต่อได้อีกหลายอย่าง
  scan: async () => {
    const mine = draft, p = ai.provider; mine.busy = true; mine.error = ''; mine.items = []; mine.questions = []; mine.scanned = false; render();
    try {
      const raw = await askAI(p, { key: ai[p].key, model: ai[p].model || PROVIDERS[p].model, prompt: foodPrompt(FOODS.concat(db.custom), mine.note), schema: FOOD_SCHEMA, image: mine.photo.base64 });
      if (draft === mine) useAnswer(raw);
    } catch (e) { mine.error = e.message; }
    mine.busy = false; if (draft === mine && tab === 'add') { render(); if (active().length) $('#draft').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  },
  'copy-prompt': async () => { try { await navigator.clipboard.writeText(pastePrompt(FOODS.concat(db.custom), draft.note)); toast('คัดลอกแล้ว ไปวางใน Claude พร้อมรูป'); } catch { toast('คัดลอกไม่ได้ ลองอีกครั้ง'); } },
  'use-answer': () => { try { useAnswer(extractJson($('#answer').value)); } catch (e) { draft.error = e.message; } render(); if (active().length) $('#draft').scrollIntoView({ block: 'start' }); },
  ai: () => { aiPick = ai.provider; aiSheet(); },
  'ai-pick': (d) => { aiPick = d.v; aiSheet(); },
  'ai-save': () => {
    if (aiPick !== 'paste') { ai[aiPick] = { key: $('#ai-key').value.trim(), model: $('#ai-model').value.trim() }; if (!ai[aiPick].key) return sheetError('ใส่ API key ก่อน หรือเลือกแบบคัดลอก-วาง'); }
    ai.provider = aiPick; saveAI(ai); sheet.close(); render(); toast('บันทึกการตั้งค่า AI แล้ว');
  },
  health: () => healthSheet(),
  'health-save': () => {
    const v = {}; for (const [k, max] of [['active', 10000], ['steps', 200000], ['exercise', 1440], ['weight', 300]]) { const t = $('#h-' + k).value.trim().replace(/,/g, ''); v[k] = t ? readNum(t) : 0; if (!(v[k] >= 0 && v[k] <= max)) return sheetError('มีช่องที่ไม่ใช่ตัวเลขหรือสูงผิดปกติ'); }
    if (v.weight && v.weight < 30) return sheetError('น้ำหนักต่ำผิดปกติ ตรวจอีกครั้ง');
    db.health[day] = { active: Math.round(v.active), steps: Math.round(v.steps), exercise: Math.round(v.exercise) }; if (v.weight) setWeight(day, r2(v.weight));
    commit(); sheet.close(); render(); toast('บันทึกข้อมูลสุขภาพแล้ว');
  },
  weigh: () => open('บันทึกน้ำหนัก', `${field('w-day', 'วันที่', dayKey(), `type="date" max="${dayKey()}"`)}${field('w-kg', 'น้ำหนัก (กก.)', '', NUM)}<button class="go wide" data-a="weigh-save">บันทึก</button>`),
  'weigh-save': () => { const v = readNum($('#w-kg').value), k = $('#w-day').value; if (!(v >= 30 && v <= 300) || !k || k > dayKey()) return sheetError('กรอกวันที่และน้ำหนัก 30-300 กก.'); setWeight(k, r2(v)); commit(); sheet.close(); render(); toast('บันทึกน้ำหนักแล้ว'); },
  edit: (d) => editSheet(db.logs[day].find((e) => e.id === d.v)),
  'e-meal': (d) => { editing.meal = d.v; sheet.querySelectorAll('[data-a=e-meal]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === d.v)); },
  'e-save': () => { if (!(editing.grams > 0)) return sheetError('ใส่ปริมาณมากกว่า 0'); db.logs[day] = db.logs[day].map((e) => (e.id === editing.id ? cleanEntry(editing) : e)); commit(); sheet.close(); render(); },
  'e-del': () => { const k = day, old = db.logs[k]; db.logs[k] = old.filter((e) => e.id !== editing.id); commit(); sheet.close(); render(); toast('ลบแล้ว', () => { db.logs[k] = old; commit(); render(); }); },
  backup: async () => {
    const name = `jaan-nee-${dayKey()}.json`, file = new File([JSON.stringify(db)], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); backedUp(); toast('สำรองข้อมูลแล้ว'); } catch (e) { if (e.name !== 'AbortError') toast('ส่งออกไม่ได้ ลองอีกครั้ง'); } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    backedUp(); toast('ดาวน์โหลดไฟล์สำรองแล้ว');
  },
  'backup-later': () => { backup.later = dayKey(); saveBackup(backup); render(); },
  'stats-yes': () => { backend.setConsent(true); sendStats(); render(); toast('ขอบคุณที่ช่วยส่งสถิติ'); },
  'stats-no': () => { backend.setConsent(false); render(); },
  'fb-send': async () => {
    const text = fb.text.trim(); if (!text) { toast('พิมพ์ข้อความก่อนส่ง'); $('#fb-text').focus(); return; }
    const show = () => { if (tab === 'settings') { const y = scrollY; render(); scrollTo(0, y); } };
    fb.busy = true; show();
    try { await backend.feedback(text, fb.name.trim(), VERSION); if (fb.text.trim() === text) fb.text = ''; toast('ส่งแล้ว ขอบคุณที่บอก'); } catch { toast('ส่งไม่สำเร็จ ข้อความยังอยู่ ลองกดส่งอีกครั้ง'); }
    fb.busy = false; show();
  },
  page: (d) => { page = d.v; $('#main').classList.remove('roomy'); render(); scrollTo(0, 0); },
  's-sex': (d) => { db.profile.sex = d.v; commit(); $('#plan').innerHTML = planView(db.profile); document.querySelectorAll('[data-a=s-sex]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === d.v)); },
  restore: () => $('#restore').click(),
  theme: (d) => {
    const root = document.documentElement;
    if (d.v === 'auto') delete root.dataset.theme; else root.dataset.theme = d.v;
    try { if (d.v === 'auto') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, d.v); } catch { toast('เปลี่ยนธีมแล้ว แต่จำไว้ในเครื่องไม่ได้'); }
    document.querySelectorAll('[data-a=theme]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === d.v));
    refreshColor();
  },
  tone: (d) => pickColor({ h: (appColor.now() || START).h, tone: d.v }),
  'color-reset': () => { pickColor(null); $('#hue').value = START.h - HUE0; },
  'color-go': () => { colorSeen(); go('settings'); act.page({ v: 'theme' }); $('#color').scrollIntoView({ block: 'start' }); },
  'color-no': () => { colorSeen(); render(); },
  wipe: () => ask('ลบข้อมูลทั้งหมด', 'ไดอารี่ น้ำหนัก เมนูโปรด และ API key ในเครื่องนี้จะหายไปและกู้คืนไม่ได้ ถ้ายังไม่ได้สำรอง', 'ลบทั้งหมด', () => { wipe(); localStorage.removeItem(STATS_KEY); localStorage.removeItem(THEME_KEY); localStorage.removeItem(appColor.KEY); localStorage.removeItem(SEEN_KEY); location.reload(); }),
  confirm: () => { sheet.close(); onConfirm?.(); },
  close: () => sheet.close(),
  'week-of': (d) => weekSheet(d.v),
};
document.addEventListener('click', (ev) => {
  if (ev.target === sheet) { sheet.close(); return; }
  const b = ev.target.closest('[data-a]'); if (b && !b.disabled) act[b.dataset.a]?.(b.dataset);
});

document.addEventListener('input', (ev) => {
  const t = ev.target, d = t.dataset;
  if (t.id === 'q') { draft.text = t.value; reparse(); $('#unknown').innerHTML = unknownView(); refreshDraft(); missSoon(() => (draft.text === t.value ? draft.unknown.filter((u) => !u.brand && !u.shop).map((u) => u.text) : [])); }
  else if (t.id === 'bq') { browse.q = t.value; $('#blist').innerHTML = browseList(); missSoon(() => (browse.q === t.value && browse.q.trim() && !search(browse.q, allFoods(), 1).length ? [browse.q] : [])); }
  else if (t.id === 'fb-text') fb.text = t.value;
  else if (t.id === 'fb-name') fb.name = t.value;
  else if (t.id === 'pq') pickList(t.value);
  else if (t.id === 'note') draft.note = t.value;
  else if (d.qty) { const x = item(d.qty); if (changeQty(x, x.food.units, t.value || 0)) { $(`[data-kcal="${x.id}"]`).textContent = `${fmt(x.food.per100.kcal * x.grams / 100, 'kcal')} kcal`; $(`[data-g="${x.id}"]`).textContent = Math.round(x.grams); if (rough(x.food) && !x.food.fixed) $(`[data-range="${x.id}"]`).textContent = rangeText(x.food, x.grams); $('#total').innerHTML = totalView(); } }
  else if (t.id?.startsWith('fx-')) {
    const k = t.id.slice(3), f = labelEdit;
    if (k === 'g') f.g = t.value; else if (k === 'n') f.n = readNum(t.value); else { f.touched.add(k); f.values[k] = t.value; }
    fixRefresh(k === 'n');
  }
  else if (t.id === 'e-qty') { if (changeQty(editing, editing.units, t.value || 0)) $('#e-n').innerHTML = editN(); }
  else if (t.id === 'hue') pickColor({ h: (Number(t.value) + HUE0) % 360, tone: appColor.now()?.tone || START.tone });
  else if (t.id === 'rate') {
    const p = db.profile || intro.p; p.rate = Number(t.value); if (db.profile) commit();
    $('#plan').innerHTML = planView(p); t.previousElementSibling.textContent = p.rate ? `${p.rate} กก./สัปดาห์` : 'ไม่ลด รักษาน้ำหนัก';
  } else if (!db.profile && ['born', 'height', 'weight', 'target'].includes(t.id)) intro.p[t.id] = t.id === 'born' ? t.value : t.value ? readNum(t.value) || t.value : '';
});

const pickFile = (t) => { const f = t.files?.[0]; t.value = ''; return f; };
document.addEventListener('change', async (ev) => {
  const t = ev.target, d = t.dataset;
  if (d.unit) { const x = item(d.unit); changeUnit(x, x.food.units, t.value); refreshDraft(); }
  else if (t.id === 'e-unit') { changeUnit(editing, editing.units, t.value); $('#e-qty').value = editing.qty; $('#e-n').innerHTML = editN(); }
  else if (t.id === 'fit-from' || t.id === 'fit-sodium') { if (t.id === 'fit-from') fit.from = t.value; else fit.sodium = t.checked; fit.n = 20; $('#fitlist').innerHTML = fitList(); }
  else if (t.id === 'photo') { const f = pickFile(t); if (!f) return; const mine = draft; try { const p = await shrink(f); Object.assign(mine, { photo: p, items: [], questions: [], scanned: false, error: '' }); } catch (e) { mine.error = e.message; } if (draft === mine) render(); }
  else if (t.id === 'health-shot') {
    const f = pickFile(t); if (!f) return; $('#health-busy').hidden = false; $('#sheet-error').hidden = true;
    try {
      const p = ai.provider, img = await shrink(f, 1600), v = readHealthAnswer(await askAI(p, { key: ai[p].key, model: ai[p].model || PROVIDERS[p].model, prompt: HEALTH_PROMPT, schema: HEALTH_SCHEMA, image: img.base64 }));
      if (!$('#h-active')) return;
      for (const k of ['active', 'steps', 'exercise', 'weight']) if (v[k]) $('#h-' + k).value = v[k];
      if (!v.active && !v.steps && !v.exercise && !v.weight) sheetError('ไม่พบตัวเลขในภาพนี้');
    } catch (e) { sheetError(e.message); }
    if ($('#health-busy')) $('#health-busy').hidden = true;
  } else if (t.id === 'restore') {
    const f = pickFile(t); if (!f) return;
    let next; try { next = clean(JSON.parse(await f.text())); } catch { next = null; }
    if (!next?.profile) return toast('ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอป หรือข้อมูลไม่ครบ');
    const use = () => { db = next; commit(); backedUp(); go('today'); toast('กู้คืนแล้ว'); };
    if (db.profile) ask('กู้คืนข้อมูล', `ไฟล์นี้มีบันทึก ${Object.keys(next.logs).length} วัน และจะแทนที่ข้อมูลในเครื่องทั้งหมด`, 'แทนที่ข้อมูล', use); else use();
  } else if (t.id === 'stats-ok') { backend.setConsent(t.checked); if (t.checked) sendStats(); toast(t.checked ? 'ขอบคุณที่ช่วยส่งสถิติ' : 'หยุดส่งสถิติแล้ว');
  } else if (t.id?.startsWith('s-')) {
    const p = db.profile, k = t.id.slice(2), lim = { target: [30, 300], height: [120, 230], water: [500, 6000] }[k];
    if (k === 'born') { // ไม่ดึงค่าเดิมกลับทันที เพราะวงล้อวันที่ของ iPhone ส่งค่าระหว่างที่ยังเลื่อนไม่เสร็จ
      const bad = !bornOk(t.value, dayKey()), e = $('#born-error');
      e.hidden = !bad; e.textContent = bad ? 'ยังไม่บันทึก ใส่วันเกิดที่อายุ 13 ปีขึ้นไป' : '';
      if (bad) return;
      p.born = t.value;
    } else if (k === 'addback') p.addBack = t.checked; else if (k === 'activity') p.activity = Number(t.value);
    else { const v = readNum(t.value); if (!(v >= lim[0] && v <= lim[1])) { t.value = p[k]; return toast(`ใส่ตัวเลข ${lim[0]}-${lim[1]}`); } p[k] = v; }
    commit(); $('#plan').innerHTML = planView(p);
  }
});
// เปิดค้างไว้ข้ามคืน: เลื่อนไปวันใหม่ให้เอง
document.addEventListener('visibilitychange', () => { const now = dayKey(); if (!document.hidden && now !== openedOn) { if (day === openedOn) day = now; openedOn = now; if (tab !== 'add' && !sheet.open) render(); }
  if (!document.hidden && tab === 'add' && !sheet.open && untouched(draft) && draft.meal !== mealNow()) { freshMeal(); if (mode === 'fav') render(); } });

render();
if (backend.on) { setTimeout(sendStats, 2500); document.addEventListener('visibilitychange', () => { if (!document.hidden) sendSoon(1500); }); }
