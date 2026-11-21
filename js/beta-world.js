// Бета: экран в духе Apple TV. Лента постеров с фокусом в центре, одна белая кнопка,
// жанр меняет ленту, после остановки — жанровый предмет из props.js (те же сканы, что на основном экране).
import { browseSnap, poster, tileMetaLine, details, isAnime, animeReady } from './api.js?v=22';
import { ruTitles, ruCached } from './ru.js?v=3';
import { GENRES } from './chips.js?v=10';
import { props } from './props.js?v=2';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const face = GENRES.filter((g) => !g.animeOnly).slice(0, 10);
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const nameOf = (t) => ruCached(t.id) || t.ru || t.t || 'Без названия';
const GENRE_RU = { Action: 'боевик', Adventure: 'приключения', Animation: 'мультфильм', Comedy: 'комедия', Crime: 'криминал', Documentary: 'документальный', Drama: 'драма', Family: 'семейный', Fantasy: 'фэнтези', History: 'история', Horror: 'ужасы', Music: 'музыка', Musical: 'мюзикл', Mystery: 'детектив', Romance: 'мелодрама', 'Sci-Fi': 'фантастика', Sport: 'спорт', Thriller: 'триллер', War: 'военный', Western: 'вестерн', Biography: 'биография' };

let idleAll = null;
const idleList = () => (idleAll ||= Promise.all([fetch('data/idle.json?v=1').then((r) => r.json()), animeReady]).then(([a]) => a.filter((t) => t.i && !isAnime(t))).catch(() => []));

// пул под жанр: известное (голоса), с постером, сортировка по популярности, берём верх и мешаем
async function pool(genre) {
  const names = genre ? [].concat(face.find((g) => g.id === genre)?.q?.genres || []) : [];
  const { list } = await browseSnap({ mode: 'all', genreGroups: names.length ? [names] : [], sort: 'pop', votes: genre ? 8000 : 40000, rating: 6.3 }, 0, 260);
  return list.filter((t) => t.i);
}
const preload = (ts, ms) => Promise.race([
  Promise.all(ts.map((t) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = poster(t.i, 400); }))),
  new Promise((r) => setTimeout(r, ms)),
]);

export function mountBetaWorld(host) {
  let alive = true, genre = null, busy = false, items = [], at = 0, current = null, anim = null;
  host.innerHTML = `<header class="bw-bar">
      <a class="bw-back" href="" data-nav aria-label="На обычную рулетку"><span aria-hidden="true">‹</span> Кинорулетка</a>
      <span class="bw-tag">бета</span>
    </header>
    <section class="bw-stage" aria-live="polite">
      <div class="bw-reel"><div class="bw-track"></div></div>
      <div class="bw-info">
        <p class="bw-kicker"></p>
        <h1 class="bw-title">Что смотрим?</h1>
        <p class="bw-meta">Выбери жанр или просто крути</p>
        <p class="bw-desc" id="desc"></p>
      </div>
    </section>
    <div class="bw-dock">
      <div class="bw-genres" role="group" aria-label="Жанр"></div>
      <div class="bw-act">
        <button class="bw-go" type="button">Крутить</button>
        <a class="bw-open" href="" data-nav hidden>Карточка фильма</a>
      </div>
    </div>`;
  const $ = (s) => host.querySelector(s);
  const stage = $('.bw-stage'), reel = $('.bw-reel'), track = $('.bw-track');
  const title = $('.bw-title'), meta = $('.bw-meta'), kicker = $('.bw-kicker'), desc = $('.bw-desc');
  const go = $('.bw-go'), open = $('.bw-open'), genresBox = $('.bw-genres');
  genresBox.innerHTML = face.map((g) => `<button type="button" data-id="${g.id}" aria-pressed="false">${esc(g.label)}</button>`).join('');

  const cardHTML = (t) => `<div class="bw-card" data-id="${esc(t.id)}" data-t="${esc(nameOf(t))}"><div class="pf0"><img src="${poster(t.i, 400)}" alt="" loading="eager" decoding="async"></div></div>`;
  const step = () => { const c = track.firstElementChild; return c ? c.offsetWidth + parseFloat(getComputedStyle(track).columnGap || 0) : 0; };
  const xFor = (i) => reel.clientWidth / 2 - (i * step() + (track.firstElementChild?.offsetWidth || 0) / 2);
  const setX = (x) => { track.style.transform = `translate3d(${x}px,0,0)`; };
  const focus = (i) => {
    at = i;
    [...track.children].forEach((c, k) => { c.classList.toggle('c', k === i); c.classList.toggle('n', Math.abs(k - i) === 1); });
  };
  const render = (list, center) => {
    anim?.cancel(); items = list; track.innerHTML = list.map(cardHTML).join('');
    setX(xFor(center)); focus(center);
  };
  const clearProps = () => {
    host.querySelectorAll('.pp, .pp-blinds, .pp-strings').forEach((n) => n.remove());
    stage.dataset.pp = '';
    desc.classList.remove('tw'); delete desc.dataset.tw;
  };
  const idleInfo = () => {
    current = null; open.hidden = true; desc.textContent = '';
    kicker.textContent = genre ? face.find((g) => g.id === genre)?.label || '' : '';
    title.textContent = 'Что смотрим?';
    meta.textContent = genre ? 'Крути — выпадет что-то из этого жанра' : 'Выбери жанр или просто крути';
  };

  // покой: кураторская лента (основной сайт, data/idle.json), центр — в середине
  const idle = async () => {
    const list = genre ? shuffle((await pool(genre).catch(() => [])).slice(0, 60)) : shuffle(await idleList());
    if (!alive || !list.length) return;
    clearProps(); render(list.slice(0, 15), 7); idleInfo();
  };
  idle();

  const fill = (t) => {
    current = t;
    const gs = (t.g || []).map((g) => GENRE_RU[g]).filter(Boolean).slice(0, 3).join(', ');
    kicker.textContent = gs;
    title.textContent = nameOf(t);
    meta.textContent = tileMetaLine(t);
    open.href = `title/${t.id}`; open.hidden = false;
  };

  const spin = async () => {
    if (busy) return;
    busy = true; go.disabled = true; host.classList.add('is-spin');
    clearProps();
    const P = await pool(genre).catch(() => []);
    if (!alive) return;
    const fresh = P.filter((t) => t.id !== current?.id);
    if (!fresh.length) { meta.textContent = 'Под этот жанр ничего нет. Сними его.'; busy = false; go.disabled = false; host.classList.remove('is-spin'); return; }
    const top = fresh.slice(0, 160);
    const win = top[(Math.random() * top.length) | 0];
    const N = reduce() ? 4 : 26;
    const fillers = shuffle(fresh.filter((t) => t.id !== win.id)).slice(0, N + 3);
    const keep = items.slice(Math.max(0, at - 3), at + 4);
    const start = Math.min(3, at);
    const list = [...keep.slice(0, start + 1), ...fillers.slice(0, N), win, ...fillers.slice(N, N + 3)];
    const end = start + 1 + N;
    // русские названия и описание выпавшего тянем, пока лента крутится
    const det = details(win).catch(() => null);
    ruTitles([win.id]).catch(() => {});
    await preload([win, ...fillers.slice(N - 6)], 900);
    if (!alive) return;
    render(list, start);
    [...track.children].forEach((c) => c.classList.remove('c', 'n'));
    title.textContent = ' '; meta.textContent = ' '; kicker.textContent = ''; desc.textContent = ''; open.hidden = true;
    const x0 = xFor(start), x1 = xFor(end);
    const dur = reduce() ? 1 : 3800;
    anim = track.animate([
      { transform: `translate3d(${x0}px,0,0)`, easing: 'cubic-bezier(.55,0,1,.6)' },
      { transform: `translate3d(${x0 + (x1 - x0) * 0.1}px,0,0)`, offset: 0.16, easing: 'cubic-bezier(.12,.7,.18,1)' },
      { transform: `translate3d(${x1 - 4}px,0,0)`, offset: 0.95, easing: 'cubic-bezier(.3,0,.3,1)' },
      { transform: `translate3d(${x1}px,0,0)` },
    ], { duration: dur, fill: 'forwards' });
    try { await anim.finished; } catch { return; }
    if (!alive) return;
    setX(x1); anim.cancel(); anim = null;
    focus(end);
    host.classList.remove('is-spin');
    fill(win);
    const card = track.children[end];
    card.classList.add('poster'); // props.js берёт первый .poster в сцене — это карточка в фокусе
    // жанровый предмет на карточке в фокусе — после того как она выросла
    setTimeout(() => { if (alive && current === win) props(stage, win, { sel: genre ? [genre] : [] }); }, 240);
    const d = await det;
    if (!alive || current !== win) { busy = false; go.disabled = false; return; }
    if (d) {
      const nm = d.ru || ruCached(win.id);
      if (nm) { title.textContent = nm; card.dataset.t = nm; }
      const text = (d.plotRu || d.wiki || '').replace(/\s+/g, ' ').trim();
      desc.textContent = text.length > 260 ? text.slice(0, 250).replace(/\s+\S*$/, '') + '…' : text;
      if (stage.dataset.pp === 'noir') props(stage, win, { sel: genre ? [genre] : [], full: true });
    }
    busy = false; go.disabled = false;
  };

  host.addEventListener('click', (e) => {
    const g = e.target.closest('.bw-genres button');
    if (g) {
      if (busy) return;
      genre = genre === g.dataset.id ? null : g.dataset.id;
      genresBox.querySelectorAll('button').forEach((b) => { const on = b.dataset.id === genre; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      idle();
      return;
    }
    if (e.target.closest('.bw-go')) { spin(); return; }
    const card = e.target.closest('.bw-card');
    if (card && current && card.dataset.id === current.id && !busy) open.click();
  });
  const onResize = () => { if (!anim && items.length) setX(xFor(at)); };
  addEventListener('resize', onResize, { passive: true });

  return () => { alive = false; anim?.cancel(); removeEventListener('resize', onResize); clearProps(); };
}
