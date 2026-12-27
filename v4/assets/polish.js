/* One day in Firozpur. No libraries, no network calls beyond the page's own pictures. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => 1 - (1 - t) ** 3;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 900px)');
  const pin = matchMedia('(min-width: 900px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)');
  const AN = window.ANCHORS || {}, root = document.documentElement, theme = $('meta[name="theme-color"]');
  const saver = navigator.connection && navigator.connection.saveData;

  /* ---------- picture sequences ---------- */
  const COUNT = { day: 40, rick: 72, loader: 72, parts: 36, solar: 40, power: 24, heater: 24 };
  class Seq {
    constructor(c) {
      this.c = c; this.name = c.dataset.seq; this.n = COUNT[this.name]; this.x = c.getContext('2d');
      this.dir = this.name === 'rick' ? 'rick-teal' : this.name; this.sets = {}; this.f = 0; this.drawn = ''; this.live = false;
      this.loop = 'turn' in c.dataset; this.fit();
    }
    fit() {
      const w = Math.round((this.c.clientWidth || 400) * Math.min(devicePixelRatio || 1, 2));
      this.size = !saver && w > 700 ? 'l' : 's'; const px = Math.min(w, 1400);
      if (px && this.c.width !== px) { this.c.width = this.c.height = px; this.drawn = ''; }
    }
    get set() { return this.sets[this.dir] || (this.sets[this.dir] = { im: [], q: null, busy: 0 }); }
    load(all = wide.matches) {            // phones fetch every second frame, and the rest only once somebody starts turning the model
      this.live = true; const s = this.set; if (s.q && (s.all || !all)) return; s.all = all;
      const seen = new Set(Object.keys(s.im).map(Number)); s.q = [];
      const first = Math.round(this.f / 2) * 2 % this.n; if (!seen.has(first)) s.q.push(first); seen.add(first);
      for (const step of all ? [12, 6, 3, 1] : [12, 6, 2]) for (let i = 0; i < this.n; i += step) if (!seen.has(i)) { seen.add(i); s.q.push(i); }
      const dir = this.dir, size = this.size;
      const next = () => {
        while (s.busy < 6 && s.q.length) {
          const i = s.q.shift(), im = new Image(); s.busy++; im.decoding = 'async';
          im.src = `assets/seq/${dir}/${size}/${String(i).padStart(3, '0')}.webp`;
          const end = (ok) => { s.busy--; if (ok) { s.im[i] = im; this.drawn = ''; wake(); } next(); };
          (im.decode ? im.decode() : new Promise((r, j) => { im.onload = r; im.onerror = j; })).then(() => end(true), () => end(im.complete && im.naturalWidth > 0));
        }
      };
      next();
    }
    near(i) {
      const im = this.set.im;
      for (let d = 0; d <= this.n; d++) for (const j of [i - d, i + d]) { const k = this.loop ? ((j % this.n) + this.n) % this.n : j; if (im[k]) return k; }
      return -1;
    }
    draw(f) {
      this.f = this.loop ? ((f % this.n) + this.n) % this.n : clamp(f, 0, this.n - 1);
      if (!this.live) return;
      const im = this.set.im; let k = this.near(Math.round(this.f)), up = -1, mix = 0; if (k < 0) return;
      if (this.name === 'day') {          // blend the two nearest frames so the light changes without steps
        let lo = Math.floor(this.f), hi = Math.ceil(this.f); while (lo >= 0 && !im[lo]) lo--; while (hi < this.n && !im[hi]) hi++;
        if (im[lo] && im[hi]) { k = lo; up = hi; mix = hi > lo ? Math.round((this.f - lo) / (hi - lo) * 14) / 14 : 0; }
      }
      const key = `${this.dir}${k}|${up}|${mix}`; if (key === this.drawn) return; this.drawn = key;
      const w = this.c.width, x = this.x; x.clearRect(0, 0, w, w); x.globalAlpha = 1; x.drawImage(this.set.im[k], 0, 0, w, w);
      if (mix) { x.globalAlpha = mix; x.drawImage(im[up], 0, 0, w, w); x.globalAlpha = 1; }
    }
  }
  const seqs = {}; $$('canvas.seq').forEach((c) => { seqs[c.dataset.seq] = new Seq(c); });

  /* ---------- the day ---------- */
  const H0 = 6.2, H1 = 20.5, SKY = [[6.2, '#f4b8a8'], [8.5, '#a9d8f0'], [12, '#6fc3ee'], [16, '#8ccbe8'], [17.5, '#ffb25e'], [18.6, '#f2694a'], [19.4, '#4a3a8c'], [20.5, '#151a4e']];
  const DISC = [[6.2, '#ff8a5c'], [8, '#ffd23f'], [16.5, '#ffd23f'], [18.4, '#fff0b8'], [19.3, '#e9ecff'], [20.5, '#f3f4ff']];
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const ramp = (T, h) => { let i = 0; while (i < T.length - 2 && h > T[i + 1][0]) i++; const t = clamp((h - T[i][0]) / (T[i + 1][0] - T[i][0])), a = rgb(T[i][1]), b = rgb(T[i + 1][1]); return '#' + a.map((v, q) => Math.round(lerp(v, b[q], t)).toString(16).padStart(2, '0')).join(''); };
  const SAY = [[7.4, 'The sun is up. The panels start to charge the battery.'], [11, 'The panels are running the house.'], [14.5, 'Midday. This is when the panels make the most.'], [17.2, 'The rickshaw is back and charging in the porch.'], [18.7, 'The sun is low. The battery takes over soon.'], [24, 'Night. The house is running on stored power.']];
  const hero = $('.hero'), sun = $('.sun'), clock = $('#clock'), cap = $('#caption'), arc = $('.arc path');
  let hour = 10.5, goal = 10.5, touched = false, said = '';
  const path = (t) => {
    const W = hero.clientWidth, H = hero.clientHeight, d = wide.matches;
    const x0 = d ? .045 : .09, base = d ? .62 : .42, top = d ? .115 : .13;
    return [W * lerp(x0, 1 - x0, t), H * (base - (base - top) * Math.sin(Math.PI * t))];
  };
  function setHour(h) {
    hour = clamp(h, H0, H1); const t = (hour - H0) / (H1 - H0), [x, y] = path(t), sky = ramp(SKY, hour);
    hero.style.setProperty('--sky', sky); hero.dataset.night = hour > 18.85; sun.style.setProperty('--disc', ramp(DISC, hour));
    sun.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; seqs.day.draw(t * 39);
    const m = Math.round(hour * 12) * 5, hh = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0'), txt = `${(hh + 11) % 12 + 1}:${mm} ${hh < 12 ? 'am' : 'pm'}`;
    if (clock.textContent !== txt) { clock.textContent = txt; sun.setAttribute('aria-valuenow', Math.round(hour)); sun.setAttribute('aria-valuetext', txt); }
    const line = SAY.find((s) => hour < s[0])[1]; if (line !== said) cap.textContent = said = line;
    if (current === hero) theme.content = sky;
  }
  function layArc() {
    const W = hero.clientWidth, H = hero.clientHeight, s = arc.ownerSVGElement; s.setAttribute('viewBox', `0 0 ${W} ${H}`);
    arc.setAttribute('d', 'M' + Array.from({ length: 49 }, (_, i) => path(i / 48).map((v) => v.toFixed(1)).join(' ')).join('L'));
  }
  const grab = (e) => { const r = hero.getBoundingClientRect(), x0 = wide.matches ? .045 : .09; goal = lerp(H0, H1, clamp(((e.clientX - r.left) / r.width - x0) / (1 - 2 * x0))); wake(); };
  const used = () => { touched = true; intro = 0; sun.dataset.used = ''; };
  sun.addEventListener('pointerdown', (e) => { sun.setPointerCapture(e.pointerId); used(); grab(e); });
  sun.addEventListener('pointermove', (e) => { if (sun.hasPointerCapture(e.pointerId)) grab(e); });
  sun.addEventListener('keydown', (e) => {
    const d = { ArrowRight: .5, ArrowUp: .5, ArrowLeft: -.5, ArrowDown: -.5, PageUp: 2, PageDown: -2 }[e.key];
    if (d) goal = clamp(goal + d, H0, H1); else if (e.key === 'Home') goal = H0; else if (e.key === 'End') goal = H1; else return;
    e.preventDefault(); used(); wake();
  });
  let intro = 0;

  /* labels standing on the model */
  const DROP = { solar: 34, rickshaw: 56, power: 34, loader: 34, heater: 40 };
  function laySpots() {
    const h = $('.hero__house').clientWidth, a = AN.day || {};
    $$('.spots li').forEach((li) => {
      const p = a[li.dataset.spot]; if (!p) return; const d = DROP[li.dataset.spot] * (wide.matches ? 1 : .5);
      li.style.setProperty('--drop', d + 'px'); li.style.transform = `translate(${(p[0] * h).toFixed(1)}px,${(p[1] * h - 27 - d).toFixed(1)}px)`;
    });
  }

  /* ---------- chapters ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const chapters = $$('.ch').map((el) => {
    const cv = $$('canvas.seq', el)[0], ch = { el, stage: $('.stage', el), view: cv && cv.closest('.view'), seq: cv && seqs[cv.dataset.seq], p: 0, s: 0, turn: 0, v: 0, h2: $('h2.wide', el), facts: $$('.facts li', el), tags: $('.tags', el) };
    if (ch.facts.length && AN[ch.seq.name]) {
      const g = document.createElementNS(NS, 'svg'); g.setAttribute('class', 'lines'); g.setAttribute('aria-hidden', 'true');
      ch.lines = ch.facts.map((li) => { const p = document.createElementNS(NS, 'path'), c = document.createElementNS(NS, 'circle'); c.setAttribute('r', 6); g.append(p, c); return { li, p, c }; });
      ch.stage.append(g);
    }
    return ch;
  });
  let current = hero, vh = innerHeight;
  function measure() {
    vh = innerHeight; const y = scrollY; for (const c of chapters) { const r = c.el.getBoundingClientRect(); c.top = r.top + y; c.h = r.height; if (c.view) { const v = c.view.getBoundingClientRect(); c.vt = v.top + y; c.vh = v.height; } }
    for (const k in seqs) seqs[k].fit(); layArc(); laySpots(); setHour(hour);
  }
  const FRAMES = { rick: (p) => (wide.matches ? 42 : 50) + p * 44, loader: (p) => (wide.matches ? 42 : 50) + p * 44, parts: (p) => clamp((p - .06) / .74) * 35, solar: (p) => clamp((p - .05) / .6) * 39, power: (p) => p * 23, heater: (p) => p * 23 };
  function lines(c) {
    if (!wide.matches) return;
    const f = Math.round(c.seq.f) % c.seq.n, A = AN[c.seq.name][f], s = c.stage.getBoundingClientRect(), v = c.seq.c.getBoundingClientRect();
    for (const { li, p, c: dot } of c.lines) {
      const r = li.getBoundingClientRect(), a = A[li.dataset.anchor], ax = v.left - s.left + a[0] * v.width, ay = v.top - s.top + a[1] * v.height, lx = r.left - s.left - 14, ly = r.top - s.top + 15;
      const bend = Math.min(lx - 10, ax + Math.abs(ay - ly) * 1.732);
      p.setAttribute('d', `M${lx.toFixed(1)} ${ly.toFixed(1)}H${bend.toFixed(1)}L${ax.toFixed(1)} ${ay.toFixed(1)}`); dot.setAttribute('cx', ax.toFixed(1)); dot.setAttribute('cy', ay.toFixed(1));
      p.style.opacity = dot.style.opacity = li.style.opacity || 1;
    }
  }
  function tags(c) {
    if (!wide.matches) return;
    const A = (AN.parts || [])[Math.round(c.seq.f)]; if (!A) return; const s = c.tags.getBoundingClientRect(), v = c.seq.c.getBoundingClientRect(), o = calm.matches ? 1 : clamp((c.s - .5) * 5);
    c.tags.style.setProperty('--open', o); c.tags.toggleAttribute('data-shut', o === 0);
    $$('li', c.tags).forEach((li) => { const a = A[li.dataset.anchor]; if (a) li.style.transform = `translate(${(v.left - s.left + a[0] * v.width).toFixed(1)}px,${(v.top - s.top + a[1] * v.height).toFixed(1)}px)`; });
  }

  let last = 0, raf = 0;
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }
  function tick(now) {
    raf = 0; const dt = Math.min(50, now - last || 16); last = now; let busy = false;
    const y = scrollY, k = calm.matches ? 1 : 1 - Math.exp(-dt / 90);
    if (y < vh * 1.4) {
      if (intro) { const t = clamp((now - intro) / 2600); goal = lerp(H0, 10.5, t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2); if (t >= 1) intro = 0; busy = true; }
      if (Math.abs(goal - hour) > .004) { setHour(lerp(hour, goal, intro ? 1 : k)); busy = true; } else if (hour !== goal) setHour(goal); else seqs.day.draw((hour - H0) / (H1 - H0) * 39);
    }
    let now2 = hero;
    for (const c of chapters) {
      const top = c.top - y;
      if (top < vh * .5) now2 = c.el;
      const on = top < vh && top + c.h > 0; if (!on) continue;
      const rise = calm.matches ? 1 : clamp(top / vh), kk = rise.toFixed(4);
      if (c.kk !== kk) { c.el.style.setProperty('--k', c.kk = kk); if (c.h2) c.h2.style.setProperty('--w', calm.matches ? '112%' : lerp(76, 125, ease(clamp((1 - rise) * 1.15 - .15))).toFixed(1) + '%'); }
      if (!c.seq) continue;
      c.p = pin.matches && c.el.classList.contains('ch--pin') ? clamp((y - c.top + vh * .35) / (c.h - vh * 1.65)) : clamp((y + vh - c.vt) / (vh + c.vh));
      if (calm.matches) c.p = c.seq.name === 'solar' || c.seq.name === 'parts' ? .82 : .1;
      c.s += (c.p - c.s) * k; if (Math.abs(c.p - c.s) > .0006) busy = true; else c.s = c.p;
      if (Math.abs(c.v) > .01 && !c.held) { c.turn += c.v * dt; c.v *= Math.exp(-dt / 320); busy = true; }
      const s = pin.matches || !['parts', 'solar'].includes(c.seq.name) ? c.s : clamp((c.s - .12) * 1.75);
      c.seq.draw(FRAMES[c.seq.name](s) + c.turn);
      if (c.lines) { c.facts.forEach((li, i) => { li.style.opacity = pin.matches ? clamp((c.s - .16 - i * .09) * 9).toFixed(2) : ''; }); lines(c); }
      if (c.tags) tags(c);
    }
    hero.style.visibility = y > vh * 1.2 ? 'hidden' : '';
    dock.toggleAttribute('data-away', y < vh * .55);
    if (now2 !== current) { current = now2; mark(); }
    if (busy) wake();
  }
  const dock = $('.dock');
  function mark() {
    $$('a', dock).forEach((a) => { if (a.hash === '#' + current.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    theme.content = current === hero ? ramp(SKY, hour) : current.style.getPropertyValue('--bg').trim();
  }

  /* turn a model by hand */
  for (const c of chapters) {
    const cv = c.seq && c.seq.c; if (!cv || !('turn' in cv.dataset)) continue;
    let x = 0, y = 0, t = 0, id = null;
    cv.addEventListener('pointerdown', (e) => { id = e.pointerId; x = e.clientX; y = e.clientY; t = e.timeStamp; c.v = 0; });
    cv.addEventListener('pointermove', (e) => {
      if (id !== e.pointerId) return; const dx = e.clientX - x, dt = Math.max(1, e.timeStamp - t);
      if (!c.held) { if (Math.abs(dx) < 5) return; c.held = true; c.seq.load(true); cv.setPointerCapture(id); $('.hint', c.el).dataset.off = ''; }
      const d = dx / cv.clientWidth * 60; c.turn += d; c.v = lerp(c.v, d / dt, .4); x = e.clientX; t = e.timeStamp; wake();
    });
    const end = (e) => { if (id !== e.pointerId) return; id = null; c.held = false; if (e.timeStamp - t > 90 || calm.matches) c.v = 0; wake(); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  }

  /* ---------- load pictures shortly before they are needed ---------- */
  const near = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return; near.unobserve(e.target);
    $$('canvas.seq', e.target).forEach((c) => { seqs[c.dataset.seq].fit(); seqs[c.dataset.seq].load(); if (wide.matches) wake(); });
    $$('img[data-shot]', e.target).forEach((im) => { im.src = 'assets/seq/' + im.dataset.shot.replace('$', !saver && im.clientWidth * Math.min(devicePixelRatio, 2) > 760 ? 'l' : 's'); });
  }), { rootMargin: '140% 0px' });
  $$('.ch').forEach((c) => near.observe(c));

  /* ---------- colour ---------- */
  const store = { get() { try { return JSON.parse(sessionStorage.getItem('slip')) || {}; } catch { return {}; } }, set(v) { try { sessionStorage.setItem('slip', JSON.stringify(v)); } catch { /* private mode */ } } };
  const slip = Object.assign({ on: [], parts: [], paint: 'teal', load: '', people: '3 or 4' }, store.get());
  const tank = () => $('#water').style.setProperty('--tank', { '1 or 2': .84, '3 or 4': 1, '5 or more': 1.17 }[slip.people]);
  $$('[name="people"]').forEach((i) => { if (i.value === slip.people) i.checked = true; i.addEventListener('change', () => { slip.people = i.value; tank(); write(); }); });
  tank();
  $$('[name="paint"]').forEach((i) => {
    if (i.value === slip.paint) i.checked = true;
    i.addEventListener('change', () => { slip.paint = i.value; seqs.rick.dir = 'rick-' + i.value; seqs.rick.load(); wake(); write(); });
  });
  seqs.rick.dir = 'rick-' + slip.paint;

  /* ---------- power cut ---------- */
  const cut = $('#cut'), gridS = $('#grid'), inv = $('#inv');
  const LINE = { grid: 'The grid is on. The street lamp and the house both have light.', backup: 'The grid is off. The street is dark, and the battery keeps the house lit.', dark: 'The grid is off and there is no backup. The house waits for supply to return.' };
  const on = (b) => b.getAttribute('aria-checked') === 'true'; let flick = [], played = false;
  function power() {
    const to = on(gridS) ? 'grid' : on(inv) ? 'backup' : 'dark', from = cut.dataset.state; flick.forEach(clearTimeout); flick = [];
    $('#cutline').textContent = LINE[to]; if (to === from) return; if (calm.matches) { cut.dataset.state = to; return; }
    [[0, 'dark'], [70, from], [130, 'dark'], [to === 'backup' ? 420 : 210, to]].forEach(([t, s]) => flick.push(setTimeout(() => { cut.dataset.state = s; }, t)));
  }
  [gridS, inv].forEach((b) => b.addEventListener('click', () => { played = true; b.setAttribute('aria-checked', !on(b)); power(); }));
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); if (!calm.matches) setTimeout(() => { if (!played) { gridS.setAttribute('aria-checked', 'false'); power(); } }, 1300); } }, { threshold: .75 }).observe(cut);

  /* ---------- load calculator ---------- */
  const LOADS = [['LED bulb', 'LED bulbs', 9, 4, 12], ['Ceiling fan', 'ceiling fans', 75, 2, 6], ['Television', 'televisions', 90, 0, 3], ['Fridge', 'fridges', 150, 0, 2], ['Wi-Fi router', 'Wi-Fi routers', 10, 1, 2]];
  const n = LOADS.map((l) => l[3]), hours = $('#hours'), BATT = 1.44;
  LOADS.forEach(([one, , w, , max], i) => {
    const li = document.createElement('li'); li.innerHTML = `<span>${one}<small>${w} W</small></span><span class="step"><button type="button" aria-label="One less: ${one}">−</button><output aria-label="${one}">${n[i]}</output><button type="button" aria-label="One more: ${one}">+</button></span>`;
    const [a, b] = $$('button', li), out = $('output', li);
    const set = (d) => { n[i] = clamp(n[i] + d, 0, max); out.textContent = n[i]; a.disabled = n[i] === 0; b.disabled = n[i] === max; calc(); };
    a.addEventListener('click', () => set(-1)); b.addEventListener('click', () => set(1)); a.disabled = n[i] === 0; $('#loads').append(li);
  });
  hours.addEventListener('input', () => calc());
  function calc() {
    const h = +hours.value, w = LOADS.reduce((s, l, i) => s + l[2] * n[i], 0), u = w * h / 1000, need = u / BATT, hs = h === 1 ? '1 hour' : `${h} hours`;
    hours.style.setProperty('--fill', `${(h - 1) / 7 * 100}%`); $('#hoursout').textContent = hs; $('#watts').textContent = `${w} W`; $('#units').textContent = u.toFixed(u < 10 ? 2 : 1).replace(/\.?0+$/, '') || '0'; $('#unitline').textContent = `units (kWh) over ${hs}`;
    const c = Math.max(1, Math.min(6, Math.ceil(need))); $('#cells').innerHTML = Array.from({ length: c }, (_, i) => `<i style="--f:${clamp(need - i) * 100}%"></i>`).join('');
    $('#batt').textContent = !w ? 'Add an appliance to see how much battery it uses.' : `${need < 1 ? `About ${Math.max(1, Math.round(need * 100))}% of the usable charge in one 150 Ah battery` : `More than ${need >= 2 ? Math.floor(need) + ' batteries' : 'one battery'} of 150 Ah can give`}, before inverter losses. The shop will size it properly.`;
    slip.load = w ? `Backup for ${LOADS.map((l, i) => n[i] ? `${n[i]} ${n[i] === 1 ? l[0].replace(/^[CTF]/, (x) => x.toLowerCase()) : l[1]}` : '').filter(Boolean).join(', ')} (${w} W) for ${hs}` : 'Inverter and battery backup';
    write();
  }

  /* ---------- slip ---------- */
  const ITEMS = { rickshaw: 'Passenger e-rickshaw', parts: 'Spare parts', loader: 'Cargo e-loader', solar: 'Solar panels', backup: 'Inverter and battery', water: 'Water heater' };
  const text = (k) => k === 'rickshaw' ? `Passenger e-rickshaw, ${slip.paint}` : k === 'parts' ? (slip.parts.length ? `Spare parts: ${slip.parts.join(', ')}` : 'Spare parts for an e-rickshaw') : k === 'backup' ? slip.load : k === 'water' ? `Water heater for ${slip.people} people` : ITEMS[k];
  function toggle(k, v = !slip.on.includes(k)) { slip.on = slip.on.filter((x) => x !== k); if (v) slip.on.push(k); else if (k === 'parts') slip.parts = []; fresh = v ? k : ''; write(); if (v) { const p = $('.dock .paper'); p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); } }
  let fresh = '';
  function write() {
    const box = $('#slipitems'), pick = $('#slippick'); box.textContent = ''; pick.textContent = '';
    for (const k of slip.on) {
      const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('button'); s.textContent = text(k); b.type = 'button'; b.textContent = '×'; b.setAttribute('aria-label', `Remove ${ITEMS[k]}`);
      b.addEventListener('click', () => { toggle(k, false); const f = $('#slipitems button') || $('#slippick button'); if (f) f.focus({ preventScroll: true }); }); li.append(s, b); if (k === fresh) li.className = 'in'; box.append(li);
    }
    for (const k in ITEMS) if (!slip.on.includes(k)) { const b = document.createElement('button'); b.type = 'button'; b.textContent = `+ ${ITEMS[k]}`; b.addEventListener('click', () => { toggle(k, true); const f = $('#slippick button') || $('#copy'); f.focus({ preventScroll: true }); }); pick.append(b); }
    fresh = ''; $('#slipnone').hidden = slip.on.length > 0; $('#copy').disabled = !slip.on.length; $('#copied').textContent = ''; $('#count').textContent = slip.on.length;
    $$('.add').forEach((b) => { const yes = slip.on.includes(b.dataset.add); b.dataset.label ||= b.textContent; b.setAttribute('aria-pressed', yes); b.textContent = yes ? 'On your slip' : b.dataset.label; });
    $$('[data-part]').forEach((b) => b.setAttribute('aria-pressed', slip.parts.includes(b.dataset.part))); store.set(slip);
  }
  $$('.add').forEach((b) => b.addEventListener('click', () => toggle(b.dataset.add)));
  $$('[data-part]').forEach((b) => b.addEventListener('click', () => {
    const p = b.dataset.part, had = slip.parts.includes(p); slip.parts = had ? slip.parts.filter((x) => x !== p) : [...slip.parts, p];
    if (slip.parts.length) toggle('parts', true); else toggle('parts', false);
  }));
  $('#copy').addEventListener('click', async () => {
    const t = `Enquiry for Sanjeev Aggarwal & Sons\n${slip.on.map((k) => '- ' + text(k)).join('\n')}`; let ok = false;
    try { await navigator.clipboard.writeText(t); ok = true; } catch { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } a.remove(); }
    $('#copied').textContent = ok ? 'Copied. Paste it into a message, or read it out on the call.' : 'Copying is blocked here. Read the list out when you call.';
  });

  /* ---------- call card: one tap shows both numbers. Without dialog support the link goes to the numbers beside the map ---------- */
  const call = $('#call');
  if (call.showModal) {
    $$('[data-call]').forEach((a) => {
      a.setAttribute('role', 'button'); a.setAttribute('aria-haspopup', 'dialog');
      a.addEventListener('click', (e) => { e.preventDefault(); call.showModal(); });
      a.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); a.click(); } });
    });
    $('#callx').addEventListener('click', () => call.close());
    call.addEventListener('click', (e) => { if (e.target === call) call.close(); });
  }
  /* open or shut right now, in Firozpur time */
  const open = (now = new Date()) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value])), h = +p.hour;
    return p.weekday === 'Sun' ? 'Closed today. Opens Monday at 9 am' : h < 9 ? 'Closed now. Opens today at 9 am' : h < 18 ? 'Open now. Closed on Sunday' : p.weekday === 'Sat' ? 'Closed now. Opens Monday at 9 am' : 'Closed now. Opens tomorrow at 9 am';
  };
  const hoursNow = () => $$('.shut span').forEach((s) => { s.textContent = open(); });
  hoursNow(); $$('[data-call]').forEach((a) => a.addEventListener('click', hoursNow)); window.shopHours = open;

  /* ---------- start ---------- */
  calc(); measure(); mark(); seqs.day.f = calm.matches || scrollY > 40 ? 11.7 : 0; seqs.day.load();
  if (!calm.matches && scrollY < 40) { setHour(H0); goal = H0; intro = performance.now() + 500; } else setHour(10.5);
  addEventListener('scroll', wake, { passive: true });
  let rw = 0; new ResizeObserver(() => { measure(); wake(); }).observe(document.body); addEventListener('resize', () => { if (innerWidth !== rw || wide.matches) { rw = innerWidth; measure(); wake(); } });
  [calm, wide, pin].forEach((m) => m.addEventListener('change', () => { $$('.facts li').forEach((l) => { l.style.opacity = ''; }); $$('.tags li').forEach((l) => { l.style.transform = ''; }); measure(); wake(); }));
  if (document.fonts) document.fonts.ready.then(() => { measure(); wake(); });
  document.addEventListener('visibilitychange', wake); wake();
})();
