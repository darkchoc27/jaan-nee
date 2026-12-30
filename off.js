// แปลงฉลากจาก Open Food Facts (openfoodfacts.org, สัญญาอนุญาต ODbL) เป็นรายการอาหารของแอป
// ใช้ร่วมกันทั้งตอนสร้าง products.js และตอนค้นออนไลน์ในแอป
import { NUTRIENTS } from './foods.js?v=10';

const KEY = { kcal: 'energy-kcal', protein: 'proteins', carb: 'carbohydrates', fat: 'fat', sugar: 'sugars', sodium: 'sodium', fiber: 'fiber', satfat: 'saturated-fat' };
export const OFF_FIELDS = 'code,product_name,product_name_th,product_name_en,brands,stores,quantity,product_quantity,product_quantity_unit,serving_size,serving_quantity,nutriments,categories_tags,last_modified_t';

const list = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).map((x) => String(x).replace(/^[a-z]{2}:/, '').trim()).filter(Boolean);
const tidy = (v) => String(v || '').replace(/[|<>\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim();
const round = (v) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
const isThai = (s) => /[\u0e01-\u0e2e]/.test(s);

const SEVEN = /7[\s-]?(?:11|eleven|select|fresh)|เซเว่น|เซเวน|7เฟรช|ezy\s?-?(?:go|choice|taste|fresh|sweet|bake)|อีซี่\s?(?:โก|ช้อยส์|เทส|เฟรช|สวีท|เบค)|le\s?pan|เลอแปง|all\s?caf[eé]|ออลล์?\s?คาเฟ่|big\s?bite|บิ๊กไบท์/i;
export const isSeven = (p) => SEVEN.test([p.product_name, p.product_name_th, ...list(p.brands), ...list(p.stores)].join(' , '));

const OWN = [[/^(?:ezy?\s?-?go\b.*|อีซี่\s?โก.*)$/i, 'EZYGO'], [/^(?:ezy\s?-?choice.*|อีซี่\s?ช้อยส์.*)$/i, 'EZY CHOICE'], [/^(?:ezy\s?-?taste.*|อีซี่\s?เทสต?์?.*)$/i, 'EZY TASTE'],
  [/^(?:ezy\s?-?fresh.*|อีซี่\s?เฟรช.*)$/i, 'EZY FRESH'], [/^(?:ezy\s?-?sweet.*|อีซี่\s?สวีท.*)$/i, 'EZY SWEET'], [/^(?:ezy\s?-?bake.*|อีซี่\s?เบค.*)$/i, 'EZY BAKE'], [/^(?:le\s?pan.*|เลอแปง.*)$/i, 'เลอแปง']];
const ownBrand = (b) => (OWN.find(([re]) => re.test(b)) || [0, b])[1];

// ตัดชื่อยาวที่ช่องว่าง และไม่ทิ้งวงเล็บค้าง
function shorten(s, max = 52) {
  if (s.length > max) s = s.slice(0, max + 1).replace(/[\s,/][^\s,/]*$/, '');
  if ((s.match(/\(/g) || []).length > (s.match(/\)/g) || []).length) s = s.slice(0, s.lastIndexOf('('));
  return s.replace(/[\s,/(-]+$/, '').slice(0, max);
}

function sizes(p, drink) {
  const serv = Number(p.serving_quantity) || 0, pack = Number(p.product_quantity) || 0;
  const units = [], name = drink ? 'ขวด' : 'แพ็ก';
  const max = drink ? 650 : 480;
  const packOk = pack >= 5 && pack <= max, servOk = serv >= 5 && serv <= max && !(pack && serv > pack * 1.02);
  if (packOk && (!servOk || serv >= pack * 0.4)) units.push({ name, g: round(pack) });
  if (servOk && !(units[0] && serv > pack * 0.9)) units.push({ name: pack && serv < pack * 0.9 ? 'หน่วยบริโภค' : name, g: round(serv) });
  if (packOk && !units.some((u) => u.name === name)) units.push({ name, g: round(pack) });
  const n = String(p.serving_size || '').match(/(\d+)\s*(?:pieces?|pcs|ชิ้น)/i);
  if (servOk && n && n[1] > 1 && n[1] < 60) units.push({ name: 'ชิ้น', g: Math.round(serv / n[1] * 10) / 10 });
  return units;
}

// คืนรายการอาหาร หรือ null ถ้าฉลากไม่ครบหรือตัวเลขขัดกันเอง
export function fromOFF(p) {
  const n = p?.nutriments || {}, code = String(p?.code || '');
  if (!/^\d{6,14}$/.test(code)) return null;
  const per100 = {}, missing = [];
  for (const k of NUTRIENTS) {
    const raw = n[KEY[k] + '_100g'];
    const v = raw === undefined || raw === null || raw === '' ? NaN : Number(raw) * (k === 'sodium' ? 1000 : 1);
    if (Number.isFinite(v) && v >= 0) per100[k] = round(v); else { per100[k] = 0; missing.push(k); }
  }
  if (['kcal', 'protein', 'carb', 'fat'].some((k) => missing.includes(k))) return null;

  const cats = list(p.categories_tags).join(' ');
  const text = [p.quantity, p.serving_size].join(' ');
  const drink = /beverages|drinks|juices|waters|teas|coffees|sodas/.test(cats) && !/instant|powder|dehydrated/.test(cats) || /\d\s*(?:ml|cl|มล|ลิตร|l\b)/i.test(text) && !/ice-cream|sauce|yogurt|frozen|oils/.test(cats);
  const units = sizes(p, drink);
  if (!units.length) return null;

  // ตรวจว่าพลังงานตรงกับสารอาหาร เผื่อการปัดเศษบนฉลากที่ปัดต่อหนึ่งหน่วยบริโภค
  const { kcal, protein, carb, fat, sugar, satfat, fiber, sodium } = per100;
  const calc = protein * 4 + carb * 4 + fat * 9, tol = Math.max(8, kcal * 0.15, 14 * 100 / Math.max(30, Number(p.serving_quantity) || units[0].g));
  if (kcal > 900 || kcal > calc + tol || kcal < calc - fiber * 4 - tol) return null;
  if (protein + carb + fat > 103 || sugar > carb + 2 || satfat > fat + 2 || sodium > 6000) return null;

  // ค่าที่น่าจะกรอกผิดช่อง เช่น ใส่ค่าต่อหนึ่งชิ้นลงในช่องต่อ 100 g
  const hint = cats + ' ' + [p.product_name, p.product_name_th, p.product_name_en].join(' ').toLowerCase();
  const ice = /ice-cream|ice cream|ไอศกรีม|ไอติม/.test(hint);
  if (drink && kcal > 150) return null;
  if (ice && kcal < 90) return null;
  if (!drink && !ice && kcal < 300 && /biscuits|cookies|crisps|chips|crackers|wafer|chocolates|nuts|คุกกี้|เวเฟอร์|ข้าวเกรียบ|มันฝรั่งทอด/.test(hint) && !/bread|cake|donut|doughnut|coconut|sandwich|ขนมปัง|เค้ก|โดนัท/.test(hint)) return null;
  if (!drink && kcal < 5 && !/jell|เยลลี่|วุ้น|บุก|konjac/.test(hint)) return null;
  if (kcal > 270 && units[0].g >= 150 && /ข้าว(?!เกรียบ|โพด|ตัง|พอง)|with rice|fried rice|สปาเก|spaghetti|macaroni|มักกะโรนี|โจ๊ก/.test(hint)) return null;
  if (!drink && kcal < 300 && /instant-noodle|instant noodle|บะหมี่กึ่ง/.test(hint)) return null;

  const th = tidy(p.product_name_th), any = tidy(p.product_name), en = tidy(p.product_name_en);
  let name = isThai(th) ? th : isThai(any) ? any : any || th || en;
  if (name.length < 3 || !/[a-z\u0e01-\u0e2e]{2}/i.test(name)) return null;
  const brands = [...new Set(list(p.brands).map((b) => ownBrand(tidy(b))))].filter((b) => b.length > 1 && b.length < 24 && !/^(?:cp|cpram|ซีพี|ซีพีแรม|7\W?11|7\W?eleven.*)$/i.test(b));
  const flat = (s) => s.toLowerCase().replace(/[^a-z0-9\u0e01-\u0e4e]/g, '');
  const brand = brands.find(isThai) && isThai(name) ? brands.find(isThai) : brands[0] || (isSeven(p) ? 'เซเว่น' : '');
  name = shorten(name);
  if (brand && !brands.concat(brand).some((b) => flat(name).includes(flat(b)))) name += ` (${/^[a-z]/.test(brand) ? brand[0].toUpperCase() + brand.slice(1).replace('-s', "'s") : brand})`;

  const t = Number(p.last_modified_t);
  return {
    id: 'off:' + code, th: name, en: en && en !== name && !isThai(en) ? en.slice(0, 60) : '', alias: [], group: '', seven: isSeven(p),
    per100, units, missing, label: t ? new Date(t * 1000).toISOString().slice(0, 7) : '', pack: true,
  };
}

// ค้นออนไลน์: ชื่อสินค้า หรือเลขบาร์โค้ด
export async function searchOnline(q) {
  const text = q.trim(), code = text.replace(/[\s-]/g, '');
  const byCode = /^\d{8,14}$/.test(code);
  const url = byCode
    ? `https://world.openfoodfacts.org/api/v2/product/${code}?fields=${OFF_FIELDS}`
    : `https://search.openfoodfacts.org/search?q=${encodeURIComponent(text.replace(/["\\():*?~^[\]{}+!/&|-]/g, ' ') + ' countries:"en:thailand"')}&page_size=40&langs=th,en&fields=${OFF_FIELDS}`;
  let res;
  try { res = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined }); }
  catch { throw new Error('ต่อฐานข้อมูลฉลากไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่'); }
  if (byCode && res.status === 404) return { found: 0, foods: [] };
  if (!res.ok) throw new Error('ฐานข้อมูลฉลากไม่ว่าง รอสักครู่แล้วลองใหม่');
  const j = await res.json().catch(() => { throw new Error('อ่านคำตอบจากฐานข้อมูลฉลากไม่ได้ ลองใหม่อีกครั้ง'); });
  const raw = byCode ? (j.product ? [{ code, ...j.product }] : []) : j.hits || [];
  return { found: raw.length, foods: raw.map(fromOFF).filter(Boolean) };
}
