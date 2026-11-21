// Жанровые предметы на экране результата (спека VFX-дизайнера): один предмет-герой на жанр + максимум одна деталь.
// Только настоящие фактуры (CC0/PD, см. ASSETS.txt), один свет сверху слева, у каждого предмета контактная и падающая тень.
// Движение — пружины, без fade-in. prefers-reduced-motion: предметы просто лежат на месте.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const desk = matchMedia('(min-width: 761px)');
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// пружина k180 d12 (m=1): x(t) от 1 к 0 с перелётом
const spring = (t, k = 180, d = 12) => { const w = Math.sqrt(k), z = d / (2 * w), wd = w * Math.sqrt(1 - z * z); return Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t)); };
// кадры WAAPI по пружине: f(x) → transform, x идёт 1 → 0
function springKF(f, ms = 800, n = 32, k, d) { return Array.from({ length: n + 1 }, (_, i) => ({ transform: f(i === n ? 0 : spring((i / n) * ms / 1000, k, d)), offset: i / n })); }
const play = (el, kf, o) => (reduce.matches || !el ? null : el.animate(kf, { fill: 'backwards', ...o }));

// жанр результата → предмет. Порядок = приоритет при нескольких жанрах.
const ORDER = ['western', 'horror', 'crime', 'war', 'noir', 'scifi', 'doc', 'romance', 'comedy', 'drama'];
const IMDB = { Western: 'western', Horror: 'horror', Crime: 'crime', War: 'war', Thriller: 'noir', Mystery: 'noir', 'Film-Noir': 'noir', 'Sci-Fi': 'scifi', Documentary: 'doc', Romance: 'romance', Comedy: 'comedy', Drama: 'drama' };
const SEL = { western: 'western', horror: 'horror', crime: 'crime', war: 'war', thriller: 'noir', mystery: 'noir', noir: 'noir', truecrime: 'crime', detective: 'crime', scifi: 'scifi', documentary: 'doc', romance: 'romance', comedy: 'comedy', drama: 'drama' };
export function propKind(t, sel = [], sub = {}) {
  if (!t || t.src === 'al' || String(t.id || '').startsWith('al')) return null;
  const own = new Set((t.g || []).map((g) => IMDB[g]).filter(Boolean));
  if (!own.size) return null;
  // выбранное пользователем (жанр или уточнение) — первым, если оно есть у тайтла
  const picked = [...Object.values(sub || {}), ...sel].map((x) => SEL[x]).filter(Boolean);
  for (const p of picked) if (own.has(p)) return p;
  return ORDER.find((k) => own.has(k)) || null;
}

let tick = 0, stringsJob = 0;
function clearJobs() { clearInterval(tick); tick = 0; clearTimeout(stringsJob); stringsJob = 0; }

export function props(result, t, { sel = [], sub = {}, full = false } = {}) {
  const pst = result.querySelector('.poster'), pf = pst?.querySelector('.pf0');
  if (!pst || !pf) return;
  const kind = pst.classList.contains('miss') ? null : propKind(t, sel, sub);
  result.dataset.pp = kind || '';
  const fresh = pst.dataset.ppId !== t.id || pst.dataset.pp !== (kind || '');
  if (fresh) {
    clearJobs();
    result.querySelectorAll('.pp, .pp-blinds, .pp-strings').forEach((n) => n.remove());
    pf.querySelectorAll('.pp-in').forEach((n) => n.remove());
    pst.className = pst.className.replace(/\bg-\S+/g, '').trim();
    pst.dataset.ppId = t.id; pst.dataset.pp = kind || '';
    if (kind) { pst.classList.add('g-' + kind); BUILD[kind]?.(result, pst, pf, t); }
  }
  if (kind === 'noir' && full) typewriter(result, t);
}

// ---------- тру-крайм / криминал: фото из дела, папка, скрепка, лента, нити ----------
function crime(result, pst, pf, t) {
  const yr = t.y || new Date().getFullYear();
  const no = String((parseInt(String(t.id).replace(/\D/g, ''), 10) || 417) % 9000 + 100).padStart(4, '0');
  pst.insertAdjacentHTML('afterbegin', `<div class="pp pp-under" aria-hidden="true"><div class="pp-folder"><i class="pp-tab"></i><div class="pp-label"><span>ДЕЛО № ${no} · ${yr}</span></div></div></div>`);
  pf.insertAdjacentHTML('beforeend', '<img class="pp-in pp-clip" src="img/props/clip.webp?v=1" alt="" aria-hidden="true">');
  const txt = 'НЕ ПЕРЕСЕКАТЬ · ПОЛИЦИЯ · '.repeat(6);
  pst.insertAdjacentHTML('beforeend', `<div class="pp pp-over" aria-hidden="true"><div class="pp-ptape a"><span>${txt}</span></div><div class="pp-ptape b"><span>${txt}</span></div></div>`);
  play(pf, springKF((x) => `translate(-50%, -50%) rotate(${-2 + 2 * x}deg) scale(${1 + 0.03 * x})`, 620), { duration: 620, delay: 180 });
  play(pst.querySelector('.pp-folder'), springKF((x) => `rotate(${3 - 4 * x}deg) translate(${-14 * x}px, ${10 * x}px)`, 600), { duration: 600, delay: 140 });
  play(pf.querySelector('.pp-clip'), springKF((x) => `translateY(${-26 * x}px) rotate(${-9 * x}deg)`, 420), { duration: 420, delay: 560 });
  pst.querySelectorAll('.pp-ptape').forEach((el, i) => {
    const a = getComputedStyle(el).getPropertyValue('--a').trim() || '-40deg';
    const r = (d) => `rotate(calc(${a} + ${d}deg))`;
    play(el, [
      { transform: `${r(0)} scaleX(0)`, easing: 'cubic-bezier(.2,.9,.25,1)' },
      { transform: `${r(0)} scaleX(1)`, offset: 0.58 },
      { transform: `${r(0.6)} scaleX(1)`, offset: 0.66 },
      { transform: `${r(-0.6)} scaleX(1)`, offset: 0.74, easing: 'cubic-bezier(.22,1,.36,1)' },
      { transform: `${r(0)} scaleX(1)` },
    ], { duration: 720, delay: 320 + i * 140 });
  });
  if (desk.matches) waitStrings(result, pf, Date.now());
}
// красные нити (только десктоп): от фото к 2–3 карточкам «Похожее», провис, булавки, прорисовка 500 мс
function waitStrings(result, pf, t0) {
  stringsJob = setTimeout(() => {
    const cards = [...result.querySelectorAll('.sim .stile:not(.sk) .tp')].slice(0, 3);
    if (cards.length < 2) { if (Date.now() - t0 < 8000 && pf.isConnected) waitStrings(result, pf, t0); return; }
    strings(result, pf, cards);
  }, Date.now() - t0 < 1150 ? 1150 : 400);
}
function strings(result, pf, cards) {
  const NS = 'http://www.w3.org/2000/svg';
  const box = document.createElement('div'); box.className = 'pp-strings'; box.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(NS, 'svg'); box.append(svg);
  const paths = cards.map(() => { const p = document.createElementNS(NS, 'path'); svg.append(p); return p; });
  const pins = [pf, ...cards].map(() => { const i = new Image(); i.src = 'img/props/pin.webp?v=1'; i.alt = ''; i.className = 'pp-pin'; box.append(i); return i; });
  result.append(box);
  const draw = () => {
    if (!box.isConnected) { removeEventListener('scroll', onS); removeEventListener('resize', onS); return; }
    const R = result.getBoundingClientRect(), P = pf.getBoundingClientRect();
    svg.setAttribute('width', R.width); svg.setAttribute('height', R.height); svg.setAttribute('viewBox', `0 0 ${R.width} ${R.height}`);
    const a = { x: P.right - R.left - 26, y: P.top - R.top + P.height * 0.3 };
    pins[0].style.transform = `translate(${a.x - 9}px, ${a.y - 9}px)`;
    cards.forEach((c, i) => {
      const C = c.getBoundingClientRect(), b = { x: C.left - R.left + C.width / 2, y: C.top - R.top + 12 };
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), sag = Math.min(140, len * 0.14);
      // цепная линия ≈ квадратичная кривая с провисом вниз
      paths[i].setAttribute('d', `M${a.x.toFixed(1)},${a.y.toFixed(1)} Q${(a.x + dx / 2).toFixed(1)},${(a.y + dy / 2 + sag).toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`);
      pins[i + 1].style.transform = `translate(${b.x - 9}px, ${b.y - 9}px)`;
    });
  };
  let raf = 0; const onS = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
  addEventListener('scroll', onS, { passive: true }); addEventListener('resize', onS, { passive: true });
  draw();
  paths.forEach((p, i) => {
    const L = p.getTotalLength(); p.style.strokeDasharray = `${L} ${L}`;
    play(p, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 500, delay: i * 90, easing: 'cubic-bezier(.33,1,.68,1)' });
  });
  pins.forEach((el, i) => play(el, [{ scale: 1.6, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 220, delay: i ? 380 + (i - 1) * 90 : 0, easing: 'cubic-bezier(.3,1.4,.6,1)' }));
}

// ---------- хоррор: экранная индикация VHS ----------
function horror(result, pst, pf) {
  const now = new Date(), ret = new Date(now.getTime() + 2 * 864e5);
  const date = `${MON[now.getMonth()]}.${now.getDate()} ${now.getFullYear()}`;
  const dd = (n) => String(n).padStart(2, '0');
  pst.insertAdjacentHTML('beforeend', `<div class="pp pp-over pp-vhs" aria-hidden="true"><b class="osd tl">PLAY ▶</b><b class="osd bl">${date}</b><b class="osd br">SP <span>0:00:13</span></b><i class="pp-track"></i><div class="pp-rent"><span>ПРОКАТ · ВЕРНУТЬ ДО ${dd(ret.getDate())}.${dd(ret.getMonth() + 1)}</span></div></div>`);
  const tc = pst.querySelector('.osd.br span'); let s = 13;
  tick = setInterval(() => { if (!tc.isConnected) { clearInterval(tick); return; } s++; tc.textContent = `${Math.floor(s / 3600)}:${dd(Math.floor(s / 60) % 60)}:${dd(s % 60)}`; }, 1000);
  play(pst.querySelector('.pp-track'), [{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-1800%)', opacity: 1 }], { duration: 380, delay: 120, easing: 'linear', fill: 'both' });
  play(pst.querySelector('.pp-rent'), springKF((x) => `rotate(${6 + 10 * x}deg) scale(${1 + 0.2 * x})`, 520), { duration: 520, delay: 420 });
}

// ---------- вестерн: объявление WANTED на гвозде ----------
function western(result, pst, pf, t) {
  const rew = t.r ? `${Number(t.r).toFixed(1)}★` : '500 $';
  pf.insertAdjacentHTML('afterbegin', '<b class="pp-in pp-wanted" aria-hidden="true">WANTED</b>');
  pf.insertAdjacentHTML('beforeend', `<b class="pp-in pp-reward" aria-hidden="true">НАГРАДА — ${esc(rew)}</b><img class="pp-in pp-nail" src="img/props/nail.webp?v=1" alt="" aria-hidden="true">`);
  play(pf, springKF((x) => `translate(-50%, -50%) rotate(${-1.5 + 8.5 * x}deg)`, 800, 40), { duration: 800, delay: 160 });
}

// ---------- нуар / триллер: тени жалюзи и печатная машинка ----------
function noir(result) {
  result.insertAdjacentHTML('afterbegin', '<div class="pp-blinds" aria-hidden="true"></div>');
}
function typewriter(result, t) {
  const d = result.querySelector('#desc');
  if (!d || d.dataset.tw === t.id) return;
  d.dataset.tw = t.id; d.classList.add('tw');
  const full = d.textContent, head = full.slice(0, 140), rest = full.slice(140);
  if (reduce.matches) { d.innerHTML = `${esc(full)}<i class="caret"></i>`; return; }
  const txt = document.createTextNode(''), caret = document.createElement('i'); caret.className = 'caret';
  d.textContent = ''; d.append(txt, caret);
  let i = 0;
  const step = () => {
    if (!d.isConnected) return;
    i++; txt.data = head.slice(0, i);
    if (i < head.length) setTimeout(step, 28); else txt.data = full;
  };
  setTimeout(step, 420);
  void rest;
}

// ---------- остальные жанры: по одному предмету ----------
function war(result, pst) {
  pst.insertAdjacentHTML('beforeend', '<div class="pp pp-over" aria-hidden="true"><b class="pp-stamp">СЕКРЕТНО</b></div>');
  play(pst.querySelector('.pp-stamp'), [{ transform: 'rotate(-9deg) scale(1.7)', opacity: 0 }, { transform: 'rotate(-9deg) scale(.96)', opacity: 1, offset: 0.55 }, { transform: 'rotate(-9deg) scale(1)', opacity: 1 }], { duration: 360, delay: 380, easing: 'cubic-bezier(.5,0,.75,0)' });
}
function scifi(result, pst) {
  pst.insertAdjacentHTML('beforeend', '<div class="pp pp-over" aria-hidden="true"><i class="pp-perf"></i></div>');
  play(pst.querySelector('.pp-perf'), springKF((x) => `translateY(${-110 * x}%)`, 640), { duration: 640, delay: 240 });
}
function doc(result, pst) {
  pst.insertAdjacentHTML('beforeend', '<div class="pp pp-over" aria-hidden="true"><div class="pp-mtape"><span>REEL 1/3</span></div></div>');
  play(pst.querySelector('.pp-mtape'), springKF((x) => `rotate(${-5 - 6 * x}deg) translateY(${-18 * x}px) scale(${1 + 0.06 * x})`, 480), { duration: 480, delay: 360 });
}
function romance(result, pst, pf, t) {
  const cap = [result.querySelector('.poster')?.dataset.t || t.ru || t.t, t.y].filter(Boolean).join(', ');
  pf.insertAdjacentHTML('beforeend', `<b class="pp-in pp-cap" aria-hidden="true">${esc(cap)}</b>`);
  play(pf, springKF((x) => `translate(-50%, -50%) rotate(${2.5 - 7 * x}deg) translateY(${16 * x}px)`, 640), { duration: 640, delay: 180 });
}
function comedy(result, pst) {
  pst.insertAdjacentHTML('beforeend', '<div class="pp pp-over" aria-hidden="true"><img class="pp-ticket" src="img/props/ticket.webp?v=1" alt=""></div>');
  play(pst.querySelector('.pp-ticket'), springKF((x) => `rotate(${7 + 14 * x}deg) translate(${30 * x}px, ${60 * x}px)`, 560), { duration: 560, delay: 380 });
}
function drama(result, pst) {
  pst.insertAdjacentHTML('beforeend', '<div class="pp pp-over" aria-hidden="true"><img class="pp-clapper" src="img/props/clapper.webp?v=1" alt=""></div>');
  play(pst.querySelector('.pp-clapper'), springKF((x) => `rotate(${-7 - 12 * x}deg) translate(${-20 * x}px, ${50 * x}px)`, 560), { duration: 560, delay: 380 });
}
const BUILD = { crime, horror, western, noir, war, scifi, doc, romance, comedy, drama };
