// Бета «КАССА»: табло сеансов с перекидными флажками (Solari) и билет из кассового автомата.
// DOM + CSS 3D, один цикл requestAnimationFrame на всё табло, анимируются только transform и opacity.
import { browseSnap, poster, details } from './api.js?v=22';
import { ruTitles, ruCached, kpCached } from './ru.js?v=3';
import { GENRES } from './chips.js?v=10';
import { findTrailer, ytSearch } from './trailer.js?v=12';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const reduceQ = matchMedia('(prefers-reduced-motion: reduce)');
const deskQ = matchMedia('(min-width: 900px)');
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const dd = (n) => String(n).padStart(2, '0');

// барабан символов: по алфавиту, как у настоящего табло; редкие символы — в конце
const DRUM = [...' АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ0123456789', ...'ЁABCDEFGHIJKLMNOPQRSTUVWXYZ.,:;-–!?\'"&·★/+()…%№'];
const at = (ch) => { let i = DRUM.indexOf(ch); if (i < 0) { DRUM.push(ch); i = DRUM.length - 1; } return i; };
const up = (s) => String(s || '').toUpperCase().replace(/[«»“”„]/g, '"').replace(/—/g, '–').replace(/\s+/g, ' ').trim();

const G7 = { Drama: 'ДРАМА', Comedy: 'КОМЕДИЯ', Crime: 'КРИМИН.', Horror: 'УЖАСЫ', Thriller: 'ТРИЛЛЕР', 'Sci-Fi': 'ФАНТАСТ', Adventure: 'ПРИКЛЮЧ', Animation: 'МУЛЬТ', Documentary: 'ДОКУМ.', Fantasy: 'ФЭНТЕЗИ', Romance: 'МЕЛОДР.', Mystery: 'ДЕТЕКТ.', Family: 'СЕМЕЙН.', History: 'ИСТОР.', Biography: 'БИОГР.', War: 'ВОЕННЫЙ', Western: 'ВЕСТЕРН', Music: 'МУЗЫКА', Musical: 'МЮЗИКЛ', Action: 'БОЕВИК', Sport: 'СПОРТ' };
const GRU = { Drama: 'драма', Comedy: 'комедия', Crime: 'криминал', Horror: 'ужасы', Thriller: 'триллер', 'Sci-Fi': 'фантастика', Adventure: 'приключения', Animation: 'мультфильм', Documentary: 'документальный', Fantasy: 'фэнтези', Romance: 'мелодрама', Mystery: 'детектив', Family: 'семейный', History: 'история', Biography: 'биография', War: 'военный', Western: 'вестерн', Music: 'музыка', Musical: 'мюзикл', Action: 'боевик', Sport: 'спорт' };
const face = GENRES.filter((g) => !g.animeOnly).slice(0, 10);
const KEYS = {
  mode: { plate: 'ЧТО', opts: [['all', 'ВСЁ'], ['movie', 'ФИЛЬМ'], ['series', 'СЕРИАЛ']] },
  genre: { plate: 'ЖАНР', opts: [[null, 'ЛЮБОЙ'], ...face.map((g) => [g.id, g.label.toUpperCase()])] },
  years: { plate: 'ГОДЫ', opts: [[null, 'ЛЮБЫЕ'], [[2020, 0], '2020-Е'], [[2010, 2019], '2010-Е'], [[2000, 2009], '2000-Е'], [[1990, 1999], '90-Е'], [[0, 1989], 'ДО 1990']] },
};
const MON = ['ЯНВАРЯ', 'ФЕВРАЛЯ', 'МАРТА', 'АПРЕЛЯ', 'МАЯ', 'ИЮНЯ', 'ИЮЛЯ', 'АВГУСТА', 'СЕНТЯБРЯ', 'ОКТЯБРЯ', 'НОЯБРЯ', 'ДЕКАБРЯ'];
const DAY = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];

const nameOf = (t) => ruCached(t.id) || t.ru || t.t || '';
const genreOf = (t, sel) => {
  const want = sel ? [].concat(face.find((g) => g.id === sel)?.q?.genres || []) : [];
  const g = (t.g || []).find((x) => want.includes(x)) || (t.g || []).find((x) => G7[x] && x !== 'Drama') || (t.g || []).find((x) => G7[x]);
  return g ? G7[g] : '';
};
// перенос по словам в n строк по w ячеек, лишнее — «…»
function wrap(text, w, n) {
  const words = up(text).split(' '); const lines = []; let cur = '';
  for (let wd of words) {
    while (wd.length > w) { if (cur) { lines.push(cur); cur = ''; } lines.push(wd.slice(0, w)); wd = wd.slice(w); }
    if (!cur) cur = wd; else if ((cur + ' ' + wd).length <= w) cur += ' ' + wd; else { lines.push(cur); cur = wd; }
  }
  if (cur) lines.push(cur);
  if (lines.length > n) { const last = lines[n - 1]; lines.length = n; lines[n - 1] = (last.length >= w ? last.slice(0, w - 1) : last) + '…'; }
  while (lines.length < n) lines.push('');
  return lines;
}
const fit = (s, w, right) => { s = up(s); if (s.length > w) s = s.slice(0, w - 1) + '…'; return right ? s.padStart(w) : s.padEnd(w); };
const slot = (min) => { const d = new Date(Date.now() + min * 60000); d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0); return d; };
const hhmm = (d) => `${dd(d.getHours())}:${dd(d.getMinutes())}`;

// ---------- флажок ----------
function cellHTML() { return '<span class="kf"><b class="kt"> </b><b class="kb"> </b><b class="kft"> </b><b class="kfb"> </b></span>'; }
function makeCell(el) { const [t, b, ft, fb] = el.children; return { el, t, b, ft, fb, ch: ' ', q: null, qi: 0, ts: 0, flip: null, bounce: 0 }; }

// расписание прохода по барабану: из текущего символа по порядку к цели ровно к моменту end
function plan(c, target, start, end, force) {
  const ti = at(target), ci = at(c.ch), L = DRUM.length;
  const span = Math.max(0, end - start);
  let dist = (ti - ci + L) % L;
  if (!dist && !force) { c.q = null; return; }
  let k = Math.max(1, Math.min(Math.round(span / 82), 60));
  if (!force && dist < k) k = dist;
  const chars = [];
  for (let s = k - 1; s >= 0; s--) chars.push(DRUM[(ti - s + L * 4) % L]);
  // темп: разгон 110 → 70, плато 70, торможение до 130
  const durs = chars.map((_, i) => (i < 3 ? 110 - i * 14 : i >= k - 3 ? 130 - (k - 1 - i) * 20 : 70));
  // не влезает — сжимаем темп; влезает с запасом — стартуем позже, чтобы встать ровно к end
  const sum = durs.reduce((a, b) => a + b, 0) || 1, sc = sum > span && span ? span / sum : 1;
  c.q = chars.map((ch, i) => ({ ch, d: Math.max(40, durs[i] * sc) }));
  c.qi = 0; c.ts = sc < 1 ? start : end - sum;
}

export function mountBetaWorld(host) {
  let alive = true, raf = 0, idleT = 0, state = 'idle', busy = false;
  const desk = deskQ.matches;
  const ROWS = desk ? 5 : 1;
  const COLS = desk ? { time: 5, film: 19, hall: 2, genre: 8 } : null;
  const f = { mode: 0, genre: 0, years: 0 };
  let pool = [], idlePool = [], idleI = 0, rowsData = [], current = null, next = null;
  const seen = new Set();
  const now = new Date();

  host.innerHTML = `<div class="ka">
    <header class="ka-bar"><a class="ka-back" href="" data-nav><span aria-hidden="true">‹</span> Кинорулетка</a><span class="ka-tag">бета · касса</span></header>
    <section class="ka-board" aria-label="Табло сеансов">
      <div class="ka-head"><span>СЕАНСЫ</span><span class="ka-date">${DAY[now.getDay()]} ${now.getDate()} ${MON[now.getMonth()]}</span>${desk ? '' : '<b class="ka-now" aria-hidden="true">СЕЙЧАС</b>'}</div>
      ${desk ? `<div class="ka-cols" aria-hidden="true"><span></span><span style="--n:${COLS.time}">ВРЕМЯ</span><span style="--n:${COLS.film}">ФИЛЬМ</span><span style="--n:${COLS.hall}">ЗАЛ</span><span style="--n:${COLS.genre}">ЖАНР</span></div>` : ''}
      <div class="ka-rows" aria-hidden="true"></div>
      <p class="sr ka-live" aria-live="polite"></p>
    </section>
    <div class="ka-floor">
      <div class="ka-lightbox" aria-hidden="true"><div class="ka-glass"><img alt=""></div></div>
      <div class="ka-info"><p class="ki-wh">Как это работает</p><p class="ki-d">Табло показывает ближайшие сеансы. Выбери на автомате, что смотрим, жанр и годы, и нажми «Выбрать сеанс»: табло перещёлкнется, автомат напечатает билет.</p></div>
      <div class="ka-machine">
        <div class="ka-keys">${Object.entries(KEYS).map(([k, v]) => `<div class="ka-key"><span class="ka-plate">${v.plate}</span><button type="button" data-k="${k}" aria-label="${v.plate}: ${v.opts[0][1]}">${v.opts[0][1]}</button></div>`).join('')}</div>
        <button class="ka-go" type="button"><span>ВЫБРАТЬ<br>СЕАНС</span></button>
        <div class="ka-slot"><i></i></div>
        <div class="ka-out"><div class="ka-ticket" hidden></div></div>
        <button class="ka-again" type="button" hidden>Другой сеанс</button>
      </div>
    </div>
    <div class="ka-sheet-bg" hidden></div>
    <aside class="ka-sheet" aria-hidden="true"><i class="ka-grab"></i><div class="ka-sheet-in"></div></aside>
  </div>`;
  const $ = (s) => host.querySelector(s);
  const root = $('.ka'), rowsBox = $('.ka-rows'), live = $('.ka-live');
  const go = $('.ka-go'), out = $('.ka-out'), ticket = $('.ka-ticket'), again = $('.ka-again');
  const lightbox = $('.ka-lightbox'), lbImg = $('.ka-lightbox img'), info = $('.ka-info');
  const sheet = $('.ka-sheet'), sheetBg = $('.ka-sheet-bg'), sheetIn = $('.ka-sheet-in');

  // ---------- табло ----------
  const rowCells = [];
  const plates = [];
  const lineW = desk ? COLS.time + COLS.film + COLS.hall + COLS.genre : 12;
  const nLines = desk ? ROWS : 3;
  rowsBox.innerHTML = Array.from({ length: nLines }, (_, r) => {
    const groups = desk ? [COLS.time, COLS.film, COLS.hall, COLS.genre] : [12];
    return `<div class="ka-row${!desk && r === 2 ? ' meta' : ''}">${desk ? '<span class="ka-st"><b>СЕЙЧАС</b></span>' : ''}${groups.map((n) => `<span class="ka-grp">${cellHTML().repeat(n)}</span>`).join('')}</div>`;
  }).join('');
  [...rowsBox.children].forEach((row) => { rowCells.push([...row.querySelectorAll('.kf')].map(makeCell)); plates.push(row.querySelector('.ka-st')); });
  const cells = rowCells.flat();

  const paintCell = (c, ch) => { c.ch = ch; c.t.textContent = c.b.textContent = c.ft.textContent = c.fb.textContent = ch; };
  const ease = { in: (p) => p * p, out: (p) => 1 - (1 - p) * (1 - p) };
  function loop(now) {
    raf = 0;
    let busyCells = 0;
    for (const c of cells) {
      if (c.bounce) { if (now >= c.bounce) { c.el.style.transform = ''; c.bounce = 0; } else busyCells++; }
      if (!c.q) continue;
      busyCells++;
      while (c.q) {
        const step = c.q[c.qi];
        if (now < c.ts) break;
        const p = (now - c.ts) / step.d;
        if (!c.flip) { c.flip = step.ch; c.t.textContent = step.ch; c.fb.textContent = step.ch; c.ft.textContent = c.ch; }
        if (p >= 1) {
          c.b.textContent = step.ch; c.ft.textContent = step.ch; c.ch = step.ch; c.flip = null;
          c.ft.style.transform = ''; c.fb.style.transform = '';
          c.ts += step.d; c.qi++;
          if (c.qi >= c.q.length) { c.q = null; c.el.style.transform = 'translateY(1px)'; c.bounce = now + 40; }
          continue;
        }
        if (p < 0.5) { c.ft.style.transform = `rotateX(${-90 * ease.in(p * 2)}deg)`; c.fb.style.transform = 'rotateX(90deg)'; }
        else { c.ft.style.transform = 'rotateX(-90deg)'; c.fb.style.transform = `rotateX(${90 * (1 - ease.out((p - 0.5) * 2))}deg)`; }
        break;
      }
    }
    if (busyCells && alive) raf = requestAnimationFrame(loop);
    else rowsBox.classList.remove('ka-spin');
  }
  const kick = () => { if (!raf && alive) raf = requestAnimationFrame(loop); };

  // показать набор строк; lines: массив строк по lineW; stop — момент остановки последнего столбца (мс от сейчас)
  function show(lines, { dur = 1600, force = false } = {}) {
    if (reduceQ.matches) {
      rowsBox.classList.add('ka-fade');
      setTimeout(() => { lines.forEach((ln, r) => rowCells[r].forEach((c, i) => { c.q = null; paintCell(c, ln[i] || ' '); })); rowsBox.classList.remove('ka-fade'); }, 150);
      return 300;
    }
    const t0 = performance.now();
    rowsBox.classList.add('ka-spin');
    lines.forEach((ln, r) => rowCells[r].forEach((c, i) => {
      const start = t0 + i * 14 + r * 30;
      const end = t0 + dur * (0.55 + 0.45 * (i / (lineW - 1))) + r * 60;
      plan(c, ln[i] || ' ', start, end, force);
    }));
    kick();
    return dur + nLines * 60;
  }

  // строки табло под фильм
  const mobileLines = (t) => { const [a, b] = wrap(nameOf(t), 12, 2); const y = t.y ? String(t.y) : ''; const g = genreOf(t, KEYS.genre.opts[f.genre][0]); return [a.padEnd(12), b.padEnd(12), fit(`${y}${y && g ? ' ' : ''}${g}`, 12)]; };
  const deskLine = (d) => fit(d.time, COLS.time) + fit(nameOf(d.t), COLS.film) + fit(String(d.hall), COLS.hall, true) + fit(genreOf(d.t, KEYS.genre.opts[f.genre][0]), COLS.genre);
  const hallOf = (t) => (hash(t.id) % 9) + 1;
  const linesFor = () => (desk ? rowsData.map(deskLine) : mobileLines(rowsData[0].t));

  // ---------- данные ----------
  function filt() {
    const g = KEYS.genre.opts[f.genre][0], y = KEYS.years.opts[f.years][0];
    const names = g ? [].concat(face.find((x) => x.id === g)?.q?.genres || []) : [];
    return { mode: KEYS.mode.opts[f.mode][0], genreGroups: names.length ? [names] : [], from: y ? y[0] : 0, to: y ? y[1] : 0 };
  }
  async function loadPool() {
    const { list } = await browseSnap({ ...filt(), sort: 'pop', votes: 6000, rating: 6.2 }, 0, 320);
    pool = list.filter((t) => t.i);
    return pool;
  }
  // следующий фильм выбираем заранее и тянем его русское название — прокрут стартует сразу
  function prepare() {
    const cand = pool.slice(0, 220).filter((t) => !seen.has(t.id) && t.id !== current?.id);
    const list = cand.length ? cand : pool;
    next = list.length ? list[(Math.random() * list.length) | 0] : null;
    if (next) ruTitles([next.id]).catch(() => {});
  }
  const names = (ts) => Promise.race([ruTitles(ts.map((t) => t.id)).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);

  // ---------- покой: живая афиша ----------
  function idleRows(start) {
    const base = slot(10);
    return Array.from({ length: ROWS }, (_, r) => {
      const t = idlePool[(start + r) % idlePool.length];
      return { t, time: hhmm(new Date(base.getTime() + r * 25 * 60000)), hall: hallOf(t) };
    });
  }
  function idleTick() {
    clearTimeout(idleT);
    if (!alive || state !== 'idle' || !idlePool.length) return;
    if (!document.hidden) {
      rowsData = idleRows(idleI); idleI = (idleI + (desk ? 1 : 1)) % idlePool.length;
      show(linesFor(), { dur: 1500 });
      live.textContent = '';
    }
    idleT = setTimeout(idleTick, 4000);
  }
  (async () => {
    show(desk ? [fit('', 5) + fit('КАССА ОТКРЫВАЕТСЯ', 19) + '  ' + fit('', 8), ...Array(ROWS - 1).fill(' '.repeat(lineW))] : ['КИНОРУЛЕТКА ', 'КАССА       ', 'ОТКРЫТА     '], { dur: 1200 });
    const { list } = await browseSnap({ mode: 'all', sort: 'pop', votes: 50000, rating: 7 }, 0, 400).catch(() => ({ list: [] }));
    if (!alive) return;
    idlePool = shuffle(list.filter((t) => t.i)).slice(0, 80);
    await names(idlePool.slice(0, 24));
    ruTitles(idlePool.slice(24).map((t) => t.id)).catch(() => {});
    if (!alive) return;
    setTimeout(idleTick, 600);
    loadPool().then(prepare).catch(() => {});
  })();

  // ---------- клавиши автомата ----------
  host.querySelectorAll('.ka-keys button').forEach((b) => b.addEventListener('click', () => {
    if (busy) return;
    const k = b.dataset.k, o = KEYS[k].opts;
    f[k] = (f[k] + 1) % o.length;
    b.textContent = o[f[k]][1];
    b.setAttribute('aria-label', `${KEYS[k].plate}: ${o[f[k]][1]}`);
    b.classList.toggle('on', f[k] !== 0);
    next = null;
    loadPool().then(prepare).catch(() => {});
  }));

  // ---------- билет ----------
  function ticketHTML(t) {
    const h = hash(t.id), d = slot(15);
    const hall = hallOf(t), row = (h >>> 4) % 14 + 1, seat = (h >>> 9) % 24 + 1;
    const ser = 'АБВГДЕЖИКЛМНПРСТ'[(h >>> 13) % 16] + 'БВГДЕЖИКЛМНПРСТУ'[(h >>> 17) % 16];
    const no = String(h % 10000000).padStart(7, '0');
    const date = `${dd(d.getDate())}.${dd(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
    const rot = ((h >>> 21) % 17) - 8;
    const r = t.r ? Number(t.r).toFixed(1) : '—';
    return `<div class="kt-stub"><span>КОНТРОЛЬ</span><b>${ser}</b><b>${no.slice(-4)}</b></div><i class="kt-perf"></i>
      <div class="kt-body"><div class="kt-band">КИНОРУЛЕТКА · БИЛЕТ</div>
        <div class="kt-ink"><h2 class="kt-title">${esc(nameOf(t))}</h2>
        <p class="kt-line">ЗАЛ ${hall} · РЯД ${row} · МЕСТО ${seat} · ${date} · ${hhmm(d)}</p>
        <p class="kt-no">${ser} № ${no}</p></div>
        <svg class="kt-stamp" viewBox="0 0 100 100" style="--r:${rot}deg" aria-label="Рейтинг ${r}"><circle cx="50" cy="50" r="46"/><circle cx="50" cy="50" r="38"/><text x="50" y="35" class="s">РЕЙТИНГ</text><text x="50" y="62" class="b">${r}</text><text x="50" y="78" class="s">IMDb</text></svg>
      </div>`;
  }
  function printTicket(t) {
    ticket.innerHTML = ticketHTML(t);
    ticket.hidden = false; ticket.className = 'ka-ticket';
    out.classList.add('has');
    if (reduceQ.matches) return;
    const e = 'cubic-bezier(.3,0,.2,1)';
    ticket.animate([
      { transform: 'translateY(-100%)', easing: e },
      { transform: 'translateY(-72%)', offset: 110 / 700 },
      { transform: 'translateY(-72%)', offset: 180 / 700, easing: e },
      { transform: 'translateY(-44%)', offset: 290 / 700 },
      { transform: 'translateY(-44%)', offset: 360 / 700, easing: e },
      { transform: 'translateY(-16%)', offset: 470 / 700 },
      { transform: 'translateY(-16%)', offset: 540 / 700, easing: e },
      { transform: 'translateY(0)' },
    ], { duration: 700, fill: 'backwards' });
  }
  async function tearTicket() {
    if (ticket.hidden) return;
    if (!reduceQ.matches) {
      const stub = ticket.querySelector('.kt-stub');
      ticket.classList.add('torn');
      stub?.animate([{ transform: 'none' }, { transform: 'translate(-6px, 4px) rotate(-3deg)', opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
      await ticket.querySelector('.kt-body').animate([{ transform: 'none' }, { transform: 'translateY(120%) rotate(6deg)', opacity: 0 }], { duration: 300, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).finished.catch(() => {});
    }
    ticket.hidden = true; ticket.innerHTML = ''; out.classList.remove('has');
  }

  // ---------- подробности: лайтбокс, описание, трейлер, где смотреть ----------
  const kp = (t, title) => { const id = kpCached(t.id); return id ? `https://www.kinopoisk.ru/${/tvSeries|tvMiniSeries/.test(t.k || '') ? 'series' : 'film'}/${id}/` : `https://www.kinopoisk.ru/index.php?kp_query=${encodeURIComponent(`${title} ${t.y || ''}`.trim())}`; };
  function infoHTML(t, d) {
    const title = d?.ru || nameOf(t);
    const q = encodeURIComponent(title);
    const meta = [t.y, (t.g || []).map((g) => GRU[g]).filter(Boolean).slice(0, 3).join(', '), t.r ? `★ ${Number(t.r).toFixed(1)}` : ''].filter(Boolean).join(' · ');
    const text = (d?.plotRu || d?.wiki || '').replace(/\s+/g, ' ').trim();
    return `<h3 class="ki-t">${esc(title)}</h3><p class="ki-m">${esc(meta)}</p>
      ${text ? `<p class="ki-d">${esc(text.length > 420 ? text.slice(0, 410).replace(/\s+\S*$/, '') + '…' : text)}</p>` : d === undefined ? '<p class="ki-d ki-wait">Загружаем описание…</p>' : ''}
      <div class="ki-a"><a class="ki-tr" href="${ytSearch({ ...t, ru: title })}" target="_blank" rel="noopener">Трейлер</a><a class="ki-card" href="title/${esc(t.id)}" data-nav>Карточка фильма</a></div>
      <p class="ki-wh">Где посмотреть</p>
      <div class="ki-w"><a href="${kp(t, title)}" target="_blank" rel="noopener">Кинопоиск</a><a href="https://okko.tv/search/${q}" target="_blank" rel="noopener">Okko</a><a href="https://www.ivi.ru/search/?q=${q}" target="_blank" rel="noopener">Иви</a><a href="https://www.justwatch.com/ru/%D0%BF%D0%BE%D0%B8%D1%81%D0%BA?q=${encodeURIComponent(t.t)}" target="_blank" rel="noopener">JustWatch</a><a href="https://www.imdb.com/title/${esc(t.id)}/" target="_blank" rel="noopener">IMDb</a></div>`;
  }
  const lightboxHTML = (t) => `<div class="ka-lightbox on"><div class="ka-glass"><img src="${poster(t.i, 600)}" alt=""></div></div>`;
  let det = null;
  function paintInfo(t) {
    const html = infoHTML(t, det === null ? undefined : det);
    if (desk) info.innerHTML = html;
    sheetIn.innerHTML = lightboxHTML(t) + `<div class="ka-info">${html}</div>`;
    findTrailer(t, 'ru').then((r) => r || findTrailer(t, 'en')).then((r) => {
      if (!r || current !== t) return;
      host.querySelectorAll('.ki-tr').forEach((a) => { a.href = `https://www.youtube.com/watch?v=${r.id}`; });
    }).catch(() => {});
  }
  function lightOn(t) {
    lbImg.src = poster(t.i, 600);
    lightbox.classList.add('on');
    if (reduceQ.matches) return;
    // люминесцентная лампа: два коротких мигания .3 и .6, потом ровный свет — 260 мс
    const S = 'steps(1, end)';
    lbImg.parentElement.animate([{ opacity: 0.08, easing: S }, { opacity: 0.3, offset: 40 / 260, easing: S }, { opacity: 0.08, offset: 80 / 260, easing: S }, { opacity: 0.6, offset: 120 / 260, easing: S }, { opacity: 0.12, offset: 160 / 260, easing: S }, { opacity: 1, offset: 200 / 260 }, { opacity: 1 }], { duration: 260, fill: 'backwards' });
  }
  const openSheet = () => { if (desk || !current) return; sheetBg.hidden = false; sheet.classList.add('open'); sheet.setAttribute('aria-hidden', 'false'); };
  const closeSheet = () => { sheet.classList.remove('open'); sheet.setAttribute('aria-hidden', 'true'); sheetBg.hidden = true; };

  // ---------- прокрут ----------
  async function spin() {
    if (busy) return;
    busy = true; state = 'spin'; clearTimeout(idleT);
    go.classList.add('down'); go.disabled = true; again.hidden = true; closeSheet();
    root.classList.remove('lit');
    lightbox.classList.remove('on');
    plates.forEach((p) => p?.classList.remove('on'));
    rowsBox.querySelectorAll('.ka-row').forEach((r) => r.classList.remove('dim'));
    $('.ka-now')?.classList.remove('on');
    const tear = tearTicket();
    if (!pool.length) await loadPool().catch(() => []);
    if (!next) prepare();
    const t = next;
    if (!alive) return;
    if (!t) { busy = false; state = 'idle'; go.classList.remove('down'); go.disabled = false; live.textContent = 'Под эти фильтры сеансов нет'; show(desk ? [fit('', 5) + fit('СЕАНСОВ НЕТ', 19) + ' '.repeat(10), ...Array(ROWS - 1).fill(' '.repeat(lineW))] : ['СЕАНСОВ НЕТ ', 'СМЕНИ       ', 'ФИЛЬТРЫ     ']); return; }
    seen.add(t.id); current = t; next = null; det = null;
    const others = shuffle(pool.filter((x) => x.id !== t.id)).slice(0, ROWS - 1);
    if (desk) await names(others).catch(() => {});
    await Promise.race([ruTitles([t.id]).catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
    if (!alive) return;
    const base = slot(15);
    rowsData = [t, ...others].map((x, r) => ({ t: x, time: hhmm(new Date(base.getTime() + r * 25 * 60000)), hall: hallOf(x) }));
    details(t).then((d) => { if (current === t) { det = d || false; if (d?.ru) { const tt = ticket.querySelector('.kt-title'); if (tt) tt.textContent = d.ru; } if (state === 'result') paintInfo(t); } }).catch(() => { det = false; });
    await tear;
    const ms = show(linesFor(), { dur: 2400, force: true });
    await new Promise((r) => setTimeout(r, ms + 200));
    if (!alive || current !== t) return;
    state = 'result';
    if (desk) { plates[0]?.classList.add('on'); rowsBox.querySelectorAll('.ka-row').forEach((r, i) => r.classList.toggle('dim', i > 0)); }
    else $('.ka-now')?.classList.add('on');
    live.textContent = `Сеанс: ${nameOf(t)}`;
    await new Promise((r) => setTimeout(r, 150));
    if (!alive) return;
    printTicket(t);
    root.classList.add('lit');
    if (desk) lightOn(t);
    paintInfo(t);
    go.classList.remove('down'); go.disabled = false; again.hidden = false;
    busy = false;
    prepare();
  }

  go.addEventListener('click', spin);
  again.addEventListener('click', spin);
  sheetBg.addEventListener('click', closeSheet);
  // жесты по билету: вверх — шторка (телефон), влево — оторвать корешок и взять другой сеанс
  let sx = 0, sy = 0, st = 0;
  out.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; st = 1; });
  out.addEventListener('pointerup', (e) => {
    if (!st) return; st = 0;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (dx < -60 && Math.abs(dy) < 50) { spin(); return; }
    if (dy < -30 || (Math.abs(dx) < 8 && Math.abs(dy) < 8)) openSheet();
  });
  let gy = 0;
  sheet.addEventListener('touchstart', (e) => { gy = e.touches[0].clientY; }, { passive: true });
  sheet.addEventListener('touchend', (e) => { if (e.changedTouches[0].clientY - gy > 70 && sheet.scrollTop <= 0) closeSheet(); }, { passive: true });
  $('.ka-grab').addEventListener('click', closeSheet);
  const onVis = () => { if (!document.hidden && state === 'idle') idleTick(); };
  document.addEventListener('visibilitychange', onVis);

  return () => { alive = false; cancelAnimationFrame(raf); clearTimeout(idleT); document.removeEventListener('visibilitychange', onVis); };
}
