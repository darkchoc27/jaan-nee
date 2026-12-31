// ส่วนคำนวณล้วน ๆ ไม่แตะหน้าจอ และไม่ใช้ AI
import { NUTRIENTS } from './foods.js?v=17';

export const LABEL = {
  kcal: 'แคลอรี่', protein: 'โปรตีน', carb: 'คาร์บ', fat: 'ไขมัน',
  sugar: 'น้ำตาล', sodium: 'โซเดียม', fiber: 'ไฟเบอร์', satfat: 'ไขมันอิ่มตัว',
};
export const UNIT = { kcal: 'kcal', protein: 'g', carb: 'g', fat: 'g', sugar: 'g', sodium: 'mg', fiber: 'g', satfat: 'g' };

/* ---------- สารอาหาร ---------- */
export const zero = () => Object.fromEntries(NUTRIENTS.map((k) => [k, 0]));

export function nutrientsFor(food, grams) {
  return Object.fromEntries(NUTRIENTS.map((k) => [k, (food.per100[k] || 0) * grams / 100]));
}

export function sum(list) {
  const t = zero();
  for (const n of list) for (const k of NUTRIENTS) t[k] += Number(n[k]) || 0;
  return t;
}

/* ---------- วันที่ (เวลาท้องถิ่น) ---------- */
export function dayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// อายุเต็มปี ณ วันที่กำหนด
export function ageOn(born, today) { const [y, m, d] = born.split('-').map(Number), [ty, tm, td] = today.split('-').map(Number); return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0); }
export const bornOk = (born, today) => /^\d{4}-\d{2}-\d{2}$/.test(born) && ageOn(born, today) >= 13 && ageOn(born, today) < 110;
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

/* ---------- เป้าหมาย ---------- */
export function bmrOf({ sex, age, height, weight }) {
  return 10 * weight + 6.25 * height - 5 * age + (sex === 'male' ? 5 : -161); // Mifflin-St Jeor
}

export function goalsFor(p) {
  const bmr = bmrOf(p);
  const tdee = bmr * p.activity;
  const minor = p.age < 18;
  const reached = p.weight <= p.target;
  const rate = minor || reached ? 0 : p.rate;
  const floor = p.sex === 'male' ? 1500 : 1200;
  const wanted = tdee - rate * 7700 / 7;
  // ถ้าใช้พลังงานน้อยกว่าเพดานต่ำสุดอยู่แล้ว ไม่ดันเป้าให้เกินพลังงานที่ใช้
  const kcal = Math.round(Math.max(wanted, Math.min(floor, tdee)) / 10) * 10;
  const actualRate = Math.max(0, (tdee - kcal) * 7 / 7700);
  const targetBmi = p.target / (p.height / 100) ** 2;

  const warnings = [];
  if (minor) warnings.push('อายุต่ำกว่า 18 ปี แอปจึงไม่ลดแคลให้ ควรปรึกษาแพทย์หรือนักโภชนาการก่อนลดน้ำหนัก');
  if (wanted < kcal - 10 && rate > 0) {
    warnings.push(`ความเร็วที่เลือกทำให้เป้าต่ำกว่า ${floor} kcal แอปจึงหยุดไว้ที่ ${kcal} kcal ซึ่งลดได้ประมาณ ${actualRate.toFixed(2)} กก./สัปดาห์`);
  }
  if (targetBmi < 18.5) warnings.push(`น้ำหนักเป้าหมายทำให้ BMI เหลือ ${targetBmi.toFixed(1)} ซึ่งต่ำกว่าเกณฑ์ปกติ (18.5)`);

  const protein = Math.round(Math.min(1.6 * Math.min(p.weight, 25 * (p.height / 100) ** 2), kcal * 0.35 / 4));
  const fat = Math.round(kcal * 0.28 / 9);
  const carb = Math.round((kcal - protein * 4 - fat * 9) / 4);
  return {
    bmr: Math.round(bmr), tdee: Math.round(tdee), actualRate, warnings,
    kcal, protein, carb, fat,
    sugar: Math.round(kcal * 0.10 / 4), sodium: 2000, fiber: 25, satfat: Math.round(kcal * 0.10 / 9),
  };
}

// บวกคืนครึ่งหนึ่งของพลังงานที่เคลื่อนไหว "เกิน" จากที่ระดับกิจกรรมคิดไว้แล้ว จึงไม่นับซ้ำ
export function activityBonus(profile, goals, activeKcal) {
  if (!profile.addBack || !activeKcal) return 0;
  const already = goals.bmr * (profile.activity - 1);
  return Math.round(Math.max(0, activeKcal - already) * 0.5);
}

/* ---------- ประเมินผลเทียบเป้า ---------- */
export const LIMITS = ['kcal', 'fat', 'sugar', 'sodium', 'satfat']; // ไม่ควรเกิน
export function assess(meal, before, goals) {
  const out = [];
  const after = sum([meal, before]);
  for (const k of ['kcal', 'sodium', 'satfat', 'sugar']) {
    const g = goals[k];
    if (after[k] > g * 1.001) {
      out.push({ level: 'over', key: k, text: `${LABEL[k]}รวมวันนี้เกินเป้า ${fmt(after[k] - g, k)} ${UNIT[k]}` });
    } else if (meal[k] > g * 0.5) {
      out.push({ level: 'warn', key: k, text: `มื้อนี้ใช้${LABEL[k]}ไป ${Math.round(meal[k] / g * 100)}% ของทั้งวัน` });
    }
  }
  if (meal.protein >= goals.protein * 0.25) out.push({ level: 'good', key: 'protein', text: `โปรตีนดี ได้ ${Math.round(meal.protein)} g จากมื้อนี้` });
  if (meal.fiber >= goals.fiber * 0.25) out.push({ level: 'good', key: 'fiber', text: `ไฟเบอร์ดี ได้ ${fmt(meal.fiber, 'fiber')} g จากมื้อนี้` });
  if (meal.kcal > 250 && meal.protein * 4 / meal.kcal < 0.1) out.push({ level: 'warn', key: 'protein', text: 'มื้อนี้โปรตีนน้อย ลองเพิ่มไข่ เต้าหู้ ปะนีร์ หรือดาล' });
  return out;
}

export function fmt(v, key) {
  if (key === 'kcal' || key === 'sodium') return Math.round(v).toLocaleString('en-US');
  return v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
}

/* ---------- streak ---------- */
export function streakOf(logs, today) {
  const has = (k) => (logs[k] || []).length > 0;
  let k = has(today) ? today : addDays(today, -1);
  let n = 0;
  while (has(k)) { n++; k = addDays(k, -1); }
  return n;
}

/* ---------- สรุป 7 วัน ---------- */
// 7 วันก่อนวันนี้ เพราะวันนี้ยังกินไม่ครบ และเฉลี่ยเฉพาะวันที่มีการจด
export const SHORT = 0.9; // ได้ไม่ถึง 90% ของเป้าจึงนับว่าขาด
const NO_OVER = ['protein', 'fiber'], NO_SHORT = ['sugar', 'sodium', 'satfat']; // ได้มากไม่เป็นไร / ได้น้อยไม่เป็นไร
export const verdict = (k, v, goal) => (v > goal && !NO_OVER.includes(k) ? 'over' : v < goal * SHORT && !NO_SHORT.includes(k) ? 'short' : 'ok');
export function weekReport(logs, goals, today, bonus = () => 0) {
  const span = (from) => Array.from({ length: 7 }, (_, i) => {
    const k = addDays(today, from + i), list = logs[k] || [];
    return { k, list, logged: list.length > 0, n: sum(list.map((e) => nutrientsFor(e, e.grams))), kcalGoal: goals.kcal + bonus(k) };
  });
  const mean = (days) => { const t = sum(days.map((d) => d.n)); return Object.fromEntries(NUTRIENTS.map((k) => [k, days.length ? t[k] / days.length : 0])); };
  const days = span(-7), done = days.filter((d) => d.logged), before = span(-14).filter((d) => d.logged);
  const avg = mean(done), old = mean(before), fair = done.length >= 3 && before.length >= 3;
  const count = (what) => Object.fromEntries(NUTRIENTS.map((k) => [k, done.filter((d) => verdict(k, d.n[k], k === 'kcal' ? d.kcalGoal : goals[k]) === what).length]));
  return {
    days, logged: done.length, avg, entries: days.flatMap((d) => d.list),
    goal: { ...goals, kcal: done.length ? done.reduce((a, d) => a + d.kcalGoal, 0) / done.length : goals.kcal },
    over: count('over'), short: count('short'), // จำนวนวันที่เกินและขาดของแต่ละตัว
    change: Object.fromEntries(NUTRIENTS.map((k) => [k, fair && old[k] > 0 ? Math.round((avg[k] / old[k] - 1) * 100) : null])),
  };
}
// เมนูที่ให้สารอาหารตัวนี้มากที่สุด รวมเมนูเดิมที่กินหลายครั้ง
export function topSources(entries, key, max = 5) {
  const by = new Map(); let total = 0;
  for (const e of entries) {
    const v = nutrientsFor(e, e.grams)[key]; if (!(v > 0)) continue;
    const x = by.get(e.name) || { name: e.name, n: 0, v: 0 }; x.n++; x.v += v; total += v; by.set(e.name, x);
  }
  return [...by.values()].sort((a, b) => b.v - a.v).slice(0, max).map((x) => ({ ...x, share: x.v / total }));
}

/* ---------- อ่านข้อความที่พิมพ์ ---------- */
export function normalize(s) {
  return s.normalize('NFC').toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, '').replace(/[’‘]/g, "'")
    .replace(/[๐-๙]/g, (d) => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)))
    .replace(/เเ/g, 'แ').replace(/ํา/g, 'ำ')
    .replace(/กระเพรา|คะเพรา|กะเพราะ/g, 'กะเพรา').replace(/แซนด?์?วิ[ชส]/g, 'แซนวิช') // คำที่สะกดกันหลายแบบ
    .replace(/½/g, '1/2').replace(/¼/g, '1/4').replace(/¾/g, '3/4')
    .replace(/[ \t\u00a0]+/g, ' ');
}

const WORDNUM = { หนึ่ง: 1, สอง: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9, สิบ: 10 };
const GRAM = { กิโลกรัม: 1000, กรัม: 1, กก: 1000, ขีด: 100, มิลลิลิตร: 1, มล: 1, kg: 1000, ml: 1, g: 1, ก: 1 };
const GENERIC = { ช้อนโต๊ะ: 15, ช้อนชา: 5, ช้อน: 15, ทัพพี: 60, ถ้วย: 200, ชาม: 400, จาน: 300, แก้ว: 250 };
const PIECE = ['ชิ้น', 'แผ่น', 'ลูก', 'ฟอง', 'ใบ', 'อัน', 'ตัว', 'ไม้', 'เม็ด', 'ก้อน', 'ม้วน', 'หัว', 'ฝัก'];
const CONTAINER = ['ซอง', 'ห่อ', 'ถุง', 'กล่อง', 'กระป๋อง', 'ขวด', 'กำมือ', 'สกู๊ป', 'หลอด', 'คู่', 'จับ', 'ชามเล็ก', 'แพ็ก', 'แพ็ค', 'ถาด', 'กระทง', 'มัด', 'กระบอก', 'โคน', 'แท่ง'];
const ALL_UNITS = [...new Set([...Object.keys(GENERIC), ...PIECE, ...CONTAINER])].sort((a, b) => b.length - a.length);
const GRAM_KEYS = Object.keys(GRAM).sort((a, b) => b.length - a.length);
const SIZES = { พิเศษ: 1.3, ใหญ่: 1.3, เล็ก: 0.7 };
const PLATES = ['จาน', 'ชาม', 'กล่อง'];
const CONNECT = /^(?:[\s,;+\n&/]+|และ|กับ|พร้อม|ราด)/;
const isLetter = (c) => !!c && /[\u0e01-\u0e4ea-z]/.test(c);

function readNumber(s) {
  let m = s.match(/^(\d+)\s*\/\s*(\d+)/);
  if (m && Number(m[2])) return [Number(m[1]) / Number(m[2]), m[0].length];
  m = s.match(/^(\d+)\s+(\d)\/(\d)/);
  if (m && Number(m[3])) return [Number(m[1]) + Number(m[2]) / Number(m[3]), m[0].length];
  m = s.match(/^\d+(?:\.\d+)?/);
  if (m) return [Number(m[0]), m[0].length];
  if (s.startsWith('ครึ่ง')) return [0.5, 5];
  for (const w in WORDNUM) if (s.startsWith(w)) return [WORDNUM[w], w.length];
  return null;
}

function readUnit(s) {
  for (const g of GRAM_KEYS) {
    if (s.startsWith(g) && !isLetter(s[g.length])) return { gram: GRAM[g], name: 'กรัม', len: g.length + (s[g.length] === '.' ? 1 : 0) };
  }
  for (const u of ALL_UNITS) if (s.startsWith(u)) return { name: u, len: u.length };
  return null;
}

// จำนวน + หน่วย เช่น "2 แผ่น" "150 กรัม" "ครึ่งจาน" "1 จานครึ่ง" "จานใหญ่"
function readAmount(str, needNumber = false) {
  let i = 0, qty = null, unit = null, size = 1;
  const skip = () => { while (str[i] === ' ') i++; };
  skip();
  const n = readNumber(str.slice(i));
  if (n) { qty = n[0]; i += n[1]; skip(); } else if (needNumber) return null;
  const u = readUnit(str.slice(i));
  if (u) {
    unit = u; i += u.len;
    if (str.slice(i).startsWith('ครึ่ง')) { qty = (qty ?? 1) + 0.5; i += 5; }
  }
  for (const z in SIZES) {
    const at = str[i] === ' ' ? i + 1 : i;
    if (str.slice(at).startsWith(z)) { size = SIZES[z]; i = at + z.length; break; }
  }
  if (qty === null && !unit && size === 1) return null;
  return { qty: qty ?? 1, unit, size, len: i };
}

export function toGrams(food, amount) {
  const first = food.units[0];
  if (!amount) return { qty: 1, unit: first.name, grams: first.g };
  const { qty, unit, size = 1 } = amount;
  if (!unit) return { qty: qty * size, unit: first.name, grams: qty * size * first.g };
  if (unit.gram) return { qty: qty * unit.gram, unit: 'กรัม', grams: qty * unit.gram };
  const done = (name, g, guessed) => ({ qty: qty * size, unit: name, grams: qty * size * g, guessed });
  const own = food.units.find((u) => u.name === unit.name) || (unit.name === 'ช้อน' && food.units.find((u) => u.name === 'ช้อนโต๊ะ'));
  if (own) return done(own.name, own.g);
  // "1 จาน" ของเมนูที่ขายเป็นจานเล็ก หมายถึง 1 ที่ และ "จานเล็ก" ไม่ต้องลดซ้ำ
  const mini = food.units.find((u) => u.name === unit.name + 'เล็ก'), full = size < 1 ? 1 : size;
  if (mini) return { qty: qty * full, unit: mini.name, grams: qty * full * mini.g };
  // สินค้าสำเร็จรูป: 1 กล่อง/ขวด/ห่อ หมายถึงทั้งแพ็ก
  if (food.pack && (CONTAINER.includes(unit.name) || ['จาน', 'ชาม', 'ถ้วย', 'แก้ว'].includes(unit.name))) {
    const whole = food.units.find((u) => u.name === 'แพ็ก' || u.name === 'ขวด') || first;
    return done(whole.name, whole.g);
  }
  if (PIECE.includes(unit.name)) {
    const p = food.units.find((u) => PIECE.includes(u.name));
    if (p) return done(p.name, p.g);
  }
  // เมนูร้าน: 1 จาน/แก้ว/กล่อง หมายถึง 1 ที่ตามที่ร้านขาย
  if (food.shop) return done(first.name, first.g, PIECE.includes(unit.name) || unit.name.startsWith('ช้อน'));
  if (GENERIC[unit.name]) return { qty: qty * size * GENERIC[unit.name], unit: 'กรัม', grams: qty * size * GENERIC[unit.name], guessed: true };
  return done(first.name, first.g, true);
}

const indexCache = new WeakMap();
function indexOf(foods) {
  let ix = indexCache.get(foods);
  if (!ix) {
    ix = [];
    for (const f of foods) {
      const own = [f.th, ...(f.alias || [])], names = [...own, ...(f.en ? f.en.split('/') : [])];
      // ชื่ออังกฤษของสินค้ามักเป็นคำกว้าง ๆ เช่น Peanuts จึงใช้ค้นหาได้ แต่ไม่ใช้จับคู่อัตโนมัติ
      names.forEach((n, i) => { const k = normalize(n).trim(); if (k) ix.push([k, f, null, !((f.pack || f.shop) && i >= own.length)]); });
    }
    ix.sort((a, b) => b[0].length - a[0].length); // ชื่อยาวก่อน
    indexCache.set(foods, ix);
  }
  return ix;
}

function matchFood(s, foods) {
  for (const [k, f, , exact] of indexOf(foods)) if (exact && s.startsWith(k)) return { food: f, len: k.length };
  return null;
}

// ชื่อที่ตรงต้องจบพอดี ไม่ใช่แค่ขึ้นต้นเหมือน เช่น "ชาเย็นไม่หวาน" ต้องไม่ถูกนับเป็น "ชาเย็น"
function endsClean(rest, foods) {
  if (!isLetter(rest[0])) return true;
  if (CONNECT.test(rest) || readAmount(rest) || rest.startsWith('ใส่')) return true;
  return !!matchFood(rest, foods);
}

const SHOP = /^([^\s,;+\n\d(]{2,})\s*(?:เซเว่นอีเลฟเว่น|เซเว่น|เซเวน|7-eleven|7-?11)/;
const shopCache = new WeakMap();
function shopFoods(foods, shop = '7') {
  if (!shopCache.has(foods)) shopCache.set(foods, {});
  return shopCache.get(foods)[shop] ??= foods.filter((f) => (shop === '7' ? f.seven : f.shop === shop));
}

/* ---------- เมนูร้านอาหาร ---------- */
// [ชื่อในแอป, คำที่คนพิมพ์ (ยาวก่อน), คำสั้นที่ต้องอยู่เดี่ยว ๆ]
const BRANDS = [
  ['KFC', 'kfc|เคเอฟซี'], ["McDonald's", "mcdonald's|mcdonalds|mcdonald|แมคโดนัลด์|แม็คโดนัลด์|แมคโดนัล|แม็คโดนัล", 'mcd|แมค|แม็ค'],
  ["Swensen's", "swensen's|swensens|swensen|สเวนเซ่นส์|สเวนเซนส์|สเวนเซ่น|สเวนเซน"], ['Dairy Queen', 'dairy queen|dairyqueen|แดรี่ควีน|แดรี่ ควีน|เดรี่ควีน|เดลี่ควีน', 'dq|ดีคิว'],
  ['ฮาจิบังราเมน', 'ฮาจิบังราเม็น|ฮาจิบังราเมน|ฮาจิบัง ราเมน|ฮาจิบัง ราเม็น|ฮาจิบัง|hachiban ramen|hachiban'], ['Famtime', 'famtime|แฟมไทม์|แฟมไทม'],
  ['Sushiro', 'sushiro|ซูชิโร่|ซูชิโร'], ['Katsu Midori', 'katsu midori|katsumidori|คัตสึมิโดริ|คัทสึมิโดริ|คัตสึ มิโดริ'],
  ['พาสต้าอาม่า', 'พาสต้าอาม่า|พาสต้า อาม่า|pasta ama'], ['บอนชอน', 'บอนชอน|bonchon'],
  ['กูกูชิกเก้น', 'กูกูชิกเก้น|กูกู ชิกเก้น|กูกูชิคเก้น|gugu chicken|กูกู|gugu'], ['ไก่ย่างห้าดาว', 'ไก่ย่างห้าดาว|ไก่ย่าง ห้าดาว|ไก่ย่าง5ดาว|ไก่ย่าง 5 ดาว|ห้าดาว|5 ดาว|5ดาว|five star'],
  ['Starbucks', 'starbucks|starbuck|สตาร์บัคส์|สตาร์บัค|สตาร์บัก|สตาบัค'], ['Café Amazon', 'café amazon|cafe amazon|คาเฟ่ อเมซอน|คาเฟ่อเมซอน|คาเฟ่อเมซ่อน|อเมซอน|อเมซ่อน|amazon'],
  ['ชาพะยอม', 'ชาพะยอม|ชา พะยอม|ชาพยอม|chapayom|cha payom'], ['One To Two Coffee', 'one to two coffee|one to two|onetotwo|one2two|1:2 coffee|1:2|วันทูทู คอฟฟี่|วันทูทูคอฟฟี่|วันทูทู'],
  ['All Café', 'all café|all cafe|allcafé|allcafe|ออลล์ คาเฟ่|ออลล์คาเฟ่|ออล คาเฟ่|ออลคาเฟ่'], ['KOI Thé', 'koi thé|koi the|โคอิ เตะ|โคอิเตะ|โคอิ|koi'], ['Kamu', 'kamu tea|kamutea|kamu|คามุ'],
].map(([shop, long, short]) => ({ shop, key: normalize(shop), long, short }));
const AFTER = '(?![\u0e01-\u0e4ea-z])';
for (const b of BRANDS) {
  const any = short(b); b.any = new RegExp(b.long); b.at = new RegExp('^(?:' + any + ')'); b.end = new RegExp('^([^\\s,;+\\n\\d(]{2,}?)\\s*(?:' + b.long + (b.short ? '|' + b.short : '') + ')' + AFTER); b.word = new RegExp('(^|\\s)(?:' + any + ')', 'g');
}
function short(b) { return b.long + (b.short ? '|(?:' + b.short + ')' + AFTER : ''); }
function brandAt(s) {
  for (const b of BRANDS) { const m = s.match(b.at); if (m) return { shop: b.shop, key: b.key, len: m[0].length }; }
  return null;
}
// ชื่อเมนูร้านที่พิมพ์โดยไม่บอกร้าน ใช้ถามกลับ ไม่ใช้เดา
const bareCache = new WeakMap();
function bareAt(s, foods) {
  let ix = bareCache.get(foods);
  if (!ix) {
    const m = new Map();
    for (const f of foods) if (f.shop) for (const n of [f.bare, ...f.alias.map((a) => a.slice(f.shop.length + 1)), f.en]) { const k = normalize(n).trim(); if (k.length > 2) m.set(k, [...(m.get(k) || []), f]); }
    ix = [...m].sort((a, b) => b[0].length - a[0].length); bareCache.set(foods, ix);
  }
  for (const [k, list] of ix) if (s.startsWith(k)) { const rest = s.slice(k.length); if (!isLetter(rest[0]) || CONNECT.test(rest) || readAmount(rest)) return { len: k.length, foods: list }; }
  return null;
}
const known1 = (w, foods) => { const m = matchFood(w, foods); return !!m && endsClean(w.slice(m.len), foods); };
// คำนี้อยู่ในชื่อเมนูจริงไหม (ยอมให้สะกดเพี้ยนเล็กน้อย)
function covers(food, word) {
  const w = bigrams(loose(word)), n = bigrams(loose(food.th + (food.en || ''))); let hit = 0;
  for (const b of w) if (n.has(b)) hit++;
  return w.size > 1 && hit / w.size >= 0.6;
}
const uniq = (list, n) => [...new Set(list)].slice(0, n);
// พิมพ์จำนวนมาด้วยแล้ว ไม่เสนอเมนูที่มีจำนวนชิ้นในชื่อ จะได้ไม่คูณซ้ำ
const forAmount = (list, amount) => { const ok = amount ? list.filter((f) => !/ (?:[2-9]|\d\d+) (?:ชิ้น|ไม้|ตัว|สกู๊ป)$/.test(f.th)) : list; return ok.length ? ok : list; };

export function parseText(text, foods) {
  const s = normalize(text);
  const items = [], unknown = [];
  let i = 0, pending = null, dish = null; // dish: จานหลักที่เพิ่งอ่านและยังไม่บอกจำนวน
  while (i < s.length) {
    const rest = s.slice(i);
    const hit = matchFood(rest, foods); // before connectors, or the noodle dish starting with one is lost
    // "ข้าวผัดหมู เซเว่น" มีหลายสูตรหลายขนาด จึงให้เลือกจากรายการแทนการเดา
    const known = hit?.len || 0;
    const askShop = (len, list, brand) => {
      const text = rest.slice(0, len).trimEnd(); i += len;
      const amount = readAmount(s.slice(i)); if (amount) i += amount.len;
      unknown.push({ text, shop: true, ...(brand && { brand, count: list.length }), amount: amount || pending, suggestions: forAmount(list, amount || pending).slice(0, 6) });
      pending = null;
    };
    const brand = brandAt(rest);
    if (brand && (brand.len >= known || (hit.food.shop === brand.shop && !endsClean(rest.slice(known), foods)))) {
      // "เคเอฟซี วิงซ์แซ่บ" = "KFC วิงซ์แซ่บ"
      const after = rest.slice(brand.len).replace(/^ +/, ''), used = rest.length - after.length, line = brand.key + ' ' + after;
      const own = matchFood(line, foods);
      if (own?.food.shop === brand.shop && endsClean(line.slice(own.len), foods)) {
        i += used + own.len - brand.key.length - 1;
        const amount = readAmount(s.slice(i)); if (amount) i += amount.len;
        items.push({ food: own.food, ...toGrams(own.food, amount || pending) }); pending = null;
        continue;
      }
      const list = shopFoods(foods, brand.shop);
      if (list.length) {
        let len = 0;
        for (let m; (m = after.slice(len).match(/^ ?[^\s,;+\n\d]+/)) && !(len && (matchFood(m[0].trim(), foods) || brandAt(m[0].trim())));) len += m[0].length;
        const q = after.slice(0, len);
        askShop(len ? used + len : brand.len, q ? search(q, list, 12) : list, q ? '' : brand.shop);
        continue;
      }
    }
    if (!hit?.food.shop) {
      // "ไก่ทอด KFC 2 ชิ้น" ชื่อร้านอยู่ท้าย ให้เลือกจากเมนูของร้านนั้น
      let tail = null;
      for (const b of BRANDS) { const m = rest.match(b.end); if (m && m[0].length > known && (!tail || m[0].length > tail.m[0].length)) tail = { b, m }; }
      const after = tail && rest.slice(tail.m[0].length).trimStart();
      if (tail && (!after || /^[\d,;+&/]/.test(after) || CONNECT.test(after) || readAmount(after))) {
        const list = shopFoods(foods, tail.b.shop), found = uniq([...search(tail.m[0], list, 12), ...search(tail.m[1], list, 12)], 12);
        if (found.length) { askShop(tail.m[0].length, found); continue; }
      }
      const bare = bareAt(rest, foods);
      if (bare && bare.len > known) { askShop(bare.len, uniq(bare.foods, 12)); continue; }
    }
    const shop = rest.match(SHOP);
    if (shop && shop[0].length > known) {
      i += shop[0].length;
      const amount = readAmount(s.slice(i));
      if (amount) i += amount.len;
      unknown.push({ text: shop[0], shop: true,amount: amount || pending, suggestions: search(shop[1], shopFoods(foods), 6) });
      pending = null;
      continue;
    }
    const c = !hit && rest.match(CONNECT);
    if (c) { i += c[0].length; continue; }

    if (hit && endsClean(rest.slice(hit.len), foods)) {
      const main = dish && !s.slice(dish.end, i).trim() && !s.slice(dish.end, i).includes('\n') ? dish.item : null;
      i += hit.len;
      let amount = readAmount(s.slice(i));
      if (amount) i += amount.len;
      // "ข้าวกะเพราไก่ไข่ดาว 1 จาน" จำนวนเป็นของจานข้าว ไม่ใช่ไข่ดาวทั้งจาน
      const plate = (f) => f.units.find((u) => PLATES.includes(u.name));
      if (main && amount && !plate(hit.food) && (amount.unit ? PLATES.includes(amount.unit.name) : amount.size !== 1)) {
        Object.assign(main, toGrams(main.food, amount.unit ? amount : { ...amount, unit: { name: plate(main.food).name } }));
        amount = { qty: amount.qty };
      }
      const item = { food: hit.food, ...toGrams(hit.food, amount || pending) };
      items.push(item);
      dish = !amount && !pending && plate(hit.food) ? { item, end: i } : main && !amount ? { item: main, end: i } : null;
      pending = null;
      continue;
    }
    if (!hit) {
      const pre = readAmount(rest, true);
      if (pre) { pending = pre; i += pre.len; continue; }
    }
    // อ่านไม่ออก: กินไปจนถึงช่องว่างหรือตัวเลข แล้วบอกผู้ใช้
    const m = rest.match(/^[^\s,;+\n\d]+/);
    let word = m ? m[0] : rest[0];
    // ชื่อหลายคำที่สะกดไม่ตรง เช่น "แมคเฟอรี่ โอริโอ้" ให้ถามครั้งเดียว
    for (let more, line = word; m && (more = rest.slice(line.length).match(/^ [^\s,;+\n\d]+/)) && !CONNECT.test(more[0].trim()) && !known1(more[0].trim(), foods) && !brandAt(more[0].trim());) {
      line += more[0];
      const [top, score] = rank(line, foods, 1)[0] || [];
      if (score >= 0.7 && covers(top, more[0])) word = line; else break;
    }
    i += word.length;
    if (/[\u0e01-\u0e2ea-z]/.test(word)) {
      const amount = readAmount(s.slice(i), true);
      if (amount) i += amount.len;
      const guess = forAmount(search(word, foods, 8), amount || pending).slice(0, 4);
      unknown.push({ text: word, shop: guess.some((f) => f.shop), amount: amount || pending, suggestions: guess });
      pending = null;
    }
  }
  return { items, unknown };
}

/* ---------- ค้นหา ---------- */
function bigrams(s) {
  const t = s.replace(/\s/g, ''), r = new Set();
  for (let i = 0; i < t.length - 1; i++) r.add(t.slice(i, i + 2));
  return r;
}
// รูปเสียงคร่าว ๆ ใช้เทียบคำที่สะกดต่างกัน เช่น บิ๊กแมค/บิกแมค ราเม็น/ราเมน บลิซาร์ด/บลิซซาร์ด
const SOUND = { '\u0e35': '\u0e34', '\u0e39': '\u0e38', '\u0e37': '\u0e36', 'ใ': 'ไ', 'ภ': 'พ', 'ผ': 'พ', 'ธ': 'ท', 'ถ': 'ท', 'ฐ': 'ท', 'ฑ': 'ท', 'ฒ': 'ท', 'ศ': 'ส', 'ษ': 'ส', 'ซ': 'ส', 'ญ': 'ย', 'ณ': 'น', 'ฎ': 'ด', 'ฏ': 'ต', 'ฆ': 'ค', 'ข': 'ค', 'ฬ': 'ล' };
export function loose(s) {
  return normalize(s).replace(/ไอติม|ไอศครีม|ไอสครีม|ไอศครีม/g, 'ไอศกรีม').replace(/ทงคตสึ|ทงคตซึ|ทงโคตสึ|ทงโคทสึ/g, 'ทงโคะสึ')
    .replace(/[ก-ฮ][ิุ]?์/g, '').replace(/[็่้๊๋]/g, '').replace(/[^\u0e01-\u0e4ea-z0-9]/g, '')
    .replace(/[ีูืใภผธถฐฑฒศษซญณฎฏฆขฬ]/g, (c) => SOUND[c]).replace(/([ก-ฮa-z])\1+/g, '$1');
}
export const search = (q, foods, limit = 20) => rank(q, foods, limit).map(([f]) => f);
function rank(q, foods, limit) {
  const main = rankOne(q, foods), k = normalize(q).trim(), alts = [];
  // ชื่อร้านติดกับชื่อเมนู เช่น "ไอติมสเวนเซ่น" และคำว่า "ชุด" ที่ร้านไม่ได้ใช้ในชื่อ
  for (const b of BRANDS) { const m = k.match(b.any); if (m && m.index && k[m.index - 1] !== ' ') alts.push([b.key + ' ' + k.replace(m[0], ' '), 0]); }
  if (/^(?:ชุด|เซ็ต|เซต|เมนู)[^ ]{3}/.test(k)) alts.push([k.replace(/^(?:ชุด|เซ็ต|เซต|เมนู)/, ''), 0.5]);
  for (const [a, less] of alts) for (const [f, s] of rankOne(a, foods)) if (s - less > Math.max(0.4, main.get(f) || 0)) main.set(f, s - less);
  const sorted = [...main].sort((a, b) => b[1] - a[1]), brand = brandAt(k);
  // พิมพ์แค่ชื่อร้าน: เรียงตามเมนูของร้าน และให้ครบทุกเมนู
  if (brand && brand.len === k.length) { const own = shopFoods(foods, brand.shop); return [...own.map((f) => [f, 3]), ...sorted.filter(([f]) => f.shop !== brand.shop)].slice(0, limit); }
  return sorted.slice(0, limit);
}
function rankOne(q, foods) {
  let k = normalize(q).trim();
  if (!k) return new Map();
  for (const b of BRANDS) k = k.replace(b.word, (_, sp) => `${sp}${b.key} `);
  k = k.replace(/ +/g, ' ').trim();
  const words = k.split(' ');
  const code = k.replace(/[\s-]/g, '');
  if (/^\d{8,14}$/.test(code)) return new Map(foods.filter((f) => f.id === 'off:' + code).map((f) => [f, 3]));
  const qb = bigrams(k), best = new Map();
  const lk = loose(k), lw = words.map(loose).filter(Boolean), lb = bigrams(lk), useLoose = lk.length > 2, named = words.length > 1 || BRANDS.some((b) => k.startsWith(b.key));
  for (const row of indexOf(foods)) {
    const [name, f] = row;
    let score;
    if (name === k) score = 3;
    else if (name.startsWith(k)) score = 2 + k.length / name.length / 2;
    else if (name.includes(k)) score = 1.5 + k.length / name.length / 2;
    else if (words.length > 1 && words.every((w) => name.includes(w))) score = 1.2 + k.length / name.length / 5;
    else {
      const nb = row[2] ||= bigrams(name); let hit = 0;
      for (const b of qb) if (nb.has(b)) hit++;
      score = qb.size + nb.size ? 2 * hit / (qb.size + nb.size) : 0;
      if (useLoose) {
        const ln = row[4] ??= loose(name), size = lk.length / (ln.length || 1);
        if (ln === lk) score = 1.19;
        else if (ln.includes(lk)) score = 1.05 + size / 10;
        else if (lw.length > 1 && lw.every((w) => ln.includes(w))) score = 0.95 + size / 20;
        else if (lb.size > 3) {
          const lnb = row[5] ||= bigrams(ln); let same = 0;
          for (const b of lb) if (lnb.has(b)) same++;
          const cover = same / lb.size;
          if (cover >= 0.7) score = Math.max(score, 0.3 + cover * 0.5 + size / 20);
        }
      }
    }
    // "ราเมน" ต้องได้เมนูราเมนก่อนเกี๊ยวซ่าของร้านที่ชื่อมีคำว่าราเมน
    if (score > 0.8 && f.shop && useLoose && !named && !loose(f.bare + (f.en || '')).includes(lk)) score -= 0.3;
    if (score > 0.4 && score > (best.get(f) || 0)) best.set(f, score);
  }
  return best;
}

/* ---------- ชุดของร้านที่ปรับจำนวนได้ ---------- */
// คืนอาหารชุดใหม่ตามจำนวนที่กินจริง หรือ null ถ้าไม่เหลืออะไรในชุด
export function setFood(food, qtys, byId) {
  if (food.parts.every((p, i) => p.qty === qtys[i])) return food;
  const t = zero(); let g = 0, lo = 0, hi = 0;
  food.parts.forEach((p, i) => {
    const f = p.food || byId.get(p.id), w = f.units[0].g * qtys[i], n = nutrientsFor(f, w);
    for (const k of NUTRIENTS) t[k] += n[k];
    g += w; lo += f.lo * qtys[i]; hi += f.hi * qtys[i];
  });
  if (!(g > 0)) return null;
  return { ...food, th: `${food.th} (ปรับแล้ว)`, per100: Object.fromEntries(NUTRIENTS.map((k) => [k, t[k] / g * 100])), units: [{ name: food.units[0].name, g }], lo, hi };
}

/* ---------- เครื่องดื่มที่เลือกขนาด ความหวาน และท็อปปิ้งได้ ---------- */
export const SWEET = [0, 25, 50, 100];
// ตัวเลขของ 1 แก้ว: size = ลำดับขนาด, sweet = % ของน้ำตาลที่เติม (น้ำตาลจากนมและผงสำเร็จยังอยู่), tops = ท็อปปิ้งที่เลือก
function pour(cup, size, sweet, tops) {
  const s = cup.sizes[size], n = s.z ? s.n.map((v, i) => s.z[i] + (v - s.z[i]) * sweet / 100) : [...s.n], k = s.n[0] > 0 ? n[0] / s.n[0] : 1;
  let g = s.g, lo = s.lo * k, hi = s.hi * k;
  for (const t of tops) { t.n.forEach((v, i) => { n[i] += v; }); g += t.g; lo += t.n[0] * 0.85; hi += t.n[0] * 1.15; }
  return { per100: Object.fromEntries(NUTRIENTS.map((key, i) => [key, n[i] / g * 100])), units: [{ name: 'แก้ว', g }], lo: Math.min(lo, n[0]), hi: Math.max(hi, n[0]) };
}
export const cupBase = (food) => ({ ...food, ...pour(food.cup, food.cup.def, food.cup.normal, []) });
export function cupFood(food, { size, sweet, tops = [] } = {}) {
  const c = food.cup, at = size ?? c.def, pct = sweet ?? c.normal, s = c.sizes[at], picked = c.tops.filter((t) => tops.includes(t.id));
  const how = [at !== c.def && s.name, s.z && pct !== c.normal && (pct ? `หวาน ${pct}%` : 'ไม่หวาน')].filter(Boolean), named = (list) => `${food.th} (${list.join(', ')})`;
  let said = [...how, ...picked.map((t) => t.th)];
  if (picked.length && named(said).length > 80) said = [...how, `ท็อปปิ้ง ${picked.length}`]; // บันทึกเก็บชื่อได้ 80 ตัวอักษร
  if (!said.length) return food;
  let th = named(said);
  if (th.length > 80) { const end = `… (${said.join(', ')})`; th = food.th.slice(0, 81 - end.length).replace(/ [^ ]*$/, '') + end; }
  return { ...food, th, ...pour(c, at, pct, picked) };
}

/* ---------- ตัวเลขที่ผู้ใช้แก้เองตามฉลาก ---------- */
export function applyFix(food, fix) {
  return fix ? { ...food, per100: fix.per100, units: fix.units, missing: fix.missing || [], parts: null, cup: null, estimated: false, fixed: true } : food;
}
// ค่าบนฉลาก -> ค่าที่แอปเก็บ  basis: whole = ทั้งแพ็ก, serving = ต่อหน่วยบริโภค (แพ็กละ n หน่วย), 100 = ต่อ 100 กรัม
export function readLabel({ units, unit, g, basis, n = 1, values }) {
  if (!(g > 0 && g <= 5000)) return { error: 'ใส่น้ำหนักเป็นกรัม มากกว่า 0 และไม่เกิน 5,000' };
  if (basis === 'serving' && !(n > 0 && n <= 100)) return { error: 'ใส่จำนวนหน่วยบริโภคให้ถูกต้อง' };
  const per = basis === '100' ? 100 : basis === 'serving' ? g / n : g, per100 = zero(), missing = [];
  for (const k of NUTRIENTS) {
    const v = values[k];
    if (v === null) { if (k === 'kcal') return { error: 'ใส่แคลอรี่ก่อน' }; missing.push(k); continue; }
    if (!(v >= 0)) return { error: `ช่อง${LABEL[k]}ต้องเป็นตัวเลข` };
    per100[k] = v / per * 100;
  }
  if (per100.kcal > 900.5) return { error: 'แคลอรี่สูงเกินไปเมื่อเทียบกับน้ำหนัก ตรวจว่าเลือก “ฉลากบอกค่าต่อ” ถูกไหม' };
  if (per100.protein + per100.carb + per100.fat > 105) return { error: 'โปรตีน คาร์บ และไขมันรวมกันหนักกว่าอาหาร ตรวจตัวเลขหรือน้ำหนักอีกครั้ง' };
  const has = (...ks) => ks.every((k) => !missing.includes(k)), at = (k) => per100[k] * g / 100, warnings = [];
  const energy = 4 * at('protein') + 4 * at('carb') + 9 * at('fat');
  if (has('protein', 'carb', 'fat') && Math.abs(energy - at('kcal')) > Math.max(30, at('kcal') * 0.2)) warnings.push(`โปรตีน คาร์บ และไขมันรวมกันได้ราว ${fmt(energy, 'kcal')} kcal ไม่ใกล้กับ ${fmt(at('kcal'), 'kcal')} ถ้าตรงตามฉลากแล้วก็บันทึกได้เลย`);
  if (has('sugar', 'carb') && at('sugar') > at('carb') + 1) warnings.push('น้ำตาลมากกว่าคาร์บ ปกติน้ำตาลนับรวมอยู่ในคาร์บ');
  if (has('satfat', 'fat') && at('satfat') > at('fat') + 0.5) warnings.push('ไขมันอิ่มตัวมากกว่าไขมันทั้งหมด');
  return { fix: { per100, missing, units: units.map((u) => (u.name === unit ? { ...u, g } : basis === 'serving' && u.name === 'หน่วยบริโภค' ? { ...u, g: g / n } : { ...u })) }, warnings };
}
// ใช้ตัวเลขใหม่กับรายการที่เคยบันทึก โดยกินเท่าเดิม
export function refit(entry, fix) {
  const u = fix.units.find((x) => x.name === entry.unit);
  return { ...entry, per100: fix.per100, units: fix.units, grams: u ? entry.qty * u.g : entry.grams, est: false, fixed: true };
}

/* ---------- ทำซ้ำทั้งมื้อ ---------- */
export function pastMeals(logs, day, meal, back = 14) {
  const seen = new Set(), out = [];
  for (let i = 0, k = day; i <= back; i++, k = addDays(k, -1)) {
    const by = new Map();
    for (const e of logs[k] || []) by.set(e.meal, [...(by.get(e.meal) || []), e]);
    for (const [m, entries] of by) {
      if (i === 0 && m === meal) continue;
      const sign = entries.map((e) => e.name + '|' + Math.round(e.grams)).sort().join();
      if (!seen.has(sign) || (m === meal && !out.some((o) => o.sign === sign && o.meal === meal))) { seen.add(sign); out.push({ day: k, meal: m, entries, sign }); }
    }
  }
  const same = out.filter((o) => o.meal === meal), signs = new Set(same.map((o) => o.sign));
  return [...same, ...out.filter((o) => o.meal !== meal && !signs.has(o.sign))];
}

/* ---------- เหลือเท่านี้ กินอะไรได้ ---------- */
// เมนูร้านคิดจากค่าสูงสุดของช่วงประมาณ และไม่เอาฉลากที่ไม่ระบุตัวเลขที่ใช้เทียบ
export function fitting(foods, left, useSodium = true) {
  const out = [];
  for (const f of foods) {
    const u = f.units.find((x) => x.name === 'แพ็ก' || x.name === 'ขวด') || f.units[0], n = nutrientsFor(f, u.g), top = f.hi != null && !f.fixed ? f.hi : n.kcal;
    if (f.missing?.includes('kcal') || top > left.kcal || (useSodium && (n.sodium > left.sodium || f.missing?.includes('sodium')))) continue;
    out.push({ food: f, unit: u, n });
  }
  return out.sort((a, b) => b.n.protein - a.n.protein || a.n.kcal - b.n.kcal);
}
