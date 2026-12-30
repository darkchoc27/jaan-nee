// หลังบ้านของแอปจานนี้ หน้านี้ใครเปิดก็เจอแค่ช่องล็อกอิน ข้อมูลออกมาเมื่อฐานข้อมูลยืนยันแล้วว่าเป็นเจ้าของ
import { BACKEND } from '../config.js?v=10';

const $ = (q) => document.querySelector(q);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => Number(v || 0).toLocaleString('en-US');
const KEY = 'jaan-nee.admin'; // เก็บเฉพาะบัตรผ่านของเครื่องนี้ ไม่เก็บรหัสผ่าน
const TH = (d, o) => new Date(d).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', ...o });
let access = '', days = 7, data = null, showDone = false, showAdded = false, moreMenus = false;

let toastTimer;
function toast(t) { clearTimeout(toastTimer); $('#toast').innerHTML = `<div><span>${esc(t)}</span></div>`; toastTimer = setTimeout(() => { $('#toast').innerHTML = ''; }, 3500); }

/* ---------- ต่อฐานข้อมูล ---------- */
class LoggedOut extends Error {}
const saved = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
function keep(s) { access = s?.access_token || ''; try { if (s) localStorage.setItem(KEY, s.refresh_token); else localStorage.removeItem(KEY); } catch { /* จำไม่ได้: ล็อกอินใหม่ครั้งหน้า */ } }
async function token(type, body) {
  const r = await fetch(`${BACKEND.url}/auth/v1/token?grant_type=${type}`, { method: 'POST', headers: { apikey: BACKEND.key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (r.ok) { keep(await r.json()); return; }
  if (r.status === 429) throw new Error('ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่');
  if (r.status >= 500) throw new Error('หลังบ้านยังไม่ตอบ ลองใหม่อีกครั้ง');
  throw new LoggedOut();
}
let renewing = null; // บัตรต่ออายุใช้ได้ครั้งเดียว จึงห้ามขอพร้อมกันสองครั้ง
const renew = () => renewing ??= (saved() ? token('refresh_token', { refresh_token: saved() }) : Promise.reject(new LoggedOut())).finally(() => { renewing = null; });
async function api(path, method, body, again = true) {
  if (!access) await renew();
  const r = await fetch(`${BACKEND.url}/rest/v1/${path}`, { method, headers: { apikey: BACKEND.key, authorization: `Bearer ${access}`, 'content-type': 'application/json', prefer: 'return=representation,resolution=merge-duplicates' }, body: body && JSON.stringify(body) });
  if (r.status === 401 && again) { access = ''; return api(path, method, body, false); }
  if (r.status === 401) throw new LoggedOut();
  if (r.status === 403) throw new Error('บัญชีนี้ไม่ใช่เจ้าของแอป');
  if (!r.ok) throw new Error('อ่านข้อมูลไม่ได้ ลองใหม่อีกครั้ง');
  return r.status === 204 ? null : r.json();
}
const say = (e) => (e instanceof TypeError ? 'ต่ออินเทอร์เน็ตไม่ได้ หรือหลังบ้านหยุดพักอยู่' : e.message);

/* ---------- หน้าจอ ---------- */
function loginView(error = '') {
  $('#main').innerHTML = `<section class="login stack"><h1>หลังบ้านจานนี้</h1>${BACKEND.url ? `<p class="soft">เข้าได้เฉพาะเจ้าของแอป</p>
    <form id="login"><label class="field" for="email">อีเมล<input id="email" type="email" autocomplete="username" required></label>
    <label class="field" for="pass">รหัสผ่าน<input id="pass" type="password" autocomplete="current-password" required></label>
    <p id="login-error" class="msg over" role="alert" ${error ? '' : 'hidden'}>${esc(error)}</p><button class="go wide">เข้าสู่ระบบ</button></form>` : '<p>ยังไม่ได้ต่อฐานข้อมูล</p>'}</section>`;
}
const noteView = (f) => `<div class="note ${f.done ? 'done' : ''}"><p>${esc(f.message)}</p><p class="soft">${f.name ? esc(f.name) + ' · ' : ''}${TH(f.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${f.version ? ` · รุ่น ${esc(f.version)}` : ''}</p>
  <div class="wrap"><button class="chip" data-a="done" data-id="${f.id}">${f.done ? 'เอากลับมา' : 'จัดการแล้ว'}</button><button class="chip danger" data-a="del" data-id="${f.id}">ลบ</button></div></div>`;
const rankView = (xs, extra = () => '', btn) => { const top = xs[0]?.n || 1; return `<div>${xs.map((x) => `<div class="rank ${btn ? 'tick' : ''}"><span>${esc(x.word)}${extra(x)}</span><b class="num">${num(x.n)}</b>${btn ? btn(x) : ''}<i style="--w:${x.n / top * 100}%"></i></div>`).join('')}</div>`; };
const dm = (d) => TH(d, { day: 'numeric', month: 'short' });
const missNote = (x) => `<small>${x.added && !x.done ? `ติ๊กไว้ ${dm(x.added)} แต่ยังมีคนค้นไม่เจอ ` : ''}ล่าสุด ${dm(x.last)}</small>`;
const missBtn = (x) => `<button class="chip" data-a="${x.done ? 'unadd' : 'add'}" data-w="${esc(x.word)}" aria-label="${x.done ? 'เอากลับมา' : 'เพิ่มแล้ว'} ${esc(x.word)}">${x.done ? 'เอากลับมา' : 'เพิ่มแล้ว'}</button>`;
function missView() {
  const todo = data.misses.filter((x) => !x.done), added = data.misses.filter((x) => x.done);
  return `<section class="stack"><h2>คำที่ค้นไม่เจอ</h2><p class="soft">เมนูที่คนอยากได้แต่แอปยังไม่มี กด “เพิ่มแล้ว” เมื่อใส่เมนูนั้นในแอปแล้ว</p>${todo.length ? rankView(todo, missNote, missBtn) : `<p class="soft">${added.length ? 'เพิ่มครบทุกคำในช่วงนี้แล้ว' : 'ยังไม่มีในช่วงนี้'}</p>`}
    ${added.length ? `<button class="link" data-a="added">${showAdded ? 'ซ่อน' : 'ดู'}คำที่เพิ่มแล้ว (${added.length})</button>${showAdded ? rankView(added, missNote, missBtn) : ''}` : ''}</section>`;
}
function fullDays() { // เติมวันที่ไม่มีใครเปิดเป็น 0
  const by = new Map(data.days.map((d) => [d.day, d])), end = Date.parse(data.today);
  return Array.from({ length: days }, (_, i) => { const k = new Date(end - (days - 1 - i) * 864e5).toISOString().slice(0, 10); return by.get(k) || { day: k, opens: 0, new: 0 }; });
}
function view() {
  const ds = fullDays(), top = Math.max(1, ...ds.map((d) => d.opens)), today = ds.at(-1), fresh = ds.reduce((a, d) => a + d.new, 0);
  const wait = data.feedback.filter((f) => !f.done), done = data.feedback.filter((f) => f.done), menus = moreMenus ? data.menus : data.menus.slice(0, 15);
  $('#main').innerHTML = `<header class="bar-top row"><h1 class="grow">หลังบ้านจานนี้</h1><button data-a="load">รีเฟรช</button><button data-a="out">ออก</button></header>
    <section class="stack"><div class="seg">${[7, 30, 90].map((n) => `<button data-a="days" data-v="${n}" aria-pressed="${n === days}">${n} วัน</button>`).join('')}</div>
      <div class="tiles"><p>คนใช้วันนี้<b class="num">${num(today.opens)}</b></p><p>คนใหม่ใน ${days} วัน<b class="num">${num(fresh)}</b></p><p>เมนูที่บันทึกใน ${days} วัน<b class="num">${num(data.logged)}</b></p><p>ข้อความรอจัดการ<b class="num">${num(data.waiting)}</b></p></div>
      <p class="soft">นับเป็นเครื่อง และนับเฉพาะคนที่ยอมส่งสถิติ</p></section>
    <div class="cols"><section class="stack"><h2>ข้อความจากผู้ใช้</h2>${wait.length ? `<div>${wait.map(noteView).join('')}</div>` : '<p class="soft">ไม่มีข้อความรอจัดการ</p>'}
        ${done.length ? `<button class="link" data-a="old">${showDone ? 'ซ่อน' : 'ดู'}ข้อความที่จัดการแล้ว (${done.length})</button>${showDone ? `<div>${done.map(noteView).join('')}</div>` : ''}` : ''}</section>
      ${missView()}</div>
    <div class="cols" style="border-top:1px solid var(--line)"><section class="stack"><h2>คนใช้ต่อวัน</h2><p class="soft">สูงสุดวันละ ${num(Math.max(...ds.map((d) => d.opens)))} คน</p>
        <div class="days" role="group" aria-label="จำนวนคนใช้ต่อวัน สูงสุด ${top}">${ds.map((d, i) => `<button data-i="${i}" aria-label="${TH(d.day, { day: 'numeric', month: 'long' })} ${d.opens} คน">${d.opens ? `<i style="--h:${d.opens / top * 100}%"></i>` : ''}</button>`).join('')}<div class="tip" hidden></div></div>
        <div class="ends"><span>${TH(ds[0].day, { day: 'numeric', month: 'short' })}</span><span>วันนี้</span></div>
        <details><summary>ดูเป็นตาราง</summary><table><thead><tr><th>วันที่</th><th>คนใช้</th><th>คนใหม่</th></tr></thead><tbody class="num">${ds.toReversed().map((d) => `<tr><td>${TH(d.day, { day: 'numeric', month: 'short', year: '2-digit' })}</td><td>${num(d.opens)}</td><td>${num(d.new)}</td></tr>`).join('')}</tbody></table></details></section>
      <section class="stack"><h2>เมนูที่บันทึกบ่อย</h2>${menus.length ? rankView(menus) : '<p class="soft">ยังไม่มีในช่วงนี้</p>'}${data.menus.length > menus.length ? '<button class="link" data-a="more">ดูเพิ่ม</button>' : ''}</section></div>`;
}
let asked = 0;
async function load() {
  const mine = ++asked;
  if (!data) $('#main').innerHTML = '<section><p class="busy" role="status">กำลังเปิดหลังบ้าน</p></section>';
  try { const d = await api('rpc/report', 'POST', { p_days: days }); if (mine !== asked) return; data = d; view(); } catch (e) {
    if (mine !== asked) return;
    if (e instanceof LoggedOut) { keep(null); data = null; loginView(); } else if (data) toast(say(e)); else $('#main').innerHTML = `<section class="login stack"><h1>หลังบ้านจานนี้</h1><p class="msg over" role="alert">${esc(say(e))}</p><button class="go wide" data-a="load">ลองใหม่</button><button class="wide" data-a="out">ล็อกอินใหม่</button></section>`;
  }
}
const act = {
  load, days: (d) => { days = Number(d.v); document.querySelectorAll('[data-a=days]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === d.v)); return load(); },
  old: () => { showDone = !showDone; view(); }, more: () => { moreMenus = true; view(); },
  out: () => { if (access) fetch(`${BACKEND.url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: BACKEND.key, authorization: `Bearer ${access}` } }).catch(() => {}); asked++; keep(null); data = null; loginView(); },
  done: async (d) => { const f = data.feedback.find((x) => x.id === Number(d.id)); await api(`feedback?id=eq.${f.id}`, 'PATCH', { done: !f.done }); await load(); },
  added: () => { showAdded = !showAdded; view(); },
  add: async (d) => { await api('miss_done?on_conflict=word', 'POST', { word: d.w, day: new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10) }); await load(); toast('ย้ายไปคำที่เพิ่มแล้ว'); }, // วันที่ตามเวลาไทย
  unadd: async (d) => { await api(`miss_done?word=eq.${encodeURIComponent(d.w)}`, 'DELETE'); await load(); },
  del: async (d) => { if (!confirm('ลบข้อความนี้ถาวร กู้คืนไม่ได้')) return; await api(`feedback?id=eq.${Number(d.id)}`, 'DELETE'); await load(); toast('ลบข้อความแล้ว'); },
};
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return;
  try { await act[b.dataset.a](b.dataset); } catch (e) { if (e instanceof LoggedOut) { keep(null); data = null; loginView('หมดเวลาแล้ว ล็อกอินใหม่อีกครั้ง'); } else toast(say(e)); }
});
document.addEventListener('submit', async (ev) => {
  ev.preventDefault(); if (ev.target.id !== 'login') return;
  const b = ev.target.querySelector('button'), err = $('#login-error'); b.disabled = true; err.hidden = true;
  try { await token('password', { email: $('#email').value.trim(), password: $('#pass').value }); await load(); } catch (e) { err.textContent = e instanceof LoggedOut ? 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' : say(e); err.hidden = false; b.disabled = false; }
});
function tip(ev) {
  const b = ev.target.closest?.('.days button'), t = $('.tip'); if (!t) return; if (!b) { t.hidden = true; return; }
  const d = fullDays()[b.dataset.i], w = b.parentElement.clientWidth; t.textContent = `${TH(d.day, { day: 'numeric', month: 'short' })} · ${num(d.opens)} คน${d.new ? ` (ใหม่ ${num(d.new)})` : ''}`; t.hidden = false;
  t.style.left = `${Math.min(w - t.offsetWidth / 2, Math.max(t.offsetWidth / 2, b.offsetLeft + b.offsetWidth / 2))}px`;
}
for (const e of ['pointerover', 'focusin', 'click']) document.addEventListener(e, tip);

if (BACKEND.url && saved()) load(); else loginView();
