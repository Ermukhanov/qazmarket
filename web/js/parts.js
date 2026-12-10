// Үш рөлге ортақ бөліктер: даму картасы, траектория, маршрут, хабарламалар, галерея, ЖИ-көмекші.
import { h, fill, icon, svg, api, toast, busy, modal, field, input, textarea, select, when, empty, initials } from './ui.js';
import { app } from './state.js';

const AVATARS = { sun: ['#ffcf5c', '#f59e0b'], sky: ['#8ed1fc', '#3b82f6'], mint: ['#86efac', '#10b981'], rose: ['#fda4af', '#e11d48'], violet: ['#c4b5fd', '#7c3aed'], sand: ['#fde68a', '#d97706'] };
export const AVATAR_KEYS = Object.keys(AVATARS);
export function avatar(name, key, size = 48) {
  const [a, b] = AVATARS[key] || AVATARS.violet;
  return h('span', { class: 'avatar', style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.38) + 'px', background: `linear-gradient(135deg, ${a}, ${b})` } }, initials(name));
}

export function subName(sub) { return app.schema.SUBS[sub] || ''; }
export function authorLabel(a) {
  if (!a) return '';
  if (a.role === 'specialist') return `${a.name} · ${subName(a.sub)}`;
  if (a.role === 'parent') return `${a.name} · ата-ана`;
  return a.name;
}

// ---------- Даму картасы ----------
// Бағыт бойынша бастапқы және соңғы нәтиже (оқушы басқалармен емес, өзімен салыстырылады)
export function mapData(assessments) {
  const dirs = app.schema.DIRECTIONS;
  const out = {};
  for (const key of Object.keys(dirs)) {
    const list = assessments.filter((a) => a.direction === key);
    out[key] = { first: list[0]?.score ?? null, last: list.at(-1)?.score ?? null, history: list };
  }
  return out;
}

export function devMap(assessments, { title = 'Менің даму картам', center = 'Менің әлеуетім' } = {}) {
  const dirs = app.schema.DIRECTIONS;
  const data = mapData(assessments);
  const keys = Object.keys(dirs);
  const has = keys.some((k) => data[k].last != null);
  // Радар диаграмма
  const size = 300, c = size / 2, R = 108;
  const pt = (i, v) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / keys.length;
    return [c + Math.cos(a) * R * (v / 100), c + Math.sin(a) * R * (v / 100)];
  };
  const poly = (vals) => vals.map((v, i) => pt(i, v ?? 0).join(',')).join(' ');
  const chart = svg('svg', { viewBox: `-70 -16 ${size + 140} ${size + 32}`, class: 'radar', role: 'img', 'aria-label': 'Даму картасының диаграммасы' },
    [25, 50, 75, 100].map((r) => svg('polygon', { points: poly(keys.map(() => r)), class: 'grid' })),
    keys.map((k, i) => { const [x, y] = pt(i, 100); return svg('line', { x1: c, y1: c, x2: x, y2: y, class: 'axis' }); }),
    has ? svg('polygon', { points: poly(keys.map((k) => data[k].first)), class: 'first' }) : null,
    has ? svg('polygon', { points: poly(keys.map((k) => data[k].last)), class: 'last' }) : null,
    has ? keys.map((k, i) => { const [x, y] = pt(i, data[k].last ?? 0); return svg('circle', { cx: x, cy: y, r: 4, class: 'dot' }); }) : null,
    keys.map((k, i) => {
      const [x, y] = pt(i, 128);
      return svg('text', { x, y, 'text-anchor': x < c - 10 ? 'end' : x > c + 10 ? 'start' : 'middle', 'dominant-baseline': 'middle', class: 'lbl' }, dirs[k].title);
    }));
  const cards = keys.map((k) => {
    const d = data[k];
    const delta = d.first != null && d.last != null ? d.last - d.first : null;
    return h('div', { class: 'dir-card dir-' + k },
      h('div', { class: 'dir-top' }, icon('dir-' + k), h('b', null, dirs[k].title)),
      h('small', null, dirs[k].hint),
      h('div', { class: 'bar' }, h('i', { style: { width: (d.last ?? 0) + '%' } })),
      h('div', { class: 'dir-num' }, d.last != null ? h('strong', null, d.last + '%') : h('span', { class: 'mut' }, 'әлі бағаланбаған'),
        delta ? h('span', { class: 'delta ' + (delta > 0 ? 'up' : 'down') }, (delta > 0 ? '+' : '') + delta) : null));
  });
  return h('section', { class: 'card map-card' },
    h('div', { class: 'card-head' }, h('h3', null, title), has ? h('div', { class: 'legend' }, h('span', { class: 'lg first' }, 'Бастапқы'), h('span', { class: 'lg last' }, 'Қазір')) : null),
    h('div', { class: 'map-grid' },
      h('div', { class: 'radar-wrap' }, chart, h('div', { class: 'radar-center' }, h('b', null, center))),
      h('div', { class: 'dir-cards' }, cards)),
    h('p', { class: 'note' }, icon('info'), 'Нәтиже басқа балалармен салыстырылмайды — тек өзіңнің бұрынғы нәтижеңмен.'));
}

// Даму траекториясы: бір бағыттың уақыт бойынша өзгерісі
export function trajectory(assessments) {
  const dirs = app.schema.DIRECTIONS;
  const W = 620, H = 220, P = { l: 34, r: 14, t: 14, b: 28 };
  const all = assessments.map((a) => new Date(a.created_at.replace(' ', 'T') + 'Z').getTime());
  if (!all.length) return empty('Әзірге бағалау жоқ. Маман бағалау енгізгенде мұнда даму сызығы пайда болады.', 'chart');
  const t0 = Math.min(...all), t1 = Math.max(...all) || t0 + 1;
  const x = (t) => P.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - P.l - P.r);
  const y = (v) => P.t + (1 - v / 100) * (H - P.t - P.b);
  const keys = Object.keys(dirs);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'traj', role: 'img', 'aria-label': 'Даму траекториясы' },
    [0, 50, 100].map((v) => [svg('line', { x1: P.l, x2: W - P.r, y1: y(v), y2: y(v), class: 'grid' }), svg('text', { x: P.l - 6, y: y(v), 'text-anchor': 'end', 'dominant-baseline': 'middle', class: 'tick' }, v)]),
    keys.map((k, i) => {
      const pts = assessments.filter((a) => a.direction === k).map((a) => [x(new Date(a.created_at.replace(' ', 'T') + 'Z').getTime()), y(a.score)]);
      if (!pts.length) return null;
      return svg('g', { class: 'series s' + i },
        svg('polyline', { points: pts.map((p) => p.join(',')).join(' ') }),
        pts.map(([px, py]) => svg('circle', { cx: px, cy: py, r: 3.5 })));
    }));
  return h('div', null, s, h('div', { class: 'legend wrap' }, keys.map((k, i) => h('span', { class: 'lg s' + i }, dirs[k].title))));
}

// ---------- Жеке әлеуетті дамыту маршруты ----------
export function routeStepper(stage, onPick) {
  const steps = app.schema.ROUTE;
  return h('ol', { class: 'route' }, steps.map((s, i) => {
    const n = i + 1;
    const cls = n < stage ? 'done' : n === stage ? 'cur' : '';
    const body = [h('span', { class: 'route-n' }, n < stage ? icon('check') : n), h('span', { class: 'route-t' }, h('b', null, s.title), h('small', null, s.text))];
    return h('li', { class: cls }, onPick ? h('button', { type: 'button', class: 'route-box', 'aria-pressed': n === stage ? 'true' : 'false', onclick: () => onPick(n) }, body) : h('div', { class: 'route-box' }, body));
  }));
}

// ---------- Бірлескен қолдау алаңы (хабарламалар) ----------
const AUD = { family: 'Барлығы (оқушы, ата-ана, мамандар)', parent: 'Ата-ана және мамандар', team: 'Тек мамандар' };
export function thread(studentId, messages, reload) {
  const role = app.me.role;
  const allowed = role === 'student' ? ['family'] : role === 'parent' ? ['family', 'parent'] : ['family', 'parent', 'team'];
  const list = h('div', { class: 'thread' }, messages.length ? messages.map((m) => {
    const mine = m.author_id === app.me.id;
    return h('div', { class: 'msg' + (mine ? ' mine' : '') + ' aud-' + m.audience },
      h('div', { class: 'msg-meta' }, h('b', null, authorLabel(m.author)), h('span', null, when(m.created_at)), role !== 'student' && m.audience !== 'family' ? h('span', { class: 'tag' }, m.audience === 'team' ? 'мамандар' : 'ата-ана') : null),
      h('p', null, m.text));
  }) : empty('Әзірге хабарлама жоқ. Бірінші болып жазыңыз!', 'chat'));
  const ta = textarea('text', '', { rows: 2, placeholder: 'Хабарлама жазыңыз…', 'aria-label': 'Хабарлама' });
  const aud = allowed.length > 1 ? select('audience', allowed.map((a) => [a, AUD[a]]), allowed[0]) : null;
  const send = h('button', { class: 'btn primary', type: 'submit' }, icon('send'), 'Жіберу');
  const form = h('form', { class: 'composer', onsubmit: (e) => {
    e.preventDefault();
    busy(send, async () => {
      await api(`/student/${studentId}/messages`, { body: { text: ta.value, audience: aud?.value } });
      ta.value = '';
      reload();
    });
  } }, ta, h('div', { class: 'composer-row' }, aud ? h('label', { class: 'aud' }, icon('eye'), aud) : h('span'), send));
  setTimeout(() => { list.scrollTop = list.scrollHeight; }, 0);
  return h('div', { class: 'chat-box' }, list, form);
}

// ---------- Галерея ----------
export async function galleryPage(root) {
  const items = await api('/gallery');
  const canUpload = app.me.role === 'specialist' || app.me.role === 'student';
  let filter = '';
  const grid = h('div', { class: 'gallery' });
  const students = app.me.role === 'specialist' ? await api('/students') : [];
  function draw() {
    const shown = items.filter((g) => !filter || (filter === 'image' || filter === 'video' ? g.kind === filter : String(g.student_id) === filter));
    fill(grid, shown.length ? shown.map((g) => h('button', { class: 'g-item', type: 'button', onclick: () => open(g) },
      g.kind === 'video'
        ? [g.poster
            ? h('img', { src: '/media/' + g.poster, alt: 'Видео', loading: 'lazy' })
            // Мұқабасы жоқ видеоның алғашқы кадры көбіне қара — 1-секундтағы кадрды көрсетеміз
            : h('video', { src: '/media/' + g.file + '#t=1', muted: true, preload: 'metadata', playsinline: true }),
          h('span', { class: 'play' }, icon('play'))]
        : h('img', { src: '/media/' + g.file, alt: 'Оқушы жұмысы', loading: 'lazy' }),
    )) : empty('Галереяда әзірге жұмыс жоқ.', 'image'));
  }
  function open(g) {
    const canDel = app.me.role === 'specialist' || g.uploaded_by === app.me.id;
    const m = modal('Галерея', h('div', { class: 'lightbox' },
      g.kind === 'video' ? h('video', { src: '/media/' + g.file, poster: g.poster ? '/media/' + g.poster : undefined, controls: true, autoplay: true, playsinline: true }) : h('img', { src: '/media/' + g.file, alt: 'Оқушы жұмысы' }),
      h('div', { class: 'row between' },
        h('span', { class: 'mut' }, when(g.created_at)),
        canDel && app.me.role !== 'parent' ? h('button', { class: 'btn ghost danger', type: 'button', onclick: async (e) => {
          if (!confirm('Бұл жұмысты галереядан өшіресіз бе?')) return;
          await busy(e.currentTarget, async () => { await api('/gallery/' + g.id, { method: 'DELETE' }); m.close(); toast('Өшірілді'); galleryPage(root); });
        } }, icon('trash'), 'Өшіру') : null)), { wide: true });
  }
  function upload() {
    const file = h('input', { type: 'file', name: 'file', accept: 'image/*,video/*', required: true, multiple: true });
    const title = input('title', '', { placeholder: 'Мысалы: «Менің жануарлар бағым»' });
    const st = app.me.role === 'specialist' ? select('student_id', [['', '— Оқушыны таңдаңыз —'], ...students.map((s) => [s.id, s.name + (s.grade ? ` (${s.grade})` : '')])], '') : null;
    const btn = h('button', { class: 'btn primary', type: 'submit' }, icon('upload'), 'Жүктеу');
    const prog = h('p', { class: 'mut' });
    const m = modal('Галереяға жұмыс қосу', h('form', { class: 'form', onsubmit: (e) => {
      e.preventDefault();
      busy(btn, async () => {
        const files = [...file.files];
        for (let i = 0; i < files.length; i++) {
          prog.textContent = `Жүктелуде: ${i + 1} / ${files.length}…`;
          const fd = new FormData();
          fd.append('title', title.value);
          if (st) fd.append('student_id', st.value);
          fd.append('file', files[i]);
          await api('/gallery', { body: fd });
        }
        m.close(); toast('Галереяға қосылды'); galleryPage(root);
      });
    } }, field('Фото немесе видео', file, 'JPG, PNG, WEBP, MP4, MOV. Бірнеше файлды бірден таңдауға болады.'), st ? field('Кімнің жұмысы?', st) : null, prog, btn));
  }
  const filters = h('div', { class: 'seg' },
    [['', 'Барлығы'], ['image', 'Фото'], ['video', 'Видео']].map(([v, t]) => h('button', { type: 'button', 'aria-pressed': v === filter ? 'true' : 'false', onclick: (e) => {
      filter = v; e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true'); draw();
    } }, t)));
  fill(root,
    pageHead('Галерея', null, canUpload ? h('button', { class: 'btn primary', type: 'button', onclick: upload }, icon('plus'), 'Жұмыс қосу') : null),
    h('p', { class: 'consent' }, icon('shield'), 'Ата-ананың рұқсатымен салынды'),
    h('div', { class: 'toolbar-row' }, filters, h('span', { class: 'mut' }, items.length + ' жұмыс')),
    grid);
  draw();
}

export function pageHead(title, sub, action, back) {
  return h('header', { class: 'page-head' },
    back ? h('a', { class: 'back', href: back }, icon('arrow-left'), 'Артқа') : null,
    h('div', { class: 'page-head-row' }, h('div', null, h('h1', { tabindex: '-1' }, title), sub ? h('p', { class: 'sub' }, sub) : null), action || null));
}

// ---------- ЖИ-көмекші ----------
const SUGGEST = {
  student: ['Менің күшті жақтарымды табуға көмектес', 'Маған қысқа мақсат қоюға көмектес', 'Көңіл күйім жоқ, не істеймін?', 'Тапсырманы түсінбедім'],
  parent: ['Баламның дербестігін үйде қалай дамытамын?', 'Баламен кешкі әңгімеге 5 сұрақ ұсын', 'Мамандармен кездесуге қандай сұрақ дайындаймын?'],
  social: ['Жеке қолдау жоспарының үлгісін құр', 'Ата-анамен кездесудің жоспарын жаз', 'Әлеуметтік бейімделуге 5 іс-шара ұсын'],
  psych: ['Өзін-өзі реттеуге 5 жаттығу ұсын', 'Эмоцияны тануға топтық сабақ жоспары', 'Бақылау парағының үлгісін жаса'],
  teacher: ['Қызығушылығына сай деңгейлік тапсырма құр', 'Сабақта жұптық жұмыстың 3 тәсілі', 'Қалыптастырушы бағалау критерийлері'],
};
let chat = null;
export function aiPanel(context = {}) {
  const key = app.me.role === 'specialist' ? app.me.sub : app.me.role;
  const history = [];
  const log = h('div', { class: 'ai-log', 'aria-live': 'polite' });
  const ta = h('textarea', { rows: 1, placeholder: 'Сұрағыңызды жазыңыз…', 'aria-label': 'ЖИ-көмекшіге сұрақ' });
  const send = h('button', { class: 'btn primary icon-only', type: 'submit', 'aria-label': 'Жіберу' }, icon('send'));
  function bubble(role, text) {
    const b = h('div', { class: 'ai-msg ' + role }, role === 'assistant' ? h('span', { class: 'ai-ava' }, icon('sparkle')) : null, h('div', { class: 'ai-text' }, text));
    log.append(b); log.scrollTop = log.scrollHeight; return b;
  }
  async function ask(text) {
    text = text.trim(); if (!text) return;
    bubble('user', text);
    history.push({ role: 'user', content: text });
    ta.value = '';
    const wait = bubble('assistant', h('span', { class: 'dots' }, h('i'), h('i'), h('i')));
    try {
      const r = await api('/ai', { body: { messages: history, studentId: context.studentId } });
      history.push({ role: 'assistant', content: r.answer });
      fill(wait.querySelector('.ai-text'), r.answer);
    } catch (e) {
      wait.classList.add('err');
      fill(wait.querySelector('.ai-text'), e.message);
      history.pop();
    }
    log.scrollTop = log.scrollHeight;
  }
  bubble('assistant', `Сәлем, ${app.me.name.split(' ')[0]}! Мен — Өрле ЖИ-көмекшісімін. ` + (key === 'student' ? 'Не туралы сөйлесеміз?' : 'Қалай көмектесе аламын?'));
  const sugg = h('div', { class: 'chips' }, (SUGGEST[key] || []).map((s) => h('button', { type: 'button', class: 'chip', onclick: () => ask(s) }, s)));
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(ta.value); } });
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; });
  return h('div', { class: 'ai-panel' }, log, sugg,
    h('form', { class: 'ai-form', onsubmit: (e) => { e.preventDefault(); ask(ta.value); } }, ta, send),
    h('p', { class: 'ai-note' }, 'ЖИ қателесуі мүмкін. Маңызды шешімді маманмен бірге қабылдаңыз.'));
}
export function openAI(context) {
  if (chat) chat.close();
  chat = modal('ЖИ-көмекші', aiPanel(context), { wide: true });
  chat.panel.classList.add('ai-modal');
}
export function aiPage(root, context) {
  fill(root, pageHead('ЖИ-көмекші', 'Сұрақ қойыңыз — көмекші сіздің рөліңізге сай жауап береді.'), h('section', { class: 'card ai-card' }, aiPanel(context)));
}

// ---------- Хаб: бір бөлімнің ішіндегі қойындылар (қосымшадағыдай сегмент) ----------
export function hub(root, { title, sub, base, tabs, active }) {
  const body = h('div', { class: 'hub-body' });
  fill(root,
    h('header', { class: 'hub-head' }, h('h1', { tabindex: '-1' }, title), sub ? h('p', { class: 'sub' }, sub) : null),
    tabs.length > 1 ? h('nav', { class: 'segtabs', 'aria-label': title }, tabs.map(([k, t, i]) => h('a', { href: `#/${base}/${k}`, 'aria-current': k === active ? 'page' : null }, icon(i), h('span', null, t)))) : null,
    body);
  return body;
}

// ---------- Алғаш кіргендерге: «Қалай бастаймын?» ----------
export function onboarding(role, steps) {
  const key = 'mk_onb_' + role;
  if (localStorage.getItem(key)) return null;
  const box = h('section', { class: 'onb' },
    h('div', { class: 'onb-head' }, h('b', null, icon('sparkle'), ' Қалай бастаймын?'),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Жабу', onclick: () => { localStorage.setItem(key, '1'); box.remove(); } }, icon('x'))),
    h('ol', null, steps.map(([t, href]) => h('li', null, h('a', { href }, t, icon('arrow-right'))))));
  return box;
}

// Үлкен бөлім карточкасы (Trello стиліндегі)
export function groupCard(href, ic, title, text, tone, badge) {
  return h('a', { class: 'gcard tone-' + tone, href },
    h('span', { class: 'gcard-ic' }, icon(ic)),
    h('span', { class: 'gcard-t' }, h('b', null, title), h('small', null, text)),
    badge ? h('span', { class: 'gcard-badge' }, badge) : icon('arrow-right', 'gcard-go'));
}
