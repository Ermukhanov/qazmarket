// DOM көмекшілері, белгішелер, хабарламалар, API.

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v; // тек өзіміз жазған статикалық белгілеу үшін
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export function fill(el, ...kids) { el.replaceChildren(); add(el, kids); return el; }

const NS = 'http://www.w3.org/2000/svg';
export function icon(name, cls = '') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('class', 'ic ' + cls);
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(NS, 'use');
  u.setAttribute('href', '#i-' + name);
  s.append(u);
  return s;
}
export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}

// ---------- API ----------
export async function api(path, opts = {}) {
  const init = { method: opts.method || (opts.body ? 'POST' : 'GET'), headers: {}, credentials: 'same-origin' };
  if (opts.body instanceof FormData) init.body = opts.body;
  else if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
  const r = await fetch('/api' + path, init);
  let data = null;
  try { data = await r.json(); } catch { /* бос жауап */ }
  if (!r.ok) {
    const err = new Error((data && data.error) || 'Байланыс қатесі');
    err.status = r.status;
    throw err;
  }
  return data;
}

// ---------- хабарлама ----------
export function toast(text, kind = 'ok') {
  let box = document.getElementById('toasts');
  if (!box) { box = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
  const t = h('div', { class: 'toast ' + kind }, icon(kind === 'err' ? 'alert' : 'check'), h('span', null, text));
  box.append(t);
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3700);
}

// Батырманы жұмыс кезінде бұғаттау
export async function busy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true; btn.classList.add('loading');
  try { return await fn(); } catch (e) { toast(e.message, 'err'); } finally { btn.disabled = false; btn.classList.remove('loading'); }
}

// ---------- модаль ----------
export function modal(title, body, { wide = false } = {}) {
  const close = () => { wrap.remove(); document.removeEventListener('keydown', esc); last?.focus?.(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const last = document.activeElement;
  const panel = h('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal-head' }, h('h3', null, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Жабу', onclick: close }, icon('x'))),
    h('div', { class: 'modal-body' }, body));
  const wrap = h('div', { class: 'modal-wrap', onclick: (e) => { if (e.target === wrap) close(); } }, panel);
  document.body.append(wrap);
  document.addEventListener('keydown', esc);
  setTimeout(() => panel.querySelector('input,textarea,select,button:not(.icon-btn)')?.focus(), 30);
  return { close, panel };
}

// ---------- форма элементтері ----------
let uid = 0;
export function field(label, control, hint) {
  const id = control.id || 'f' + (++uid);
  control.id = id;
  return h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('small', { class: 'hint' }, hint) : null);
}
export function input(name, value = '', attrs = {}) { return h('input', { name, value: value ?? '', ...attrs }); }
export function textarea(name, value = '', attrs = {}) { const t = h('textarea', { name, rows: 3, ...attrs }); t.value = value ?? ''; return t; }
export function select(name, options, value) {
  const s = h('select', { name });
  for (const o of options) {
    const [v, t] = Array.isArray(o) ? o : [o, o];
    const opt = h('option', { value: v }, t);
    if (String(v) === String(value)) opt.selected = true;
    s.append(opt);
  }
  return s;
}
// Дайын нұсқалар: басқанда өріске қосылады (бала жазуы оңай болуы үшін)
export function hints(target, list) {
  if (!list?.length) return null;
  return h('div', { class: 'chips' }, list.map((t) => h('button', {
    type: 'button', class: 'chip', onclick: () => {
      const cur = target.value.trim();
      if (cur.split(/,\s*/).includes(t)) return;
      target.value = cur ? cur + ', ' + t : t;
      target.dispatchEvent(new Event('input'));
    },
  }, '+ ' + t)));
}
export function formData(form) {
  const o = {};
  for (const el of form.elements) if (el.name) o[el.name] = el.type === 'checkbox' ? el.checked : el.value;
  return o;
}

// ---------- уақыт ----------
const MONTHS = ['қаң', 'ақп', 'нау', 'сәу', 'мам', 'мау', 'шіл', 'там', 'қыр', 'қаз', 'қар', 'жел'];
export function when(s) {
  if (!s) return '';
  const d = new Date(s.includes('T') || s.endsWith('Z') ? s : s.replace(' ', 'T') + 'Z');
  if (isNaN(d)) return s;
  const now = new Date();
  const diff = (now - d) / 1000;
  if (diff >= 0 && diff < 60) return 'жаңа ғана';
  if (diff >= 0 && diff < 3600) return Math.floor(diff / 60) + ' мин бұрын';
  if (diff >= 0 && diff < 86400 && d.getDate() === now.getDate()) return 'бүгін ' + d.toTimeString().slice(0, 5);
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : '');
}
export function dateOnly(s) {
  if (!s) return '';
  const d = new Date(s);
  if (isNaN(d)) return s;
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + (s.includes('T') ? ', ' + s.slice(11, 16) : '');
}

export function empty(text, iconName = 'sparkle') {
  return h('div', { class: 'empty' }, icon(iconName), h('p', null, text));
}
export function initials(name) { return String(name || '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase(); }

// Аты-жөніндегі «аты»: тегі мен әкесінің атын (-ұлы, -қызы, -ов, -ева…) өткізіп жібереміз
export function firstName(full) {
  const parts = String(full || '').trim().split(/\s+/);
  const family = /(ұлы|улы|қызы|кызы|ов|ова|ев|ева|ин|ина|вич|вна)$/iu;
  return parts.find((w) => !family.test(w)) || parts[0] || '';
}
