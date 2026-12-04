/* =====================================================================
   portogallo.design — app.js (versione 2)
   Novità: indirizzo per ogni progetto (#vaso-c), tasto "indietro" del
   browser, preloader col caricamento reale, logo che atterra, segnalibri
   che scendono, lente sui puntini, card che si espandono nel progetto,
   foto che si aprono allo scroll con parallasse.
   ===================================================================== */

let MODE = 'home';
let LAST_SECTION = null;
let CURRENT_KEY = null;
let BOOTING = true;
let pendingOrigin = null;

const tabsBox = document.getElementById('tabs');
const tabs = document.querySelectorAll('.vtab');
const gallery = document.getElementById('gallery');
const homeBtn = document.getElementById('homeBtn');
const contactTab = document.getElementById('contactTab');

const overlay = document.getElementById('overlay');
const overlayScroll = document.getElementById('overlayScroll');
const closeOverlayBtn = document.getElementById('closeOverlay');
const projectSheet = document.getElementById('projectSheet');
const contactSheet = document.getElementById('contactSheet');
const privacySheet = document.getElementById('privacySheet');
const sheetMedia = document.getElementById('sheetMedia');
const sheetTitle = document.getElementById('sheetTitle');
const sheetDesc  = document.getElementById('sheetDesc');
const year = document.getElementById('year'); if (year) year.textContent = new Date().getFullYear();
const preloader = document.getElementById('preloader');
const dotLens = document.getElementById('dotLens');

const bzTop = document.getElementById('bzTop');
const bzLeft = document.getElementById('bzLeft');
const bzRight = document.getElementById('bzRight');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canVT = !!document.startViewTransition && !reduceMotion;
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- Indirizzi: ogni progetto ha il suo #nome ---------- */
const SECTIONS = ['architettura', 'artigianato', 'grafica', 'bimai', 'wedding'];
function slugify(t){
  return String(t).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
const SLUG_TO_KEY = {};
const KEY_TO_SLUG = {};
Object.entries(window.PROJECTS_KEYED || {}).forEach(([k, p]) => {
  const slug = slugify(p.title || k);
  SLUG_TO_KEY[slug] = k;
  KEY_TO_SLUG[k] = slug;
  p._key = k;
});

function cardFor(key){ return gallery.querySelector(`.card[data-key="${key}"]`); }
function isShown(el){ return !!el && getComputedStyle(el).display !== 'none'; }

/* ---------- Overlay titolo/meta sulle card ---------- */
function injectCardOverlays(){
  gallery.querySelectorAll('.card').forEach(card => {
    const proj = window.PROJECTS_KEYED ? window.PROJECTS_KEYED[card.dataset.key] : null;
    if (!proj) return;
    let mask = card.querySelector('.mask');
    if (!mask){
      mask = document.createElement('div');
      mask.className = 'mask';
      card.appendChild(mask);
    }
    const meta = proj.meta || card.getAttribute('data-meta') || '';
    mask.innerHTML = `
      <div class="txt">
        <div class="title">${proj.title || ''}</div>
        ${meta ? `<div class="meta">${meta}</div>` : ``}
      </div>`;
  });
}

/* ---------- Puntini di scorrimento ---------- */
const scrollDots = document.getElementById('scrollDots');
const DOTS = 24;
let currentDot = 0;
function buildDots(){
  if (!scrollDots) return;
  scrollDots.innerHTML = '';
  currentDot = 0;
  for (let i = 0; i < DOTS; i++){
    const li = document.createElement('li');
    if (i === currentDot) li.classList.add('active');
    scrollDots.appendChild(li);
  }
}
function setDotByProgress(progress){
  if (!scrollDots || !scrollDots.children.length) return;
  const idx = Math.max(0, Math.min(DOTS - 1, Math.round(progress * (DOTS - 1))));
  if (idx === currentDot) return;
  scrollDots.children[currentDot].classList.remove('active');
  scrollDots.children[idx].classList.add('active');
  currentDot = idx;
}
buildDots();

/* ---------- Stati della pagina ---------- */
function hideOverlay(){ overlay.classList.add('hidden'); overlay.setAttribute('aria-hidden', 'true'); }
function showOverlay(){ overlay.classList.remove('hidden'); overlay.setAttribute('aria-hidden', 'false'); }

function setMode(newMode, instant){
  MODE = newMode;
  document.body.classList.remove('mode-home', 'mode-section', 'mode-project', 'mode-contact', 'mode-privacy');
  if (privacySheet) privacySheet.classList.toggle('hidden', MODE !== 'privacy');
  document.body.classList.add('mode-' + MODE);

  if (MODE === 'home'){
    tabsBox.classList.remove('compact');
    tabs.forEach(t => t.classList.remove('active'));
    hideOverlay();
    filterCards(null, instant);
  } else if (MODE === 'section'){
    tabsBox.classList.add('compact');
    projectSheet.classList.add('hidden');
    contactSheet.classList.add('hidden');
    hideOverlay();
  } else if (MODE === 'project'){
    if (typeof Ink !== 'undefined') Ink.clear();
    tabs.forEach(x => x.classList.remove('active'));
    tabsBox.classList.add('compact');
    showOverlay();
    projectSheet.classList.remove('hidden'); contactSheet.classList.add('hidden');
    buildDots();
    overlayScroll.scrollTop = 0;
  } else if (MODE === 'privacy'){
    if (typeof Ink !== 'undefined') Ink.clear();
    tabs.forEach(x => x.classList.remove('active'));
    tabsBox.classList.add('compact');
    showOverlay();
    projectSheet.classList.add('hidden'); contactSheet.classList.add('hidden');
    buildDots();
    overlayScroll.scrollTop = 0;
  } else if (MODE === 'contact'){
    if (typeof Ink !== 'undefined') Ink.clear();
    tabsBox.classList.add('compact');
    showOverlay();
    contactSheet.classList.remove('hidden'); projectSheet.classList.add('hidden');
    buildDots();
    overlayScroll.scrollTop = 0;
  }
}

/* ---------- Filtro categorie ---------- */
function cardCats(card){
  const proj = window.PROJECTS_KEYED ? window.PROJECTS_KEYED[card.dataset.key] : null;
  if (Array.isArray(proj?.cats) && proj.cats.length) return proj.cats.map(c => String(c).toLowerCase());
  return (card.getAttribute('data-cats') || '').split(/\s+/).filter(Boolean).map(c => c.toLowerCase());
}

function filterCards(cat, instant){
  const wanted = (cat || '').toLowerCase();
  gallery.querySelectorAll('.card').forEach(card => {
    const visible = !wanted || cardCats(card).includes(wanted);
    if (instant){
      card.classList.remove('hide', 'show');
      card.style.display = visible ? '' : 'none';
      return;
    }
    // browser senza View Transitions: animazione semplice
    if (visible){
      card.classList.remove('hide');
      card.style.display = '';
      card.classList.add('show');
      setTimeout(() => card.classList.remove('show'), 260);
    } else {
      card.classList.add('hide');
      setTimeout(() => { card.style.display = 'none'; }, 200);
    }
  });
}

/* ---------- Apertura scheda progetto ---------- */
const pvBox = document.getElementById('pv');
const sheetOld = projectSheet.querySelector('.sheet');
const CAT_LABEL = { architettura: 'Architettura', artigianato: 'Artigianato', grafica: 'Grafica', bimai: 'BIM + AI', wedding: 'Wedding' };
let pvItems = [];      // immagini della galleria (per impaginazione e lightbox)
let pvToken = 0;
const pad2 = n => String(n).padStart(2, '0');
const escHTML = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// la foto "principale" della scheda (quella in cui si espande la card)
function getHero(){
  if (pvBox && pvBox.style.display !== 'none'){ const h = document.getElementById('pvHero'); if (h) return h; }
  return sheetMedia.querySelector('img');
}

/* Legge la descrizione: le prime righe in grassetto diventano
   sottotitolo e crediti, il resto diventa paragrafi veri. */
function parseDesc(html){
  let s = String(html || '').replace(/\r/g, '');
  s = s.replace(/<br\s*\/?>\s*<br\s*\/?>/gi, '\n\n').replace(/<br\s*\/?>/gi, '\n');
  const intro = [];
  const re = /^\s*<strong>([\s\S]*?)<\/strong>[ \t]*(?:\n|$)/;
  let m;
  while (intro.length < 3 && (m = s.match(re))){
    intro.push(m[1].replace(/\s*\n\s*/g, ' ').trim());
    s = s.slice(m[0].length);
    if (/^[ \t]*\n/.test(s)) break;
  }
  let type = '', credits = [];
  intro.forEach((line, i) => {
    const cm = line.match(/^realizzat[oa]\s+(e\s+pubblicat[oa]\s+)?con\s+(.+)$/i);
    if (cm){ credits.push(cm[2].replace(/,\s*in collaborazione per\s*/i, ' — per ') + (cm[1] ? ' (progetto pubblicato)' : '')); return; }
    if (i === 0){ const parts = line.split(/\s+[-–—]\s+/); type = parts.length > 1 ? parts.slice(1).join(' — ') : line; }
  });
  const paras = s.trim() ? s.trim().split(/\n\s*\n/).map(p => p.trim().replace(/\n/g, '<br>')).filter(Boolean) : [];
  return { type, credits, paras };
}

function nextProject(key){
  const order = Array.from(gallery.querySelectorAll('.card:not([data-draft])'))
    .map(c => c.dataset.key).filter(k => k !== 'i' && window.PROJECTS_KEYED[k]);
  const i = order.indexOf(key);
  return window.PROJECTS_KEYED[order[(i + 1) % order.length]];
}

function renderPV(project){
  const info = parseDesc(project.desc);
  const imgs = Array.isArray(project.images) ? project.images : [];
  const title = escHTML(project.title || 'Progetto');
  const cats = (project.cats || []).map(c => CAT_LABEL[String(c).toLowerCase()]).filter(Boolean);
  const [place, yr] = String(project.meta || '').split('·').map(s => s.trim());
  const facts = [];
  if (place) facts.push(['Luogo', escHTML(place)]);
  if (yr) facts.push(['Anno', escHTML(yr)]);
  if (cats.length) facts.push(['Disciplina', cats.join(', ')]);
  if (info.credits.length) facts.push(['Con', info.credits.join('<br>')]);
  if (Array.isArray(project.awards) && project.awards.length) facts.push(['Riconoscimenti', project.awards.map(escHTML).join('<br>')]);
  if (imgs.length) facts.push(['Immagini', String(imgs.length)]);
  const next = nextProject(project._key);
  const nextSlug = next ? KEY_TO_SLUG[next._key] : '';
  const nextThumb = next ? (cardFor(next._key)?.querySelector('img')?.getAttribute('src') || next.images?.[0] || '') : '';

  pvBox.innerHTML = `
    <section class="pv-open">
      ${imgs[0] ? `<figure class="pv-hero" data-n="0" tabindex="0" role="button" aria-label="Ingrandisci immagine 1">
        <img id="pvHero" src="${imgs[0]}" alt="${title} — immagine 1" decoding="async">
      </figure>` : ''}
      <header class="pv-head">
        ${cats.length ? `<p class="pv-kicker">${cats.join(' · ')}</p>` : ''}
        <h2 class="pv-title">${title}</h2>
        ${info.type ? `<p class="pv-sub">${info.type}</p>` : ''}
        <dl class="pv-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        ${imgs.length > 1 || info.paras.length ? `<p class="pv-scroll">Scorri <span aria-hidden="true">↓</span></p>` : ''}
      </header>
    </section>
    ${info.paras.length ? `
    <section class="pv-text">
      <div class="pv-sechead"><span>Il progetto</span><span>${escHTML([place, yr].filter(Boolean).join(' · '))}</span></div>
      <div class="pv-body">${info.paras.map((p, i) => `<p${i === 0 ? ' class="pv-lead"' : ''}>${p}</p>`).join('')}</div>
    </section>` : ''}
    ${imgs.length > 1 ? `
    <section class="pv-gal">
      <div class="pv-sechead"><span>Galleria</span><span>${window.matchMedia('(hover: hover)').matches ? 'Clic per ingrandire' : 'Tocca per ingrandire'}</span></div>
      <div class="pv-rows" id="pvRows"></div>
    </section>` : ''}
    <aside class="pv-cta">
      <p>Hai un progetto in mente?</p>
      <a href="${urlFor('contatti')}" data-go="contatti">Parliamone <span aria-hidden="true">→</span></a>
    </aside>
    ${next ? `
    <nav class="pv-next">
      <a class="pv-back" href="${urlFor(LAST_SECTION || '')}" data-act="back"><span aria-hidden="true">←</span> Torna ai progetti</a>
      <a class="pv-nextlink" href="${urlFor(nextSlug)}" data-act="next" data-slug="${nextSlug}">
        <span class="pv-nextlbl">Progetto successivo</span>
        <span class="pv-nextttl">${escHTML(next.title)} <span aria-hidden="true">→</span></span>
        ${nextThumb ? `<img src="${nextThumb}" alt="">` : ''}
      </a>
    </nav>` : ''}`;

  // galleria: aspetta le proporzioni delle foto, poi impagina in righe ordinate
  const rowsBox = document.getElementById('pvRows');
  pvItems = [];
  if (!rowsBox) return;
  rowsBox.style.minHeight = '60vh';
  const token = ++pvToken;
  pvItems = imgs.slice(1).map((src, i) => {
    const im = new Image();
    im.decoding = 'async';
    im.alt = `${project.title || ''} — immagine ${i + 2}`;
    im.src = src;
    return { src, img: im, r: 1, n: i + 1 };
  });
  const ready = pvItems.map(it => new Promise(res => {
    if (it.img.complete && it.img.naturalWidth) return res();
    it.img.addEventListener('load', res, { once: true });
    it.img.addEventListener('error', res, { once: true });
  }));
  Promise.race([Promise.all(ready), wait(4000)]).then(() => {
    if (token !== pvToken) return;
    pvItems.forEach(it => { if (it.img.naturalWidth) it.r = it.img.naturalWidth / it.img.naturalHeight; });
    layoutRows(rowsBox, false);
    observeReveals();
  });
}

/* Impaginazione a righe "giustificate": nessuna foto tagliata,
   tutte le foto di una riga alla stessa altezza, bordi allineati. */
function layoutRows(box, keepRevealed){
  const W = box.clientWidth;
  if (!W || !pvItems.length) return;
  const mobile = W < 700;
  const maxPer = mobile ? 2 : 4;
  const gap = mobile ? 8 : 14;
  const target = mobile ? W * 1.05 : Math.min(W * 0.42, window.innerHeight * 0.78);
  const rowH = items => (W - gap * (items.length - 1)) / items.reduce((a, it) => a + it.r, 0);
  // sceglie la divisione in righe più equilibrata (righe vicine all'altezza ideale)
  const cost = items => {
    const h = rowH(items);
    const d = (h - target) / target;
    return d * d * (h > target ? 1.8 : 1) + (h > target * 1.35 ? 6 : 0);
  };
  const n = pvItems.length;
  const best = [0], cut = [0];
  for (let i = 1; i <= n; i++){
    best[i] = Infinity;
    for (let k = 1; k <= Math.min(maxPer, i); k++){
      const c = best[i - k] + cost(pvItems.slice(i - k, i));
      if (c < best[i]){ best[i] = c; cut[i] = i - k; }
    }
  }
  const rows = [];
  for (let i = n; i > 0; i = cut[i]){
    const items = pvItems.slice(cut[i], i);
    const h = rowH(items);
    // se una riga resterebbe enorme (es. una sola foto verticale) la centro
    rows.unshift(h > target * 1.35 ? { items, h: target, center: true } : { items, h });
  }
  box.innerHTML = '';
  box.style.minHeight = '';
  rows.forEach(r => {
    const div = document.createElement('div');
    div.className = 'pv-row' + (r.center ? ' center' : '');
    div.style.gap = gap + 'px';
    div.style.marginBottom = gap + 'px';
    r.items.forEach(it => {
      const f = document.createElement('figure');
      f.className = 'pv-fig';
      f.dataset.n = it.n;
      f.tabIndex = 0;
      f.setAttribute('role', 'button');
      f.setAttribute('aria-label', 'Ingrandisci immagine ' + (it.n + 1));
      f.style.aspectRatio = String(it.r);
      if (r.center){ f.style.flex = 'none'; f.style.width = (it.r * r.h) + 'px'; }
      else f.style.flexGrow = String(it.r);
      if (!reduceMotion){
        f.classList.add('reveal', 'parallax');
        if (keepRevealed) f.classList.add('in');
      }
      f.appendChild(it.img);
      div.appendChild(f);
    });
    box.appendChild(div);
  });
}

let pvResizeT = 0;
window.addEventListener('resize', () => {
  clearTimeout(pvResizeT);
  pvResizeT = setTimeout(() => {
    const box = document.getElementById('pvRows');
    if (MODE === 'project' && box && pvItems.length) layoutRows(box, true);
  }, 180);
});

// clic dentro la scheda: foto → lightbox, link in fondo → navigazione
if (pvBox){
  const openFig = fig => {
    const n = Number(fig.dataset.n || 0);
    const hero = document.getElementById('pvHero');
    const list = [{ src: hero ? hero.src : '', img: hero, alt: hero ? hero.alt : '' }]
      .concat(pvItems.map(it => ({ src: it.src, img: it.img, alt: it.img.alt })));
    Lightbox.open(list, n);
  };
  pvBox.addEventListener('click', e => {
    if (e.target.closest('a[data-go]')) return;
    const a = e.target.closest('a[data-act]');
    if (a){
      e.preventDefault();
      if (a.dataset.act === 'back') stepBack();
      else { pendingOrigin = a; go(a.dataset.slug); }
      return;
    }
    const fig = e.target.closest('.pv-fig, .pv-hero');
    if (fig) openFig(fig);
  });
  pvBox.addEventListener('keydown', e => {
    const fig = e.target.closest('.pv-fig, .pv-hero');
    if (fig && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); openFig(fig); }
  });
}

function openProjectDOM(project){
  const isInline = !!project.inlineText;
  const isAbout = Array.isArray(project.cats) && project.cats.some(c => c.toLowerCase() === 'about');
  document.body.classList.toggle('project-about', isAbout);
  projectSheet.classList.toggle('inline', isInline);

  sheetTitle.textContent = project.title || 'Progetto';
  sheetDesc.innerHTML = '';
  sheetMedia.innerHTML = '';
  CURRENT_KEY = project._key || null;
  document.title = (project.title ? project.title + ' — ' : '') + 'portogallo.design';

  if (!isInline && pvBox){
    // nuova scheda editoriale
    sheetOld.style.display = 'none';
    pvBox.style.display = '';
    renderPV(project);
    setMode('project');
    observeReveals();
    return;
  }

  // "About me": foto e testi alternati (layout dedicato)
  if (pvBox){ pvBox.style.display = 'none'; pvBox.innerHTML = ''; pvItems = []; }
  sheetOld.style.display = '';
  const imgs  = Array.isArray(project.images) ? project.images : [];
  const texts = Array.isArray(project.texts)  ? project.texts  : [];
  imgs.forEach((src, i) => {
    const fig = document.createElement('figure');
    const im = new Image();
    im.decoding = 'async';
    im.loading = i < 2 ? 'eager' : 'lazy';
    im.alt = `${project.title || ''} — immagine ${i + 1}`;
    im.src = src;
    fig.appendChild(im);
    if (i > 0 && !reduceMotion) fig.classList.add('reveal', 'parallax');
    sheetMedia.appendChild(fig);
    const t = texts[i];
    if (t && String(t).trim()){
      const block = document.createElement('div');
      block.className = 'img-text';
      block.innerHTML = t;
      sheetMedia.appendChild(block);
    }
  });
  // in fondo ad About me: esperienza, premi e pubblicazioni
  if (isAbout){
    const row = (year, type, title, detail, slug) => {
      const inner = `<span class="aw-year">${escHTML(year || '')}</span>
        <span class="aw-main">${type ? `<span class="aw-type">${escHTML(type)}</span>` : ''}
        <span class="aw-title">${escHTML(title || '')}</span>
        ${detail ? `<span class="aw-detail">${escHTML(detail)}</span>` : ''}</span>
        ${slug ? '<span class="aw-go" aria-hidden="true">→</span>' : ''}`;
      return slug
        ? `<li><a class="aw-row" href="${urlFor(slug)}" data-go="${slug}">${inner}</a></li>`
        : `<li><div class="aw-row">${inner}</div></li>`;
    };
    const block = (label, items) => items.length ? `
      <section class="awards">
        <div class="pv-sechead"><span>${label}</span><span></span></div>
        <ul class="awards-list">${items.join('')}</ul>
      </section>` : '';
    const rec = Array.isArray(window.RICONOSCIMENTI) ? window.RICONOSCIMENTI : [];
    const slugOf = r => r.progetto && KEY_TO_SLUG[r.progetto];
    const wrap = document.createElement('div');
    wrap.className = 'about-cv';
    wrap.innerHTML =
      block('Esperienza', (window.ESPERIENZE || []).map(e => row(e.periodo, e.studio, e.ruolo, e.dettaglio))) +
      block('Premi e riconoscimenti', rec.filter(r => r.tipo !== 'Pubblicazione').map(r => row(r.anno, '', r.titolo, r.dettaglio, slugOf(r)))) +
      block('Pubblicazioni', rec.filter(r => r.tipo === 'Pubblicazione').map(r => row(r.anno, '', r.titolo, r.dettaglio, slugOf(r))));
    sheetMedia.appendChild(wrap);
  }

  setMode('project');
  observeReveals();
}

/* ---------- Lightbox: foto a tutto schermo, frecce, swipe ---------- */
const Lightbox = (function(){
  let el = null, imgEl, countEl, list = [], idx = 0, isOpen = false;
  function build(){
    el = document.createElement('div');
    el.className = 'lb';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Immagine ingrandita');
    el.innerHTML = `
      <button class="lb-btn lb-close" aria-label="Chiudi">✕</button>
      <button class="lb-btn lb-prev" aria-label="Immagine precedente">←</button>
      <img class="lb-img" alt="">
      <button class="lb-btn lb-next" aria-label="Immagine successiva">→</button>
      <div class="lb-count"></div>`;
    document.body.appendChild(el);
    imgEl = el.querySelector('.lb-img');
    countEl = el.querySelector('.lb-count');
    el.querySelector('.lb-close').addEventListener('click', () => close());
    el.querySelector('.lb-prev').addEventListener('click', () => show(idx - 1, -1));
    el.querySelector('.lb-next').addEventListener('click', () => show(idx + 1, 1));
    el.addEventListener('click', e => { if (e.target === el) close(); });
    let sx = 0, sy = 0;
    el.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', e => {
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dy) < 60) show(idx + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
      else if (dy > 90 && Math.abs(dx) < 60) close();
    }, { passive: true });
  }
  function show(i, dir){
    idx = (i + list.length) % list.length;
    const it = list[idx];
    imgEl.src = it.src;
    imgEl.alt = it.alt || '';
    countEl.textContent = `${pad2(idx + 1)} / ${pad2(list.length)}`;
    if (dir && !reduceMotion){
      imgEl.animate([{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }
  function open(items, i){
    if (!items.length) return;
    if (!el) build();
    list = items;
    const from = items[i] && items[i].img;
    const doOpen = () => { el.classList.add('on'); document.body.classList.add('lb-open'); show(i); };
    isOpen = true;
    if (canVT && from){
      from.style.viewTransitionName = 'lb';
      const vt = document.startViewTransition(async () => {
        from.style.viewTransitionName = '';
        doOpen();
        imgEl.style.viewTransitionName = 'lb';
        await Promise.race([imgEl.decode().catch(() => {}), wait(400)]);
      });
      vt.finished.finally(() => { imgEl.style.viewTransitionName = ''; from.style.viewTransitionName = ''; });
    } else doOpen();
  }
  function close(instant){
    if (!isOpen) return;
    isOpen = false;
    const target = list[idx] && list[idx].img;
    const doClose = () => { el.classList.remove('on'); document.body.classList.remove('lb-open'); };
    const visible = target && (() => { const r = target.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })();
    if (canVT && !instant && visible){
      imgEl.style.viewTransitionName = 'lb';
      const vt = document.startViewTransition(() => { imgEl.style.viewTransitionName = ''; doClose(); target.style.viewTransitionName = 'lb'; });
      vt.finished.finally(() => { target.style.viewTransitionName = ''; });
    } else doClose();
  }
  window.addEventListener('keydown', e => {
    if (!isOpen) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(idx - 1, -1);
    else if (e.key === 'ArrowRight') show(idx + 1, 1);
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  return { open, close, get isOpen(){ return isOpen; } };
})();

/* Le foto si aprono quando entrano nello schermo.
   Doppio controllo (IntersectionObserver + verifica allo scroll),
   così le foto compaiono sempre, anche dentro anteprime e iframe. */
let revealObserver = null;
function checkReveals(){
  const vh = window.innerHeight;
  projectSheet.querySelectorAll('figure.reveal:not(.in)').forEach(f => {
    const r = f.getBoundingClientRect();
    if (r.top < vh * 0.94 && r.bottom > 0) f.classList.add('in');
  });
}
function observeReveals(){
  if (revealObserver) revealObserver.disconnect();
  const figs = projectSheet.querySelectorAll('figure.reveal:not(.in)');
  if (!figs.length) return;
  if ('IntersectionObserver' in window){
    revealObserver = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting){ e.target.classList.add('in'); revealObserver.unobserve(e.target); }
      });
    }, { root: overlayScroll, rootMargin: '0px 0px -6% 0px', threshold: 0.02 });
    figs.forEach(f => revealObserver.observe(f));
  }
  figs.forEach(f => f.firstElementChild.addEventListener('load', checkReveals, { once: true }));
  setTimeout(checkReveals, 120);
  setTimeout(checkReveals, 900);
}

/* Parallasse leggera dentro la scheda */
let parallaxTick = false;
function updateParallax(){
  parallaxTick = false;
  const vh = window.innerHeight;
  projectSheet.querySelectorAll('figure.parallax').forEach(fig => {
    const r = fig.getBoundingClientRect();
    if (r.bottom < -50 || r.top > vh + 50) return;
    const p = (r.top + r.height / 2 - vh / 2) / vh;   // circa -1 … 1
    const img = fig.firstElementChild;
    if (img) img.style.transform = `translate3d(0, ${(p * -26).toFixed(1)}px, 0)`;
  });
}

overlayScroll.addEventListener('scroll', () => {
  const max = overlayScroll.scrollHeight - overlayScroll.clientHeight;
  if (max > 0) setDotByProgress(overlayScroll.scrollTop / max);
  if (!reduceMotion && !parallaxTick){ parallaxTick = true; requestAnimationFrame(() => { updateParallax(); checkReveals(); }); }
}, { passive: true });

/* ---------- Transizioni tra stati ---------- */
function plainTransition(update){
  if (!canVT || BOOTING){ update(); return; }
  document.startViewTransition(update);
}

// home ⇄ sezione: le card scivolano nella nuova posizione
function gridTransition(update){
  if (!canVT || BOOTING){ update(); return; }
  const cards = Array.from(gallery.querySelectorAll('.card:not([data-draft])'));
  cards.forEach(c => { c.style.viewTransitionName = 'card-' + c.dataset.key; });
  const vt = document.startViewTransition(update);
  vt.finished.finally(() => cards.forEach(c => { c.style.viewTransitionName = ''; }));
}

// card → progetto: la miniatura si allarga e diventa la prima foto
function heroOpen(update, origin){
  const img = origin && origin.querySelector('img');
  if (!canVT || BOOTING || !img || !isShown(origin)){ update(); return; }
  img.style.viewTransitionName = 'hero';
  const vt = document.startViewTransition(async () => {
    img.style.viewTransitionName = '';
    update();
    const first = getHero();
    if (first){
      first.style.viewTransitionName = 'hero';
      await Promise.race([first.decode().catch(() => {}), wait(450)]);
    }
  });
  vt.finished.finally(() => {
    img.style.viewTransitionName = '';
    const first = getHero();
    if (first) first.style.viewTransitionName = '';
  });
}

// progetto → griglia: la prima foto torna nella sua card
function heroClose(update){
  const first = getHero();
  const nearTop = first && overlayScroll.scrollTop < first.offsetHeight * 0.6;
  if (!canVT || !first || !nearTop){ plainTransition(update); return; }
  const key = CURRENT_KEY;
  first.style.viewTransitionName = 'hero';
  let target = null;
  const vt = document.startViewTransition(() => {
    first.style.viewTransitionName = '';
    update();
    const card = key && cardFor(key);
    if (card && isShown(card)){
      target = card.querySelector('img');
      target.style.viewTransitionName = 'hero';
    }
  });
  vt.finished.finally(() => { if (target) target.style.viewTransitionName = ''; });
}

/* ---------- Router ----------
   Sul sito vero gli indirizzi sono "veri" (/progetti/vaso-c/, /contatti/):
   servono a Google e alle statistiche. Nell'anteprima si usa #vaso-c.   */
const PATH_MODE = (document.querySelector('meta[name="pd-routing"]') || {}).content === 'path'
  && /^https?:$/.test(location.protocol);
const PAGES = ['contatti', 'privacy'];

function urlFor(token){
  if (!PATH_MODE) return token ? '#' + token : location.pathname + location.search;
  if (!token) return '/';
  if (SECTIONS.includes(token) || PAGES.includes(token)) return '/' + token;
  return '/progetti/' + token;
}
function currentToken(){
  if (PATH_MODE){
    const parts = location.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (parts[0] === 'progetti' && parts[1]) return decodeURIComponent(parts[1].replace(/\.html$/, ''));
    const first = (parts[0] || '').replace(/\.html$/, '');
    if (first && (SECTIONS.includes(first) || PAGES.includes(first))) return first;
    // vecchi link con # (es. portogallodesign.com/#vaso-c) → indirizzo nuovo
    const h = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (h){ history.replaceState(history.state, '', urlFor(h)); return h; }
    return '';
  }
  return decodeURIComponent(location.hash.replace(/^#/, ''));
}
function parseToken(t){
  if (!t) return { type: 'home' };
  if (t === 'contatti') return { type: 'contact' };
  if (t === 'privacy') return { type: 'privacy' };
  if (SECTIONS.includes(t)) return { type: 'section', cat: t };
  const key = SLUG_TO_KEY[t];
  if (key && window.PROJECTS_KEYED[key]) return { type: 'project', key };
  return { type: 'home' };
}

function applyRoute(){
  if (typeof Lightbox !== 'undefined' && Lightbox.isOpen) Lightbox.close(true);
  const r = parseToken(currentToken());
  const prev = MODE;
  const inst = BOOTING || canVT;

  if (r.type !== 'project') document.title = 'portogallo.design — Arch. Claudio Portogallo, Firenze';

  if (r.type === 'home'){
    const update = () => { LAST_SECTION = null; setMode('home', inst); };
    if (prev === 'project') heroClose(update);
    else if (prev === 'section') gridTransition(update);
    else if (prev === 'home') update();
    else plainTransition(update);
    return;
  }

  if (r.type === 'section'){
    const update = () => {
      tabs.forEach(x => x.classList.toggle('active', x.dataset.filter === r.cat));
      LAST_SECTION = r.cat;
      setMode('section');
      filterCards(r.cat, inst);
    };
    if (prev === 'project') heroClose(update);
    else if (prev === 'home' || prev === 'section') gridTransition(update);
    else plainTransition(update);
    return;
  }

  if (r.type === 'contact'){
    plainTransition(() => setMode('contact'));
    return;
  }

  if (r.type === 'privacy'){
    document.title = 'Informativa privacy — portogallo.design';
    plainTransition(() => setMode('privacy'));
    return;
  }

  if (r.type === 'project'){
    const project = window.PROJECTS_KEYED[r.key];
    if (BOOTING) filterCards(null, true);
    const explicit = pendingOrigin;
    const origin = pendingOrigin || cardFor(r.key);
    pendingOrigin = null;
    const update = () => openProjectDOM(project);
    if (prev === 'home' || prev === 'section') heroOpen(update, origin);
    else if (prev === 'project' && explicit) heroOpen(update, explicit);
    else plainTransition(update);
  }
}

// naviga: aggiunge un passo alla cronologia (così "indietro" funziona)
function go(token){
  token = token || '';
  if (token === currentToken()) return;
  history.pushState({ inSite: true }, '', urlFor(token));
  applyRoute();
}

// torna indietro di un livello (X, Esc, clic sui bordi, swipe)
function stepBack(){
  if (MODE === 'home') return;
  if (history.state && history.state.inSite){ history.back(); return; }
  // arrivati da un link diretto: resta nel sito invece di uscire
  let target = '';
  if (MODE === 'project' || MODE === 'contact' || MODE === 'privacy') target = LAST_SECTION || '';
  history.replaceState(null, '', urlFor(target));
  applyRoute();
}

window.addEventListener('popstate', applyRoute);

/* ---------- Eventi ---------- */
tabs.forEach(t => t.addEventListener('click', () => {
  const cat = t.dataset.filter;
  if (cat === 'about'){ pendingOrigin = cardFor('i'); go(KEY_TO_SLUG.i || 'about-me'); return; }
  go(cat);
}));

contactTab.addEventListener('click', e => { e.preventDefault(); go('contatti'); });
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-go]');
  if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  go(a.dataset.go);
});
// link "veri" nelle schede (utili a Google): aggiornali alla modalità attuale
document.querySelectorAll('a[data-go]').forEach(a => { a.href = urlFor(a.dataset.go); });
contactTab.href = urlFor('contatti');
homeBtn.href = urlFor('');
homeBtn.addEventListener('click', e => { e.preventDefault(); go(''); });

closeOverlayBtn.addEventListener('click', stepBack);
document.addEventListener('keydown', e => { if (e.key === 'Escape') stepBack(); });
[bzTop, bzLeft, bzRight].forEach(el => { if (el) el.addEventListener('click', stepBack); });

function openFromCard(card){
  const key = card.dataset.key;
  if (!window.PROJECTS_KEYED[key]) return;
  pendingOrigin = card;
  go(KEY_TO_SLUG[key]);
}
gallery.addEventListener('click', e => {
  const card = e.target.closest('.card');
  if (card && gallery.contains(card)) openFromCard(card);
});
gallery.addEventListener('keydown', e => {
  const card = e.target.closest('.card');
  if (card && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); openFromCard(card); }
});
// pre-carica la prima foto quando il mouse passa sopra una card
gallery.addEventListener('pointerover', e => {
  const card = e.target.closest('.card');
  const p = card && window.PROJECTS_KEYED[card.dataset.key];
  if (p && p.images && p.images[0] && !p._pre){ p._pre = true; new Image().src = p.images[0]; }
});

/* ---------- Lente sui puntini (solo mouse) ---------- */
(function(){
  if (!dotLens || reduceMotion) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let raf = 0, mx = -500, my = -500;
  window.addEventListener('pointermove', e => {
    mx = e.clientX; my = e.clientY;
    if (!raf) raf = requestAnimationFrame(() => {
      raf = 0;
      dotLens.style.setProperty('--mx', mx + 'px');
      dotLens.style.setProperty('--my', my + 'px');
      dotLens.classList.add('on');
    });
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => dotLens.classList.remove('on'));
})();

/* ---------- Touch: mostra il titolo per ~1s al tocco ---------- */
(function(){
  if (!('ontouchstart' in window)) return;
  gallery.querySelectorAll('.card').forEach(card => {
    let t = null;
    card.addEventListener('touchstart', () => {
      if (MODE !== 'home' && MODE !== 'section') return;
      card.classList.add('touchshow');
      clearTimeout(t);
      t = setTimeout(() => card.classList.remove('touchshow'), 1000);
    }, { passive: true });
  });
})();

/* ---------- Mobile (<=900px): swipe a destra per chiudere ---------- */
(function(){
  const mq = window.matchMedia('(max-width: 900px)');
  let sx = 0, sy = 0, tracking = false;
  overlay.addEventListener('touchstart', e => {
    if (!mq.matches) return;
    const t = e.touches[0]; sx = t.clientX; sy = t.clientY; tracking = true;
  }, { passive: true });
  overlay.addEventListener('touchend', e => {
    if (!mq.matches || !tracking) return;
    tracking = false;
    const t = e.changedTouches[0];
    if (t.clientX - sx > 60 && Math.abs(t.clientY - sy) < 40) stepBack();
  }, { passive: true });
  const reset = ev => { if (!ev.matches && MODE === 'home') tabsBox.classList.remove('compact'); };
  if (mq.addEventListener) mq.addEventListener('change', reset);
  else if (mq.addListener) mq.addListener(reset);
})();

/* =====================================================================
   LA MATITA — tieni premuto su uno spazio vuoto del foglio e disegna.
   Il tratto a china resta un attimo e poi svanisce.
   Mouse: premi e trascina. Touch: tieni premuto un attimo, poi trascina.
   ===================================================================== */
const Ink = (function(){
  const canvas = document.getElementById('ink');
  const hint = document.getElementById('inkHint');
  if (!canvas || !canvas.getContext) return { clear(){}, hint(){} };
  const ctx = canvas.getContext('2d');
  const HOLD = 1400, FADE = 1800;            // ms visibile, ms di dissolvenza
  let strokes = [], cur = null, raf = 0, dpr = 1, drew = false, used = false;

  function resize(){
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  const canDraw = () => (MODE === 'home' || MODE === 'section') && !BOOTING;
  function onPaper(target){
    if (!target || target.closest('.card, .vtab, #contactTab, header, a, button, .overlay, .footnote')) return false;
    return true;
  }

  function start(x, y){
    cur = { pts: [{ x, y, t: performance.now(), w: 2.2 }], end: 0 };
    strokes.push(cur);
    drew = false;
    document.body.classList.add('inking');
    loop();
  }
  function move(x, y){
    if (!cur) return;
    const last = cur.pts[cur.pts.length - 1];
    const d = Math.hypot(x - last.x, y - last.y);
    if (d < 1.5) return;
    if (d > 4) drew = true;
    // più veloce = tratto più sottile, come una penna a china
    const w = Math.max(0.9, Math.min(3.2, 3.4 - d * 0.06));
    cur.pts.push({ x, y, t: performance.now(), w: last.w * 0.6 + w * 0.4 });
  }
  function end(){
    if (!cur) return;
    cur.end = performance.now();
    cur = null;
    document.body.classList.remove('inking');
    if (drew && !used){ used = true; hide(); }
    setTimeout(() => { drew = false; }, 60);
  }

  function loop(){
    if (raf) return;
    const frame = () => {
      raf = 0;
      const now = performance.now();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      strokes = strokes.filter(s => !s.end || now - s.end < HOLD + FADE);
      for (const s of strokes){
        const age = s.end ? now - s.end : 0;
        const a = age < HOLD ? 1 : 1 - (age - HOLD) / FADE;
        ctx.strokeStyle = `rgba(11,11,12,${(0.9 * a).toFixed(3)})`;
        const p = s.pts;
        if (p.length === 1){
          ctx.fillStyle = ctx.strokeStyle;
          ctx.beginPath(); ctx.arc(p[0].x, p[0].y, 1.4, 0, Math.PI * 2); ctx.fill();
          continue;
        }
        for (let i = 1; i < p.length; i++){
          const a0 = p[i - 1], a1 = p[i];
          const m0 = i > 1 ? { x: (p[i - 2].x + a0.x) / 2, y: (p[i - 2].y + a0.y) / 2 } : a0;
          const m1 = { x: (a0.x + a1.x) / 2, y: (a0.y + a1.y) / 2 };
          ctx.lineWidth = a1.w;
          ctx.beginPath();
          ctx.moveTo(m0.x, m0.y);
          ctx.quadraticCurveTo(a0.x, a0.y, m1.x, m1.y);
          ctx.stroke();
        }
      }
      if (strokes.length) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  // dopo un disegno, il clic che segue non deve "cliccare" niente
  document.addEventListener('click', e => {
    if (drew){ drew = false; e.stopPropagation(); e.preventDefault(); }
  }, true);

  // mouse e penna
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' || e.button !== 0 || !canDraw() || !onPaper(e.target)) return;
    e.preventDefault();
    start(e.clientX, e.clientY);
  });
  window.addEventListener('pointermove', e => { if (cur && e.pointerType !== 'touch') move(e.clientX, e.clientY); }, { passive: true });
  window.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') end(); });
  window.addEventListener('blur', end);

  // touch: tieni premuto ~0,35 s per prendere la matita (così lo scroll resta normale)
  let holdTimer = 0, tx = 0, ty = 0, touching = false;
  document.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || !canDraw() || !onPaper(e.target)) return;
    const t = e.touches[0]; tx = t.clientX; ty = t.clientY;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => { touching = true; start(tx, ty); if (navigator.vibrate) navigator.vibrate(8); }, 350);
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    const t = e.touches[0];
    if (touching){ e.preventDefault(); move(t.clientX, t.clientY); return; }
    if (Math.hypot(t.clientX - tx, t.clientY - ty) > 8) clearTimeout(holdTimer);
  }, { passive: false });
  const touchEnd = () => { clearTimeout(holdTimer); if (touching){ touching = false; end(); } };
  document.addEventListener('touchend', touchEnd);
  document.addEventListener('touchcancel', touchEnd);

  function hide(){ if (hint) hint.classList.remove('on'); }
  return {
    clear(){ strokes = []; cur = null; document.body.classList.remove('inking'); ctx.clearRect(0, 0, canvas.width, canvas.height); },
    hint(){
      if (!hint || used || !(MODE === 'home' || MODE === 'section')) return;
      hint.classList.add('on');
      setTimeout(hide, 6500);
    }
  };
})();

/* =====================================================================
   LE FOTO SUL TAVOLO — le card si inclinano verso il mouse e prendono luce
   ===================================================================== */
(function(){
  if (reduceMotion || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const MAX = 7; // gradi
  gallery.querySelectorAll('.card').forEach(card => {
    let raf = 0, px = .5, py = .5;
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      px = (e.clientX - r.left) / r.width;
      py = (e.clientY - r.top) / r.height;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const ry = (px - .5) * 2 * MAX, rx = (.5 - py) * 2 * MAX;
        card.classList.add('tilt');
        card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-3px)`;
        card.style.boxShadow = `${(-ry * 1.4).toFixed(1)}px ${(14 + rx).toFixed(1)}px 30px rgba(0,0,0,.14), 0 2px 8px rgba(0,0,0,.06)`;
        card.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
        card.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
      });
    });
    const reset = () => {
      cancelAnimationFrame(raf); raf = 0;
      card.classList.remove('tilt');
      card.style.transform = '';
      card.style.boxShadow = '';
    };
    card.addEventListener('pointerleave', reset);
    card.addEventListener('pointerdown', reset);   // piatta prima di espandersi nel progetto
  });
})();

/* =====================================================================
   STATISTICHE ANONIME — Cloudflare Web Analytics (senza cookie)
   Incolla qui il token che trovi su Cloudflare → Web Analytics → il tuo sito.
   ===================================================================== */
const CLOUDFLARE_TOKEN = 'd449bcc876914dae93d3df3b06ce126f';
if (CLOUDFLARE_TOKEN && PATH_MODE){
  const cf = document.createElement('script');
  cf.defer = true;
  cf.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  cf.setAttribute('data-cf-beacon', JSON.stringify({ token: CLOUDFLARE_TOKEN }));
  document.head.appendChild(cf);
}

/* =====================================================================
   AVVIO: puntini uno dopo l'altro → onda → logo che atterra →
   segnalibri che scendono → card che si appoggiano
   ===================================================================== */
injectCardOverlays();
applyRoute();

const startedAt = performance.now();
const visibleThumbs = Array.from(gallery.querySelectorAll('.card'))
  .filter(isShown).map(c => c.querySelector('img')).filter(Boolean);
const preDots = Array.from(document.querySelectorAll('#preBar span'));

if (MODE === 'home' || MODE === 'section'){
  visibleThumbs.forEach(img => img.closest('.card').classList.add('pre'));
}

// le foto della home: l'ultimo puntino aspetta che siano pronte (max 6 s)
const thumbsReady = Promise.race([
  Promise.all(visibleThumbs.map(img => (img.complete ? Promise.resolve() : new Promise(res => {
    img.addEventListener('load', res, { once: true });
    img.addEventListener('error', res, { once: true });
  })))),
  wait(6000)
]);

// FASE 1: i puntini si accendono uno dopo l'altro
async function runDots(){
  if (reduceMotion){ preDots.forEach(d => d.classList.add('on')); await thumbsReady; return; }
  if (preloader) preloader.classList.add('intro');
  await wait(450);
  const STEP = 140;
  for (let i = 0; i < preDots.length; i++){
    if (i === preDots.length - 1) await thumbsReady;   // l'ultimo aspetta le foto
    preDots[i].classList.add('on');
    await wait(STEP);
  }
  await wait(260);
}
runDots().then(finishBoot);

// FASE 2: onda dei puntini → il logo vola al suo posto → segnalibri e card
function finishBoot(){
  preDots.forEach(d => d.classList.add('on'));
  const preImg = preloader && preloader.querySelector('.logo-pre');
  const headImg = document.querySelector('header.topbar .logo-img');
  const gridMode = MODE === 'home' || MODE === 'section';

  const enter = () => {
    BOOTING = false;
    document.body.classList.remove('booting');
    if (reduceMotion){ gallery.querySelectorAll('.card.pre').forEach(c => c.classList.remove('pre')); return; }
    tabs.forEach((t, i) => t.style.setProperty('--i', i));
    tabsBox.classList.add('drop');
    contactTab.classList.add('drop');
    if (gridMode){ revealCards(); setTimeout(() => Ink.hint(), 2200); }
    setTimeout(() => { tabsBox.classList.remove('drop'); contactTab.classList.remove('drop'); }, 1600);
  };
  const fadePreloader = ms => {
    if (!preloader) return;
    preloader.classList.add('hide', 'fade');
    preloader.style.transitionDuration = ms + 'ms';
    setTimeout(() => { preloader.style.display = 'none'; }, ms + 50);
  };

  if (reduceMotion || !preImg || !headImg || !preloader){
    fadePreloader(450);
    enter();
    return;
  }

  // a) onda dei puntini
  preloader.classList.add('wave');
  const WAVE = 500 + preDots.length * 30;

  // b) il foglio si dissolve, il logo vola al suo posto, poi la home
  setTimeout(() => {
    headImg.style.opacity = '0';
    const from = preImg.getBoundingClientRect();
    const to = headImg.getBoundingClientRect();
    const flyer = preImg.cloneNode();
    flyer.className = 'logo-flight';
    Object.assign(flyer.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
    document.body.appendChild(flyer);
    preImg.style.visibility = 'hidden';
    fadePreloader(600);
    setTimeout(enter, 380);

    const sc = to.height / from.height;
    const anim = flyer.animate([
      { transform: 'translate(0,0) scale(1)' },
      { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${sc})` }
    ], { duration: 900, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' });
    anim.onfinish = () => { headImg.style.opacity = '1'; flyer.remove(); };
  }, WAVE);
}

function revealCards(){
  const cards = Array.from(gallery.querySelectorAll('.card.pre'));
  const cols = getComputedStyle(gallery).gridTemplateColumns.split(' ').length || 4;
  cards.forEach((c, i) => {
    const diag = (i % cols) + Math.floor(i / cols);
    setTimeout(() => c.classList.remove('pre'), 120 + diag * 90);
  });
}
