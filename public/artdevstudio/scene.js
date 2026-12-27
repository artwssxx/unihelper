// Объёмные сцены. Модели сделаны в Blender и лежат в models/*.json (обычный glTF, буфер внутри).
// Один WebGL-рендерер рисует все сцены по очереди и копирует кадр в canvas каждой сцены.
// Если WebGL недоступен, остаются готовые рендеры из Blender (img.poster).
{
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ROOT = document.documentElement.dataset.root || '';  // папка с моделями и картинками
  const AIR = 1.28;
  const stages = [];
  let gl = null, env = null, raf = 0, last = 0;

  const start = () => {
    if (!self.THREE || !THREE.GLTFLoader) return;
    try { gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch (e) { return; }
    gl.outputEncoding = THREE.sRGBEncoding;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.setClearColor(0, 0);
    gl.domElement.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); raf = 0; gl = null; stages.forEach(s => s.el.classList.remove('live')); });
    const pm = new THREE.PMREMGenerator(gl);
    env = pm.fromScene(new THREE.RoomEnvironment(), .04).texture;
    document.querySelectorAll('.stage').forEach(setup);
    document.addEventListener('visibilitychange', () => { last = 0; wake(); });
  };

  // glTF с буфером внутри превращаем в GLB, чтобы загрузчику не нужны были другие адреса
  const toGlb = json => {
    const b64 = json.buffers[0].uri.split(',')[1], raw = atob(b64), n = raw.length, binLen = (n + 3) & ~3;
    const extras = json.asset.extras || {};
    delete json.buffers[0].uri;
    const head = new TextEncoder().encode(JSON.stringify(json)), headLen = (head.length + 3) & ~3;
    const out = new ArrayBuffer(28 + headLen + binLen), v = new DataView(out), u = new Uint8Array(out);
    v.setUint32(0, 0x46546C67, true); v.setUint32(4, 2, true); v.setUint32(8, out.byteLength, true);
    v.setUint32(12, headLen, true); v.setUint32(16, 0x4E4F534A, true); u.fill(32, 20, 20 + headLen); u.set(head, 20);
    v.setUint32(20 + headLen, binLen, true); v.setUint32(24 + headLen, 0x004E4942, true);
    for (let i = 0, o = 28 + headLen; i < n; i++) u[o + i] = raw.charCodeAt(i);
    return { glb: out, extras };
  };

  const setup = el => {
    const s = { el, cv: el.querySelector('canvas'), yaw: 0, vy: 0, pitch: 0, t: 0, seen: false, near: false, ready: false, idle: 0, drag: null, spin: 0, w: 0, h: 0 };
    s.cx = s.cv.getContext('2d');
    stages.push(s); el.stage = s;
    const io = new IntersectionObserver(es => es.forEach(e => {
      s.near = e.isIntersecting;
      if (s.near && !s.loading) load(s);
      wake();
    }), { rootMargin: '500px 0px' });
    io.observe(el);
    const vis = new IntersectionObserver(es => es.forEach(e => { s.on = e.isIntersecting; if (e.intersectionRatio > .3) s.seen = true; wake(); }), { threshold: [0, .31] });
    vis.observe(el);
    const ro = new ResizeObserver(() => { fit(s); wake(); });
    ro.observe(el);
    el.addEventListener('pointerdown', e => { if (e.button) return; settle(s); s.drag = { x: e.clientX, y: e.clientY, at: e.timeStamp }; s.vy = 0; el.setPointerCapture(e.pointerId); el.classList.add('held'); });
    el.addEventListener('pointermove', e => {
      if (!s.drag) return;
      const dx = e.clientX - s.drag.x, dy = e.clientY - s.drag.y;
      const sec = Math.max(.008, (e.timeStamp - s.drag.at) / 1000);
      s.drag.x = e.clientX; s.drag.y = e.clientY; s.drag.at = e.timeStamp;
      s.yaw += dx * .009; s.vy = clamp(dx * .009 / sec, -7, 7); s.idle = 0;
      if (e.pointerType === 'mouse') s.pitch = clamp(s.pitch + dy * .005, -.35, .75);
      if (Math.abs(dx) > 2) document.body.classList.add('spun');
      wake();
    });
    const end = e => { if (s.drag && e.timeStamp - s.drag.at > 90) s.vy = 0; s.drag = null; el.classList.remove('held'); wake(); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', e => {
      const d = { ArrowLeft: -1.3, ArrowRight: 1.3 }[e.key];
      if (d) { settle(s); if (calm) s.yaw += d / 3; else s.vy += d; s.idle = 0; e.preventDefault(); wake(); }
    });
  };

  const load = async s => {
    s.loading = true;
    try {
      const res = await fetch(ROOT + 'models/' + s.el.dataset.model + '.json');
      if (!res.ok) throw new Error('model ' + res.status);
      const { glb, extras } = toGlb(await res.json());
      const g = await new Promise((ok, no) => new THREE.GLTFLoader().parse(glb, '', ok, no));
      build(s, g, extras);
      if (s.el.dataset.screens) await screens(s, +s.el.dataset.at || 0);
      s.ready = true;
      // модель уже на экране: подменяем картинку без рывка; ещё не видна: проиграем сборку сцены
      if (calm || s.seen) { s.t = s.x.intro; s.seen = true; }
      fit(s); draw(s, 0);
      s.el.classList.add('live');
      wake();
    } catch (e) { console.warn('3D', s.el.dataset.model, e); }
  };

  const build = (s, g, x) => {
    const sc = s.scene = new THREE.Scene();
    sc.environment = env;
    const T = s.target = new THREE.Vector3(...x.target);
    s.x = x;
    s.pivot = new THREE.Group(); s.pivot.position.set(T.x, 0, T.z);
    g.scene.position.set(-T.x, 0, -T.z);
    s.pivot.add(g.scene); sc.add(s.pivot);
    g.scene.updateMatrixWorld(true);
    let from = null;
    g.scene.traverse(o => {
      if (o.isCamera) from = o.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(T.x, 0, T.z));
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      const m = o.material;
      m.envMapIntensity = .5;
      if (m.name === 'screen' || m.name === 'phone') { o.castShadow = o.receiveShadow = false; (s.glass = s.glass || {})[m.name] = o; o.material = new THREE.MeshBasicMaterial({ color: 0x2a2a33 }); }
    });
    const d = from.sub(T);
    s.r = d.length(); s.az = Math.atan2(d.x, d.z); s.el0 = Math.asin(d.y / s.r);
    s.cam = new THREE.PerspectiveCamera(x.fov, 1, .1, 80);
    const key = new THREE.DirectionalLight(0xffffff, .8);
    key.position.set(-4.2, 7.4, 5.2);
    key.target.position.set(0, .6, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
    key.shadow.bias = -.0006; key.shadow.normalBias = .02; key.shadow.radius = 4.5;
    const fill = new THREE.DirectionalLight(0xffffff, .14);
    fill.position.set(6, 4, 2);
    sc.add(key, key.target, fill);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: .17 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = +s.el.dataset.floor || 0; floor.receiveShadow = true;
    sc.add(floor);
    if (g.animations.length) {
      s.mixer = new THREE.AnimationMixer(g.scene);
      g.animations.forEach(a => { a.duration = x.end + .1; s.mixer.clipAction(a).play(); });
    }
  };

  const tex = {};
  const texture = src => tex[src] = tex[src] || (async () => {
    const b = await (await fetch(ROOT + src)).blob(), im = await createImageBitmap(b);
    const t = new THREE.Texture(im);
    t.flipY = false; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; t.needsUpdate = true;
    return t;
  })();
  const screens = async (s, i) => {
    const [a, b] = s.el.dataset.screens.split(' ')[i].split(',');
    const [ta, tb] = await Promise.all([texture('img/' + a + '.jpg'), texture('img/' + b + '.jpg')]);
    for (const [k, t] of [['screen', ta], ['phone', tb]]) { const m = s.glass[k].material; m.map = t; m.color.set(0xffffff); m.needsUpdate = true; }
  };
  // смена проекта на ноутбуке: полный оборот, картинка меняется, пока экран отвёрнут
  self.showScreen = async (el, i) => {
    const s = el.stage;
    el.dataset.at = i;
    if (!s || !s.ready) return;
    const n = s.n = (s.n || 0) + 1;
    const src = el.dataset.screens.split(' ')[i].split(',');
    await Promise.all(src.map(x => texture('img/' + x + '.jpg')));
    if (n !== s.n) return;
    if (calm) { await screens(s, i); wake(); return; }
    settle(s);
    s.from = Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw)); s.lean = s.pitch; s.vy = 0;
    s.spin = .0001; s.swap = i; wake();
  };

  // оборот прервали рукой: сразу ставим новую картинку и продолжаем с этого места
  const settle = s => {
    if (!s.spin) return;
    s.yaw = s.pivot.rotation.y; s.spin = 0;
    if (s.swap != null) { screens(s, s.swap); s.swap = null; }
  };

  const fit = s => {
    const r = Math.min(devicePixelRatio || 1, 2), w = Math.round(s.cv.clientWidth * r), h = Math.round(s.cv.clientHeight * r);
    if (!w || !h || (w === s.w && h === s.h)) return;
    s.w = s.cv.width = w; s.h = s.cv.height = h;
    if (!s.cam) return;
    aspect(s);
    draw(s, 0);
  };
  const aspect = s => {
    // холст шире сцены на AIR, чтобы модель не обрезалась при повороте
    const a = s.w / s.h, k = Math.tan(s.x.fov * Math.PI / 360) * AIR / (+s.el.dataset.zoom || 1);
    s.cam.aspect = a; s.cam.fov = Math.atan(a >= 1 ? k : k / a) * 360 / Math.PI; s.cam.updateProjectionMatrix();
  };

  const size = { w: 0, h: 0 };
  const draw = (s, dt) => {
    if (!gl || !s.scene || !s.w) return;
    if (s.cam.aspect !== s.w / s.h) aspect(s);
    if (s.seen && !calm) s.t += dt;
    if (s.mixer) { const { intro, end } = s.x; s.mixer.setTime(s.t < intro ? s.t : intro + (s.t - intro) % (end - intro)); }
    if (!s.drag) { s.yaw += s.vy * dt; s.vy *= Math.pow(.05, dt); if (Math.abs(s.vy) < .01) s.vy = 0; s.idle += dt; }
    let turn = 0;
    if (s.spin) {
      s.spin = Math.min(1, s.spin + dt / 1.15);
      const e = s.spin < .5 ? 4 * s.spin ** 3 : 1 - ((2 - 2 * s.spin) ** 3) / 2;
      turn = e * Math.PI * 2;
      s.yaw = s.from * (1 - e); s.pitch = s.lean * (1 - e);  // к концу оборота экран смотрит на зрителя
      if (s.swap != null && e > .5) { screens(s, s.swap); s.swap = null; }
      if (s.spin >= 1) { s.spin = 0; turn = 0; }
    }
    const b = s.el.getBoundingClientRect(), off = clamp((b.top + b.height / 2) / innerHeight - .5, -1, 1);
    const sway = calm ? 0 : Math.sin(s.t * .5) * .1 * clamp(s.idle, 0, 1) + off * -.45;
    s.pivot.rotation.y = s.yaw + sway + turn;
    const el = clamp(s.el0 + s.pitch, .04, 1.35), c = Math.cos(el) * s.r;
    s.cam.position.set(s.target.x + Math.sin(s.az) * c, s.target.y + Math.sin(el) * s.r, s.target.z + Math.cos(s.az) * c);
    s.cam.lookAt(s.target);
    if (s.w > size.w || s.h > size.h) { size.w = Math.max(s.w, size.w); size.h = Math.max(s.h, size.h); gl.setSize(size.w, size.h, false); }
    gl.setViewport(0, 0, s.w, s.h); gl.setScissor(0, 0, s.w, s.h); gl.setScissorTest(true);
    gl.render(s.scene, s.cam);
    s.cx.clearRect(0, 0, s.w, s.h);
    s.cx.drawImage(gl.domElement, 0, size.h - s.h, s.w, s.h, 0, 0, s.w, s.h);
  };

  const loop = now => {
    raf = 0;
    const dt = last ? Math.min(.12, (now - last) / 1000) : .016;
    last = now;
    let busy = false;
    for (const s of stages) if (s.ready && s.on) { draw(s, dt); busy = busy || !calm || s.drag || s.vy; }
    if (busy) wake(); else last = 0;
  };
  const wake = () => { if (!raf && gl && !document.hidden) raf = requestAnimationFrame(loop); };

  start();
}
