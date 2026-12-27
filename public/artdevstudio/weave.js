// Узор ArtStudio: ковёр из деталей интерфейса. Каждая клетка — рабочая мелочь: переключатель, галочка, курсор.
// Клетки отвечают на курсор и касание, рисунок всегда симметричен относительно середины.
{
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const C = { w: '#5a0f2b', d: '#3d0a1e', r: '#d9214e', p: '#ffb0c8', m: '#fff1f3', t: '#2cc4b0', s: '#ffc233' };
  const F = '<path d="M0 0h40v40H0z" fill="none"/>';
  // рисунки клеток 40×40: f — цвет фигуры, g — цвет фона клетки
  const G = {
    toggle: (f, g) => `<rect x="5" y="12.500" width="30" height="15" rx="7.500" fill="${f}" class="lit"/><circle cx="27.500" cy="20" r="5" fill="${g}" class="slide home"/>`,
    check: (f, g) => `<rect x="8" y="8" width="24" height="24" rx="4" fill="${f}"/><path d="M13.500 20.500l5 5 8.500-10.500" fill="none" stroke="${g}" stroke-width="4" class="tick"/>`,
    cursor: f => `<g class="spin">${F}<path d="M20 5l13.500 29.500L20 27.500 6.500 34.500z" fill="${f}"/></g>`,
    bubble: (f, g) => `<path d="M6 8h28v20H19l-7 7v-7H6z" fill="${f}"/><g fill="${g}" class="pop">${F}<circle cx="13" cy="18" r="2.400"/><circle cx="20" cy="18" r="2.400"/><circle cx="27" cy="18" r="2.400"/></g>`,
    radio: (f, g) => `<circle cx="20" cy="20" r="15" fill="${f}"/><circle cx="20" cy="20" r="10" fill="${g}"/><circle cx="20" cy="20" r="5" fill="${f}" class="pop"/>`,
    slider: (f, g) => `<path d="M5 13h30M5 27h30" stroke="${f}" stroke-width="3.500"/><circle cx="13" cy="13" r="5.500" fill="${f}" class="slide"/><circle cx="27" cy="27" r="5.500" fill="${f}" class="back"/>`,
    star: (f, g) => `<g class="spin half">${F}<path d="M9.400 9.400h21.200v21.200H9.400z" fill="${f}"/><path d="M20 5l15 15-15 15L5 20z" fill="${f}"/><circle cx="20" cy="20" r="5" fill="${g}"/></g>`,
    petal: (f, g) => `<g class="spin half">${F}<path d="M20 20C8 18 6 10 6 6c4 0 12 2 14 14zM20 20C22 8 30 6 34 6c0 4-2 12-14 14zM20 20c12 2 14 10 14 14-4 0-12-2-14-14zM20 20C18 32 10 34 6 34c0-4 2-12 14-14z" fill="${f}"/></g>`,
    quarter: (f, g) => `<g class="spin">${F}<path d="M0 0h40A40 40 0 0 1 0 40z" fill="${f}"/><path d="M0 0h18A18 18 0 0 1 0 18z" fill="${g}"/></g>`,
    arcs: f => `<g class="spin" fill="none" stroke="${f}" stroke-width="5">${F}<path d="M0 34.500A34.500 34.500 0 0 0 34.500 0M0 22.500A22.500 22.500 0 0 0 22.500 0M0 10.500A10.500 10.500 0 0 0 10.500 0"/></g>`,
    heart: f => `<g class="pop">${F}<path d="M20 34C8 26 5 20 5 14.500 5 6 16 4 20 12c4-8 15-6 15 2.500C35 20 32 26 20 34z" fill="${f}"/></g>`,
    plus: f => `<g class="spin half">${F}<path d="M16 6h8v10h10v8H24v10h-8V24H6v-8h10z" fill="${f}"/></g>`,
    menu: f => `<g stroke="${f}" stroke-width="5"><path d="M6 11h28"/><path d="M6 20h18" class="slide less"/><path d="M6 29h28"/></g>`,
    window: (f, g) => `<path d="M5 8h30v24H5z" fill="${f}"/><path d="M5 14.500h30" stroke="${g}" stroke-width="2.500"/><path d="M10 20h9v7h-9z" fill="${g}" class="slide less"/>`,
    tooth: f => `<g class="flip">${F}<path d="M0 0h40L20 34z" fill="${f}"/></g>`,
    tunduk: (f, g) => `<g class="spin half">${F}<circle cx="20" cy="20" r="15" fill="${f}"/><path d="M8 14q12 7 24 0M8 26q12-7 24 0M14 8q7 12 0 24M26 8q-7 12 0 24" fill="none" stroke="${g}" stroke-width="3"/></g>`,
    peak: (f, g) => `<path d="M0 36L20 6l20 30z" fill="${f}"/><path d="M20 6l7 10.500-4 3-3-3-3 3-4-3z" fill="${g}" class="pop"/>`,
    dots: (f, g) => `<g fill="${f}">${[8, 17, 26].map(y => [8, 17, 26].map(x => `<path d="M${x} ${y}h6v6h-6z"${x === 17 && y === 17 ? ' class="pop"' : ''}/>`).join('')).join('')}</g>`,
    step: f => `<g class="flip side">${F}<path d="M4 36V26h10v-9h10V8h12v28z" fill="${f}"/></g>`,
    blank: () => ''
  };
  // наборы: пары [рисунок, фон, фигура, поворот]
  const SETS = {
    art: [['star', C.r, C.m], ['toggle', C.w, C.p], ['petal', C.p, C.w], ['check', C.t, C.d], ['radio', C.d, C.r], ['bubble', C.r, C.p], ['star', C.s, C.w], ['slider', C.w, C.t]],
    f30: [['check', '#c8f53a', '#14122f'], ['window', '#2b2759', '#fff'], ['dots', '#14122f', '#c8f53a'], ['toggle', '#ff5b6b', '#fff'], ['window', '#c8f53a', '#14122f'], ['plus', '#2b2759', '#8f8aff']],
    uz: [['star', '#7fe0dc', '#07414b'], ['petal', '#0b6d78', '#f2d9a4'], ['star', '#f2b84b', '#07414b'], ['quarter', '#1d49a8', '#7fe0dc'], ['petal', '#f6ecd8', '#0b6d78'], ['star', '#07414b', '#f2b84b']],
    kg: [['tunduk', '#ffd34d', '#b3262e'], ['peak', '#0f978a', '#fff'], ['peak', '#fff', '#0b7b70'], ['tunduk', '#b3262e', '#ffd34d'], ['petal', '#075c54', '#ffd34d'], ['peak', '#ffd34d', '#0b7b70']],
    hub: [['dots', '#fff', '#0b57c9'], ['radio', '#0a3f97', '#ff6a5e'], ['window', '#7db4ff', '#0a3f97'], ['dots', '#0a3f97', '#7db4ff'], ['radio', '#ff6a5e', '#fff'], ['check', '#0b57c9', '#fff']],
    fr: [['menu', '#a51670', '#fff'], ['window', '#1b1c2e', '#ff8fd0'], ['arcs', '#d9cff5', '#a51670'], ['menu', '#ffd9ee', '#1b1c2e'], ['heart', '#a51670', '#ffd9ee'], ['quarter', '#d9cff5', '#1b1c2e']],
    uh: [['plus', '#ffb48f', '#1b2f9e'], ['arcs', '#3a52d6', '#fff'], ['star', '#fff', '#3a52d6'], ['check', '#1a2350', '#ffb48f'], ['arcs', '#ffb48f', '#1a2350', 180], ['heart', '#3a52d6', '#ffb48f']],
    zi: [['step', '#0b5a43', '#ffc53d'], ['bubble', '#fff6dd', '#14211b'], ['step', '#ff8a3d', '#14211b'], ['plus', '#14211b', '#9ff0d2'], ['step', '#fff6dd', '#0b5a43'], ['star', '#0b5a43', '#fff6dd']]
  };
  const NS = 'http://www.w3.org/2000/svg';
  const cell = (n, x, y, s, a) => {
    const [k, g, f, rot = 0] = a, mir = x.dx > 0 || k === 'check' || k === 'window' || k === 'menu' ? 1 : -1, e = document.createElementNS(NS, 'g');
    e.setAttribute('class', 'c'); e.setAttribute('transform', `translate(${x.px} ${y}) scale(${s / 40})`);
    e.innerHTML = `<path d="M-.300-.300h40.600v40.600h-40.600z" fill="${g}"/><g transform="translate(${mir < 0 ? 40 : 0} 0) scale(${mir} 1)${rot ? ` rotate(${rot} 20 20)` : ''}">${G[k](f, g)}</g>`;
    n.appendChild(e); return e;
  };
  // рисунок большого ковра: e — ряд от края, i — номер вдоль края
  const RING = {
    0: i => i % 2 ? ['cursor', C.d, C.r] : ['cursor', C.r, C.p],
    1: i => [['star', C.p, C.r], ['toggle', C.w, C.t], ['petal', C.p, C.w], ['toggle', C.w, C.t], ['star', C.p, C.r], ['check', C.r, C.m], ['radio', C.s, C.w], ['check', C.r, C.m]][i % 8],
    2: i => [['quarter', C.d, C.r, 0], ['quarter', C.d, C.r, 270]][i % 2],
    3: i => [['bubble', C.w, C.p], ['plus', C.r, C.s], ['slider', C.w, C.t]][i % 3],
    4: i => [['heart', C.w, C.r], ['radio', C.w, C.p]][i % 2],
    5: i => ['plus', C.w, C.r]
  };
  const weave = box => {
    const mode = box.dataset.weave, W = box.clientWidth, H = box.clientHeight;
    if (!W || (box.W === W && (mode === 'strip' || Math.abs(box.H - H) < 30))) return;
    box.W = W; box.H = H;
    const small = W <= 860, want = +box.dataset.cell || (W < 640 ? 44 : small ? 56 : mode === 'strip' ? 64 : 62);
    let n = Math.max(5, Math.round(W / want)); if (n % 2 === 0) n++;
    const s = W / n, mid = (n - 1) / 2, rows = mode === 'strip' ? +box.dataset.rows || 1 : Math.ceil(H / s - .15);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${rows * s}`); svg.setAttribute('width', W); svg.setAttribute('height', rows * s); svg.setAttribute('aria-hidden', 'true');
    if (mode === 'strip') box.style.height = rows * s + 'px';
    const map = box.map = new Map();
    const put = (cx, cy, a) => a && map.set(cx + ',' + cy, cell(svg, { px: cx * s, dx: cx - mid || 1 }, cy * s, s, a));
    for (let y = 0; y < rows; y++) for (let x = 0; x < n; x++) {
      const ax = Math.abs(x - mid), side = mid - ax, down = rows - 1 - y;
      if (mode === 'strip') { const L = SETS[box.dataset.set] || SETS.art; put(x, y, L[(ax + y * 3) % L.length]); continue; }
      const mirror = mode === 'top' ? 99 : down, v = Math.min(mode === 'bottom' ? 99 : y, mirror);
      if (mode === 'rug') { const e = Math.min(side, v, 5), a = [...(RING[e] || RING[5])(side <= v ? Math.abs(y - (rows - 1) / 2) | 0 : ax)]; if (!e) a[3] = side > v ? (down === v ? 180 : 0) : 90; put(x, y, side === v && !e ? ['star', C.s, C.w] : a); continue; }
      // поле для текста свободно: по бокам кайма, в углах ступени
      const wide = small ? 0 : W > 1500 ? 4 : W > 1000 ? 3 : 2, corner = (small ? 4 : Math.min(W < 1180 ? 4 : 5, mid - 3)) - v;
      const full = v < (small ? 1 : 1);
      if (!(full || side < Math.max(wide, corner))) continue;
      const e = Math.min(side, v, 5), i = side <= v ? Math.abs(y - (rows - 1) / 2) | 0 : ax;
      const a = [...(RING[e] || RING[5])(i)];
      if (e === 0 && v < side) a[3] = down === v ? 180 : 0; else if (e === 0) a[3] = 90;
      put(x, y, a);
    }
    if (mode === 'hero' && !box.done && !calm) map.forEach(c => c.classList.add('on'));  // первая волна приводит узор в порядок
    box.replaceChildren(svg); box.s = s; box.n = n; box.rows = rows;
  };
  const at = (box, e) => { const r = box.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / box.s), Math.floor((e.clientY - r.top) / box.s)]; };
  const flip = (c, d = 0, to) => { if (!c) return; c.style.setProperty('--dl', d + 'ms'); c.classList.toggle('on', to); };
  // отозвались и вернулись: узор всегда приходит в порядок
  const wink = (c, d = 0) => { if (!c) return; flip(c, d, true); clearTimeout(c.back); c.back = setTimeout(() => flip(c, 0, false), d + 1100); };
  // волна от клетки: детали по очереди переключаются
  const ripple = (box, x, y, far = 99, to) => box.map.forEach((c, k) => { const [a, b] = k.split(',').map(Number), d = Math.hypot(a - x, b - y); if (d < far) to === false ? flip(c, d * 45, false) : wink(c, d * 45); });
  const boxes = [...document.querySelectorAll('[data-weave]')];
  const ro = new ResizeObserver(es => es.forEach(e => weave(e.target)));
  boxes.forEach(box => {
    weave(box); ro.observe(box);
    const host = box.closest('[data-host]') || box; let was = '';
    // кайма проекта собирается, когда до неё долистали
    if (box.dataset.weave === 'strip' && !calm) { box.map.forEach(c => c.classList.add('on')); const io = new IntersectionObserver(e => { if (e[0].isIntersecting) { io.disconnect(); ripple(box, (box.n - 1) / 2, 0, 99, false); } }, { rootMargin: '0px 0px -12% 0px' }); io.observe(box); }
    host.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const k = at(box, e).join(); if (k !== was) { was = k; wink(box.map.get(k)); } });
    host.addEventListener('click', e => { if (e.target.closest('a,button,input,.stage')) return; const [x, y] = at(box, e); if (box.map.has(x + ',' + y)) ripple(box, x, y, box.dataset.weave === 'strip' ? 99 : 9); });
  });
  // одна волна при открытии, дальше ковёр живёт спокойно: изредка меняется пара клеток слева и справа
  const first = document.querySelector('[data-weave=hero]');
  if (first && !calm) {
    setTimeout(() => { first.done = true; ripple(first, (first.n - 1) / 2, first.rows / 3, 99, false); }, 350);
    let seen = true; new IntersectionObserver(e => seen = e[0].isIntersecting).observe(first);
    setInterval(() => {
      if (!seen || document.hidden) return;
      const k = [...first.map.keys()], [x, y] = k[Math.random() * k.length | 0].split(',').map(Number);
      wink(first.map.get(x + ',' + y)); if (x * 2 !== first.n - 1) wink(first.map.get(first.n - 1 - x + ',' + y));
    }, 1400);
  }
  self.weaveRipple = () => first && ripple(first, (first.n - 1) / 2, first.rows / 3);
  // отдельные значки в тексте страницы
  document.querySelectorAll('.gl').forEach(e => { const [k, g, f] = e.dataset.g.split(' '); e.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M0 0h40v40H0z" fill="${g}"/>${G[k](f, g)}</svg>`; });
}
