// Экскурсия: рассказчик ведёт по странице. Она сама листается, модели крутятся, курсор студии нажимает на примеры.
// Тексты и время фраз лежат в tour-data.js, звук в voice/*.mp3. Без звука экскурсия идёт по часам и с подписями.
{
  const T = self.TOUR, html = document.documentElement, ROOT = html.dataset.root || '';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
  const box = $('#tour'), line = $('#tline'), guide = $('#guide'), playB = $('#tplay'), muteB = $('#tmute');
  const audio = new Audio(); audio.preload = 'auto';
  let on = false, run = false, ch = 0, t = 0, fired = 0, plan = [], mode = 'clock', raf = 0, last = 0, seq = 0;
  let scroll = null, view = null, aim = null, cur = { x: 0, y: 0 }, before = null, lock = null, ahead = null, opener = null;

  // ── прокрутка: цель пересчитывается на ходу, учитываем шапку и плеер
  const room = () => { const b = $('.bar'), top = getComputedStyle(b).position === 'sticky' ? b.offsetHeight : 0; return [top, innerHeight - box.offsetHeight - (innerWidth > 860 ? 24 : 0)]; };
  const goalY = (sel, how) => {
    const e = $(sel); if (!e) return scrollY;
    const r = e.getBoundingClientRect(), [a, b] = room(), y = scrollY;
    if (how === 'bottom') return y + r.bottom - b + 12;
    if (how === 'center' && r.height < b - a) return y + r.top - a - (b - a - r.height) / 2;
    return y + r.top - a;
  };
  const look = (sel, how = 'center', dur) => () => {
    view = [sel, how];
    if (calm) return scrollTo(0, goalY(sel, how));
    const d = Math.abs(goalY(sel, how) - scrollY);
    scroll = { sel, how, from: scrollY, k: 0, dur: dur || Math.min(2.6, .9 + d / 3500) };
  };
  // ── курсор-рассказчик
  const at = (e, fx = .5, fy = .6) => { const r = e.getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; };
  const point = (sel, fx, fy) => () => { const e = typeof sel === 'string' ? $(sel) : sel; if (e) aim = [e, fx, fy]; guide.classList.toggle('seen', !!e); };
  const tap = () => { guide.classList.remove('tap'); void guide.offsetWidth; guide.classList.add('tap'); };
  const press = (time, sel, fx) => [[time, point(sel, fx)], [time + .85, () => { tap(); $(sel)?.click(); }]];
  const turn = (time, id, v) => [[time, point(id, .12)], [time + .85, () => { tap(); set(id, v); }]];
  const set = (id, v) => { const e = $(id); if ((e.getAttribute('aria-checked') || e.getAttribute('aria-pressed')) !== String(v)) e.click(); };
  const show = sel => () => { all('.show').forEach(e => e.classList.remove('show')); if (sel) $(sel)?.classList.add('show'); };
  const reel = (id, n) => () => { const r = $(id + ' .reel'), f = r.children[n]; if (f) r.scrollTo({ left: f.offsetLeft - r.offsetLeft - parseFloat(getComputedStyle(r).paddingLeft), behavior: calm ? 'auto' : 'smooth' }); };
  const type = (time, sel, steps) => steps.map((v, i) => [time + i * .13, () => { const e = $(sel); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }]);
  const list = (sel, from, to) => all(sel).map((e, i, a) => [from + (to - from) * i / a.length, point(e, .02, .5)]);
  const grow = () => { if (!calm) all('.meter i').forEach((e, i) => { e.style.transformOrigin = '0 0'; e.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 1500, delay: i * 250, fill: 'backwards', easing: 'cubic-bezier(.3,.8,.3,1)' }); }); };
  // проект: сначала модель и суть, потом лента экранов
  const project = (id, from, to, n = 3) => [[0, look(id, 'top')], [1.2, point(id + ' .stage', .5, .8)], [from, look(id + ' .shots')], [from + .5, point(id + ' .win', .5, .8)],
    ...Array.from({ length: n }, (_, i) => [from + 1.4 + (to - from - 1.8) * i / n, reel(id, i + 1)])];

  // ── что происходит в каждой главе: [секунда, действие]; s(i) — начало фразы, e — конец главы
  const PLAN = {
    top: (s, e) => [[0, look('#top', 'top')], [.4, () => self.weaveRipple?.()], [s(1), point('h1', .5, .9)], [s(2), look('#pick', 'bottom')], [s(2) + 1.2, point('#laptop', .2, .75)],
      [s(3), () => self.weaveRipple?.()], [s(3) + 3.4, point('#laptop', .3, .78)], [s(3) + 5, point('#laptop', .72, .72)], ...press(s(4) - .5, '#pick button:nth-child(2)'), ...press(s(4) + 1.7, '#pick button:nth-child(4)')],
    services: (s, e) => [[0, look('#services', 'top')], ...[s(1), s(1) + 1.3, s(1) + 2.3, s(1) + 3.6, s(2), s(3), s(3) + 1.3, s(4)].flatMap((x, i) => { const r = `.serv li:nth-child(${i + 1}) a`; return [[x, show(r)], [x, look(r, 'center', 1)], [x, point(r + ' .gl', .7, .7)]]; })],
    care: (s, e) => [[0, look('#care', 'top')], [s(1) - .3, look('.b-map')], ...press(s(1) + .8, '#plan button:nth-child(3)'), ...press(s(2) - .2, '#plan button:nth-child(2)'),
      [s(3) - .3, look('.b-tel')], ...turn(s(3) + .3, '#tel', false), ...turn(s(3) + 2.4, '#tel', true),
      [s(4) - .3, look('.b-err')], [s(4) + .4, point('#mail', .55, .7)], ...type(s(4) + 2.4, '#mail', ['anna.mail.r', 'anna.mail', 'anna.', 'anna', 'anna@', 'anna@ma', 'anna@mail', 'anna@mail.', 'anna@mail.ru']),
      [s(5) - .3, look('.b-night')], ...turn(s(5), '#dark', true), [s(6) - .3, look('.b-copy')], ...turn(s(6) - .1, '#plain', false), ...turn(s(6) + 1.3, '#plain', true), [s(6) + 2.6, look('.b-btn')], ...press(s(6) + 2.8, '#reply', .3)],
    turnkey: (s, e) => [[0, look('#turnkey .stage')], [.8, point('#turnkey .stage', .8, .55)], [s(1), look('#turnkey .two')], ...list('#turnkey .two li', s(1) + 1.6, s(2) - .3), [s(2), look('#turnkey .stage')], [s(2) + .4, point('#turnkey .stage', .84, .55)]],
    'fintech-2030': (s, e) => [[0, look('#work', 'top')], [.3, point('#work h2', .5, 1)], [s(1) - .2, look('#fintech-2030', 'top')], [s(1) + .8, point('#fintech-2030 .stage', .6, .5)], [s(2) + 1.6, look('#fintech-2030 .shots')], [s(2) + 2, reel('#fintech-2030', 2)], [s(2) + 2.6, point('#fintech-2030 figure:nth-child(3) .win', .5, .6)], [s(3) + 2.4, look('#fintech-2030 .stage')], [s(3) + 3, point('#fintech-2030 .stage', .55, .6)]],
    'cafdf-uzbekistan': (s, e) => [...project('#cafdf-uzbekistan', s(1) - 1.4, e, 2), [s(1) + 1, reel('#cafdf-uzbekistan', 4)], [s(1) + 1.6, point('#cafdf-uzbekistan figure:nth-child(5) .win', .5, .7)]],
    'cafdf-kyrgyzstan': (s, e) => project('#cafdf-kyrgyzstan', s(1) - .4, e, 2),
    cafdf: (s, e) => project('#cafdf', s(1) - .2, e, 2),
    'fintech-retail': (s, e) => project('#fintech-retail', e * .52, e, 2),
    unihelper: (s, e) => project('#unihelper', s(1) + .2, e, 4),
    zina: (s, e) => project('#zina', s(1) + .6, e, 3),
    brand: (s, e) => [[0, look('#brand', 'top')], [s(1), innerWidth > 860 ? look('.brand .stage') : look('#brand', 'top')], [s(1) + .4, point('.brand .stage', .6, .5)], [s(3) - .4, look('.tiles', 'top')], [s(3) + .4, point('.tiles article h3', .4, 1)], [s(3) + 2.2, look('.tiles', 'bottom', 2.6)], [s(3) + 2.6, point('.tiles .zi h3', .5, 1)]],
    fast: (s, e) => [[0, look('.fast', 'top')], [s(1) - .2, look('.meter')], [s(1) + .3, grow], [s(1) + .8, point('.meter div:nth-child(1) i', .9, .6)], [s(1) + 4.4, point('.meter .now i', .9, .6)]],
    admin: (s, e) => [[0, look('#admin', 'top')], [.8, point('#admin .stage', .5, .6)], [s(1) - .3, look('#admin .two')], ...list('#admin .two li', s(1), s(2) + .6), [s(2) + .8, look('#admin .stage')], [s(2) + 1, point('#admin .stage', .3, .6)]],
    order: (s, e) => [[0, look('#how', 'top')], [s(1) - .2, look('#kind')], ...press(s(1) + .2, '#kind button:nth-child(1)', .2), ...press(s(1) + 1.7, '#feat button:nth-child(4)', .2), [s(2) - .5, look('#order .side', 'bottom')], [s(2) + .2, point('#send', .8)], [s(3) + .6, () => self.weaveRipple?.()]]
  };

  // ── главы
  const load = (i, go = true) => {
    ch = i; t = 0; fired = 0; seq++;
    const c = T[i], s = n => (c.s[n] || c.s[c.s.length - 1])[0];
    plan = PLAN[c.id](s, c.dur).sort((a, b) => a[0] - b[0]);
    show('')(); aim = null; guide.classList.remove('seen');
    all('#tbar i').forEach((e, n) => { e.style.setProperty('--p', n < i ? 1 : 0); e.classList.toggle('now', n === i); });
    mode = 'audio'; audio.src = ROOT + 'voice/' + c.f;
    if (T[i + 1]) { ahead = new Audio(); ahead.preload = 'auto'; ahead.src = ROOT + 'voice/' + T[i + 1].f; }
    say(0); if (go) play();
  };
  const say = n => { const x = T[ch].s[n][1]; if (line.textContent !== x) line.textContent = x; };
  const play = () => {
    run = true; box.classList.add('run'); self.touring = true; html.style.scrollBehavior = 'auto';
    playB.setAttribute('aria-label', 'Пауза'); last = 0;
    if (mode === 'audio') { const n = seq, p = audio.play(); if (p) p.catch(() => { if (n === seq && run) mode = 'clock'; }); }
    navigator.wakeLock?.request('screen').then(w => lock = w, () => {});
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const pause = () => {
    run = false; box.classList.remove('run'); self.touring = false; audio.pause(); scroll = null; html.style.scrollBehavior = '';
    playB.setAttribute('aria-label', 'Продолжить'); guide.classList.remove('seen'); lock?.release().catch(() => {}); lock = null;
  };
  const resume = () => { if (view) look(...view)(); play(); };
  const keep = () => ({ on: all('#kind button,#feat button').map(b => b.getAttribute('aria-pressed')), sw: ['#tel', '#dark', '#plain'].map(i => $(i).getAttribute('aria-checked')), mail: $('#mail').value });
  // всё, что нажал рассказчик, возвращаем как было
  const restore = () => {
    if (!before) return;
    all('#kind button,#feat button').forEach((b, i) => { if (b.getAttribute('aria-pressed') !== before.on[i]) b.click(); });
    ['#tel', '#dark', '#plain'].forEach((i, n) => set(i, before.sw[n]));
    const m = $('#mail'); if (m.value !== before.mail) { m.value = before.mail; m.dispatchEvent(new Event('input', { bubbles: true })); }
    $('#plan .mine')?.click(); before = null;
  };
  const start = e => {
    if (on) { if (run) pause(); else if (box.classList.contains('done')) begin(); else resume(); return; }
    opener = e.currentTarget; on = true; box.hidden = false; html.classList.add('touring');
    const r = opener.getBoundingClientRect(); cur = { x: r.left + 30, y: r.top + 30 };
    begin(); playB.focus({ preventScroll: true });
  };
  const begin = () => { box.classList.remove('done'); if (!before) before = keep(); load(0); };
  const finish = () => { pause(); box.classList.add('done'); line.textContent = 'Это была ArtStudio. Расскажите о своей идее, ответим в Telegram.'; all('#tbar i').forEach(e => e.style.setProperty('--p', 1)); restore(); };
  const close = () => { pause(); on = false; audio.removeAttribute('src'); box.hidden = true; box.classList.remove('done'); html.classList.remove('touring'); show('')(); restore(); opener?.focus({ preventScroll: true }); };
  const next = d => { const n = ch + d; if (n < 0) return load(0); if (n >= T.length) return finish(); box.classList.remove('done'); load(n); };

  const frame = now => {
    raf = 0; if (!run) return;
    const dt = last ? Math.min(.3, (now - last) / 1000) : .016; last = now;
    const c = T[ch];
    t = mode === 'audio' ? audio.currentTime : t + dt;
    while (fired < plan.length && plan[fired][0] <= t) plan[fired++][1]();
    let n = 0; c.s.forEach((x, i) => { if (x[0] <= t + .05) n = i; }); say(n);
    $('#tbar .now')?.style.setProperty('--p', Math.min(1, t / c.dur));
    if (scroll) {
      scroll.k = Math.min(1, scroll.k + dt / scroll.dur);
      const k = scroll.k, e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
      scrollTo(0, scroll.from + (goalY(scroll.sel, scroll.how) - scroll.from) * e);
      if (k === 1) scroll = null;
    }
    if (aim) {
      const [x, y] = at(...aim), f = calm ? 1 : 1 - Math.pow(.004, dt), [, b] = room();
      cur.x += (Math.max(12, Math.min(innerWidth - 30, x)) - cur.x) * f; cur.y += (Math.max(12, Math.min(b - 10, y)) - cur.y) * f;
      guide.style.transform = `translate(${cur.x.toFixed(1)}px,${(cur.y + (calm ? 0 : Math.sin(now / 420) * 3)).toFixed(1)}px)`;
    }
    if (mode === 'clock' ? t >= c.dur : audio.ended) next(1);
    if (run && !raf) raf = requestAnimationFrame(frame);
  };

  audio.addEventListener('error', () => { if (run && audio.getAttribute('src')) { mode = 'clock'; } });
  all('[data-tour]').forEach(b => b.addEventListener('click', start));
  playB.addEventListener('click', start);
  $('#tprev').addEventListener('click', () => next(t > 3 ? 0 : -1));
  $('#tnext').addEventListener('click', () => next(1));
  $('#tclose').addEventListener('click', close);
  muteB.addEventListener('click', () => { audio.muted = !audio.muted; muteB.setAttribute('aria-pressed', audio.muted); });
  // человек сам взялся листать: уступаем и ждём
  const mine = e => { if (run && !box.contains(e.target)) pause(); };
  addEventListener('wheel', mine, { passive: true }); addEventListener('touchmove', e => { if (!e.target.closest?.('.stage,.reel')) mine(e); }, { passive: true });
  addEventListener('keydown', e => { if (!on) return; if (e.key === 'Escape') close(); else if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key) && !e.target.closest?.('input')) mine(e); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && run) pause(); });
}
