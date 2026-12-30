// ส่งสถิติแบบไม่ระบุชื่อ (เฉพาะคนที่ยอม) และข้อความจากผู้ใช้ ไปที่หลังบ้าน
// ส่งแค่: เปิดแอปวันนี้ เป็นคนใหม่ไหม ชื่อเมนูในแอปที่บันทึก คำที่ค้นไม่เจอ ไม่มีรหัสเครื่อง ปริมาณ หรือไดอารี่
export const STATS_KEY = 'jaan-nee.stats';
const MAX = 50;

// คำที่ค้นไม่เจอ: ตัดสิ่งที่ดูเป็นข้อมูลส่วนตัวหรือไม่ใช่ชื่ออาหารออก คืน '' ถ้าไม่ควรส่ง
export function cleanMiss(t) {
  const w = String(t ?? '').replace(/\s+/g, ' ').trim();
  return w.length < 2 || w.length > 40 || /@|https?:|www\.|\d[\d\s-]{4,}/i.test(w) || !/\p{L}/u.test(w) ? '' : w;
}

export function createBackend({ url, key }, { storage, fetch, today }) {
  const on = !!(url && key);
  let st = {};
  try { st = JSON.parse(storage.getItem(STATS_KEY)) || {}; } catch { /* ยังไม่เคยตั้ง */ }
  const list = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x).slice(-MAX) : []);
  st = { ok: typeof st.ok === 'boolean' ? st.ok : null, opened: typeof st.opened === 'string' ? st.opened : '', menus: list(st.menus), misses: list(st.misses) };
  const keep = () => { try { storage.setItem(STATS_KEY, JSON.stringify(st)); } catch { /* พื้นที่เต็ม: ยังใช้แอปได้ */ } };
  const call = (name, body) => fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
  const seen = new Set(); // คำเดิมในการเปิดครั้งเดียวกัน นับครั้งเดียว
  let busy = false;

  return {
    on,
    get consent() { return st.ok; },
    needsAsk: () => on && st.ok === null,
    pending: () => ({ menus: [...st.menus], misses: [...st.misses] }),
    setConsent(v) { st.ok = !!v; if (!v) { st.menus = []; st.misses = []; } keep(); },
    menus(names) { if (!on || !st.ok || !names.length) return; st.menus = [...st.menus, ...names.map((x) => x.slice(0, 80))].slice(-MAX); keep(); },
    unmenus(names) { for (const x of names) { const i = st.menus.lastIndexOf(x.slice(0, 80)); if (i >= 0 && !busy) st.menus.splice(i, 1); } keep(); },
    miss(text) {
      const w = cleanMiss(text); if (!on || !st.ok || !w || seen.has(w)) return;
      seen.add(w);
      if (!busy) st.misses = st.misses.filter((x) => !w.startsWith(x)); // พิมพ์ต่อจากคำเดิม เก็บคำที่ยาวกว่า
      st.misses = [...st.misses, w].slice(-MAX); keep();
    },
    async flush(isNew = false) {
      if (!on || !st.ok || busy) return false;
      const d = today(), open = st.opened !== d, menus = st.menus.slice(), misses = st.misses.slice();
      if (!open && !menus.length && !misses.length) return false;
      busy = true;
      try {
        const r = await call('track', { p: { open, new: open && !st.opened && isNew, menus, misses } });
        if (!r.ok) return false; // ลองใหม่รอบหน้า
        if (st.ok) { const left = (now, sent) => { const n = sent.slice(); return now.filter((x) => { const i = n.indexOf(x); if (i < 0) return true; n.splice(i, 1); return false; }); }; st.menus = left(st.menus, menus); st.misses = left(st.misses, misses); }
        st.opened = d; keep(); return true;
      } catch { return false; } finally { busy = false; }
    },
    async feedback(message, name, version) {
      const r = await call('send_feedback', { p_message: message, p_name: name, p_version: version });
      if (!r.ok) throw new Error('send failed');
    },
  };
}
