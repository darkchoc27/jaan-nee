// เก็บข้อมูลในเครื่องนี้เท่านั้น (localStorage)
import { NUTRIENTS } from './foods.js?v=15';

const KEY = 'jaan-nee.v1';
const AI_KEY = 'jaan-nee.ai'; // แยก API key ออกจากไดอารี่ เพื่อไม่ให้ติดไปกับไฟล์สำรอง
export const MEALS = ['เช้า', 'กลางวัน', 'เย็น', 'ของว่าง'];

const n = (v, max = 1e6) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.min(x, max) : 0; };
const s = (v, len = 80) => (typeof v === 'string' ? v.slice(0, len) : '');
const isDay = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k);
const nut = (o) => Object.fromEntries(NUTRIENTS.map((k) => [k, n(o?.[k])]));
const units = (u) => (Array.isArray(u) ? u : []).map((x) => ({ name: s(x?.name, 20), g: n(x?.g, 5000) })).filter((x) => x.name && x.g);
const days = (o, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => isDay(k)).map(([k, v]) => [k, f(v)]));

export function cleanEntry(e) {
  return {
    id: s(e?.id, 40) || newId(), meal: MEALS.includes(e?.meal) ? e.meal : 'ของว่าง',
    foodId: s(e?.foodId), name: s(e?.name) || 'ไม่มีชื่อ', qty: n(e?.qty, 1e5), unit: s(e?.unit, 20) || 'กรัม', grams: n(e?.grams, 1e5),
    per100: nut(e?.per100), units: units(e?.units), est: !!e?.est, ...(e?.fixed ? { fixed: true } : {}),
  };
}

// ตรวจทุกช่องก่อนใช้ เพราะไฟล์สำรองอาจถูกแก้หรือเสีย
export function clean(raw) {
  const p = raw?.profile;
  const okProfile = p && ['male', 'female'].includes(p.sex) && isDay(p.born) && n(p.height) >= 100 && n(p.weight) >= 25 && n(p.target) >= 25;
  return {
    v: 1,
    profile: okProfile ? {
      sex: p.sex, born: p.born, height: n(p.height, 250), weight: n(p.weight, 400), target: n(p.target, 400),
      activity: [1.2, 1.375, 1.55, 1.725].includes(p.activity) ? p.activity : 1.2, rate: Math.min(1, n(p.rate)), addBack: p.addBack !== false, water: n(p.water, 10000) || 2000,
    } : null,
    logs: days(raw?.logs, (v) => (Array.isArray(v) ? v.map(cleanEntry) : [])),
    water: days(raw?.water, (v) => n(v, 20000)),
    health: days(raw?.health, (v) => ({ steps: n(v?.steps, 2e5), active: n(v?.active, 1e4), exercise: n(v?.exercise, 1440) })),
    weights: days(raw?.weights, (v) => n(v, 400)),
    favs: (Array.isArray(raw?.favs) ? raw.favs : []).map((f) => ({ id: s(f?.id, 40) || newId(), name: s(f?.name) || 'เมนูโปรด', items: (Array.isArray(f?.items) ? f.items : []).map(cleanEntry) })).filter((f) => f.items.length),
    custom: (Array.isArray(raw?.custom) ? raw.custom : []).map((f) => ({ id: s(f?.id, 80) || 'my:' + newId(), th: s(f?.th), en: '', alias: [], group: 'ของฉัน', per100: nut(f?.per100), units: units(f?.units), missing: (Array.isArray(f?.missing) ? f.missing : []).filter((k) => NUTRIENTS.includes(k)), label: /^\d{4}-\d{2}$/.test(f?.label) ? f.label : '', pack: !!f?.pack })).filter((f) => f.th && f.units.length),
    // ตัวเลขที่ผู้ใช้แก้เอง { รหัสอาหาร: { name, per100, units, missing } }
    fixes: Object.fromEntries(Object.entries(raw?.fixes && typeof raw.fixes === 'object' ? raw.fixes : {}).filter(([k]) => k && k.length <= 80).map(([k, f]) => [k, { name: s(f?.name), per100: nut(f?.per100), units: units(f?.units), missing: (Array.isArray(f?.missing) ? f.missing : []).filter((x) => NUTRIENTS.includes(x)) }]).filter(([, f]) => f.units.length)),
  };
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* ยังไม่มีข้อมูลหรืออ่านไม่ได้ */ }
  return clean(raw);
}
export function save(db) {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { return false; }
}
export function loadAI() {
  let a = {};
  try { a = JSON.parse(localStorage.getItem(AI_KEY)) || {}; } catch { /* ใช้ค่าเริ่มต้น */ }
  return {
    provider: ['gemini', 'claude', 'paste'].includes(a.provider) ? a.provider : 'gemini',
    gemini: { key: s(a.gemini?.key, 300), model: s(a.gemini?.model) }, claude: { key: s(a.claude?.key, 300), model: s(a.claude?.model) },
  };
}
export function saveAI(a) { try { localStorage.setItem(AI_KEY, JSON.stringify(a)); return true; } catch { return false; } }
export function wipe() { for (const k of [KEY, AI_KEY, BACKUP_KEY]) localStorage.removeItem(k); }

/* ---------- เตือนให้สำรอง ---------- */
const BACKUP_KEY = 'jaan-nee.backup'; // { last: วันที่สำรองล่าสุด, later: วันที่กด "ไว้พรุ่งนี้" }
export const BACKUP_EVERY = 7;
export function loadBackup() {
  let b = {};
  try { b = JSON.parse(localStorage.getItem(BACKUP_KEY)) || {}; } catch { /* ยังไม่เคยสำรอง */ }
  return { last: isDay(b.last) ? b.last : '', later: isDay(b.later) ? b.later : '' };
}
export function saveBackup(b) { try { localStorage.setItem(BACKUP_KEY, JSON.stringify(b)); return true; } catch { return false; } }

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// คืนจำนวนวันที่ยังไม่ได้สำรองเมื่อถึงเวลาเตือน หรือ 0 ถ้ายังไม่ต้องเตือน
export function backupDue(db, b, today) {
  if (b.later === today) return 0;
  const first = [db.logs, db.weights].flatMap((o) => Object.keys(o)).sort()[0];
  const from = b.last || first;
  if (!from) return 0;
  const n = daysBetween(from, today);
  return n >= BACKUP_EVERY ? n : 0;
}
