(() => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ---------------------------------------------------------------- portrait: sampled out of noise */
  const cv = document.getElementById("denoise");
  const ctx = cv.getContext("2d");
  const detect = document.querySelector(".detect");
  const small = document.createElement("canvas");
  const sctx = small.getContext("2d", { willReadFrequently: true });
  const img = new Image();
  img.src = "assets/img/portrait.jpg";
  let running = null;

  function draw(t) {
    const W = cv.width;
    const block = Math.max(1, Math.round(1 + t * t * 44));
    const n = Math.ceil(W / block);
    small.width = n;
    small.height = n;
    sctx.drawImage(img, 0, 0, n, n);
    if (t > 0.01) {
      const d = sctx.getImageData(0, 0, n, n);
      const a = d.data;
      const k = Math.pow(t, 0.75);
      for (let i = 0; i < a.length; i += 4) {
        a[i] = a[i] * (1 - k) + Math.random() * 255 * k;
        a[i + 1] = a[i + 1] * (1 - k) + Math.random() * 255 * k;
        a[i + 2] = a[i + 2] * (1 - k) + Math.random() * 255 * k;
      }
      sctx.putImageData(d, 0, 0);
    }
    ctx.imageSmoothingEnabled = block < 3;
    ctx.drawImage(small, 0, 0, W, W);
  }

  function sample(from = 1, ms = 2400) {
    if (reduce) { draw(0); detect.classList.add("on"); return; }
    cancelAnimationFrame(running);
    detect.classList.remove("on");
    const start = performance.now();
    const step = (now) => {
      const e = clamp((now - start) / ms);
      const t = from * (1 - (1 - Math.pow(1 - e, 3)));
      draw(t);
      if (e < 1) running = requestAnimationFrame(step);
      else setTimeout(() => detect.classList.add("on"), 250);
    };
    running = requestAnimationFrame(step);
  }

  img.onload = () => {
    draw(1);
    setTimeout(() => sample(1, 2600), 350);
  };
  let last = 0;
  cv.parentElement.addEventListener("mouseenter", () => {
    const now = Date.now();
    if (now - last > 1500) { last = now; sample(0.75, 1500); }
  });

  /* ---------------------------------------------------------------- reveal on scroll */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    });
  }, { threshold: 0.18, rootMargin: "0px 0px -6% 0px" });
  document.querySelectorAll(".reveal, .sec-head, .job, .edu-card").forEach((el) => {
    if (!el.closest(".hero")) io.observe(el);
  });

  /* ---------------------------------------------------------------- statement lights up word by word */
  const st = document.querySelector("[data-words]");
  st.innerHTML = st.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(" ");
  const words = [...st.querySelectorAll(".w")];

  /* ---------------------------------------------------------------- journey: a real map you can explore */
  const stage = document.getElementById("stage");
  const svg = document.getElementById("map");
  const STOPS = JSON.parse(document.getElementById("stops").textContent);
  const VB = svg.viewBox.baseVal;
  const FULL = [0, 0, VB.width, VB.height];
  const arcs = document.getElementById("arcs");
  const NS = "http://www.w3.org/2000/svg";
  const card = document.getElementById("stopCard");
  const trav = document.getElementById("trav");
  const list = document.getElementById("stopList");
  let vb = FULL.slice();
  let token = 0;
  let active = -1;

  // gradient for the route
  svg.insertAdjacentHTML("afterbegin", '<defs><linearGradient id="segGrad" x1="0" x2="1"><stop offset="0" stop-color="#FF77C8"/><stop offset=".5" stop-color="#8B7CFF"/><stop offset="1" stop-color="#3DD6F5"/></linearGradient></defs>');

  // route segments: gentle arcs between stops, the two London–Hyderabad legs bend opposite ways
  const bends = [-0.22, 0.16, -0.16, 0.35];
  const segs = STOPS.slice(1).map((s, i) => {
    const a = STOPS[i], b = s;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const dx = b.x - a.x, dy = b.y - a.y;
    const k = bends[i] || 0.2;
    const cx = mx - dy * k, cy = my + dx * k;
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", `M${a.x} ${a.y} Q${cx} ${cy} ${b.x} ${b.y}`);
    p.setAttribute("pathLength", "1");
    p.setAttribute("class", "seg");
    arcs.appendChild(p);
    return p;
  });

  // pins: one per place (London appears twice on the route)
  const places = [];
  STOPS.forEach((s, i) => {
    let pl = places.find((p) => p.x === s.x && p.y === s.y);
    if (!pl) { pl = { x: s.x, y: s.y, city: s.city, stops: [] }; places.push(pl); }
    pl.stops.push(i);
  });
  const pins = document.getElementById("pins");
  const countryTags = JSON.parse(document.getElementById("countries").textContent).map((c) => {
    const el = document.createElement("span");
    el.className = "country";
    el.textContent = c.name;
    pins.appendChild(el);
    return { ...c, el };
  });
  places.forEach((pl) => {
    const b = document.createElement("button");
    b.className = "pin";
    b.type = "button";
    b.tabIndex = -1;
    b.innerHTML = `<i></i><b>${pl.city}</b>`;
    b.addEventListener("click", () => {
      const next = pl.stops.find((i) => i > active) ?? pl.stops[0];
      user(); show(next, true);
    });
    pins.appendChild(b);
    pl.el = b;
  });

  // stop list
  STOPS.forEach((s, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<button type="button" aria-label="${s.year}, ${s.city}: ${s.title}"><span class="node"></span><span class="y">${s.year}</span><span class="c">${s.city}</span><span class="t">${s.short}</span></button>`;
    li.firstChild.addEventListener("click", () => { user(); show(i, true); });
    list.appendChild(li);
  });
  const chips = [...list.querySelectorAll("button")];

  const landPaths = [...svg.querySelectorAll("#land path")].map((p) => [p, +p.getAttribute("stroke-width")]);
  function setVB(v) {
    vb = v;
    const z = Math.sqrt(Math.max(1, FULL[2] / v[2]));
    landPaths.forEach(([p, w]) => { p.style.strokeWidth = (w * Math.min(z, 3)).toFixed(2); });
    svg.setAttribute("viewBox", v.map((n) => n.toFixed(2)).join(" "));
    place();
  }
  function toScreen(x, y) {
    const r = stage.getBoundingClientRect();
    const s = Math.max(r.width / vb[2], r.height / vb[3]);
    return [(x - vb[0]) * s + (r.width - vb[2] * s) / 2, (y - vb[1]) * s + (r.height - vb[3] * s) / 2];
  }
  function place() {
    const zoomed = FULL[2] / vb[2] >= 2.6;
    countryTags.forEach((c) => {
      const [x, y] = toScreen(c.x, c.y);
      c.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      c.el.classList.toggle("on", zoomed);
    });
    const sc = Math.max(stage.clientWidth / vb[2], stage.clientHeight / vb[3]) || 1;
    segs.forEach((sg) => { sg.style.strokeWidth = (2.8 / sc).toFixed(3); });
    const pos = places.map((pl) => toScreen(pl.x, pl.y));
    places.forEach((pl, i) => { pl.el.style.transform = `translate(${pos[i][0]}px, ${pos[i][1]}px)`; });
    // London and Birmingham overlap when zoomed out: label them together
    const L = places.find((p) => p.city === "London"), B = places.find((p) => p.city === "Birmingham");
    const d = Math.hypot(...[0, 1].map((k) => pos[places.indexOf(L)][k] - pos[places.indexOf(B)][k]));
    // zoomed out, the two UK stops read as one place
    B.el.classList.toggle("hide", d < 90);
    L.el.querySelector("b").textContent = d < 90 ? "United Kingdom" : "London";
    const W = stage.clientWidth;
    places.forEach((pl, i) => {
      const lw = pl.el.querySelector("b").offsetWidth;
      const x = pos[i][0];
      const prefer = d >= 90 && (pl.city === "London" || pl.city === "Birmingham");
      const left = x + 16 + lw > W - 8 ? true : prefer && x - 16 - lw > 8;
      pl.el.classList.toggle("left", left);
    });
  }
  const ease = (e) => (e < .5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2);
  function tween(to, ms, t) {
    const from = vb.slice();
    return new Promise((res) => {
      if (reduce) { setVB(to); return res(); }
      const start = performance.now();
      const step = (now) => {
        if (t !== token) return res();
        const e = clamp((now - start) / ms);
        setVB(from.map((f, i) => f + (to[i] - f) * ease(e)));
        e < 1 ? requestAnimationFrame(step) : res();
      };
      requestAnimationFrame(step);
    });
  }
  const aspect = () => (stage.clientWidth / stage.clientHeight) || (1200 / 700);
  const fitAxis = (c, size, max) => (size >= max ? (max - size) / 2 : clamp(c - size / 2, 0, max - size));
  function frameFor(x, y, w) {
    const h = w / aspect();
    return [fitAxis(x, w, FULL[2]), fitAxis(y, h, FULL[3]), w, h];
  }
  function fit(a, b) {
    const pad = 0.45;
    const w = Math.max(Math.abs(b.x - a.x) * (1 + pad * 2), Math.abs(b.y - a.y) * (1 + pad * 2) * aspect(), 260);
    return frameFor((a.x + b.x) / 2, (a.y + b.y) / 2, Math.min(w, FULL[2] + 180));
  }
  function overFrame() {
    const w = FULL[2] + 180, h = w / aspect();
    return [-90, (FULL[3] - h) / 2, w, h];
  }
  const wait = (ms, t) => new Promise((r) => setTimeout(r, reduce ? 0 : ms)).then(() => t === token);
  function fly(seg, ms, t) {
    return new Promise((res) => {
      const len = seg.getTotalLength();
      trav.style.opacity = 1;
      const start = performance.now();
      const step = (now) => {
        if (t !== token) { trav.style.opacity = 0; return res(); }
        const e = clamp((now - start) / ms);
        const p = seg.getPointAtLength(ease(e) * len);
        const [x, y] = toScreen(p.x, p.y);
        trav.style.transform = `translate(${x}px, ${y}px)`;
        if (e < 1) requestAnimationFrame(step); else { trav.style.opacity = 0; res(); }
      };
      requestAnimationFrame(step);
    });
  }
  function mark(i) {
    active = i;
    places.forEach((pl) => pl.el.classList.toggle("active", i >= 0 && pl.stops.includes(i)));
    chips.forEach((c, k) => {
      c.classList.toggle("active", k === i);
      c.classList.toggle("done", i >= 0 ? k < i : routeShown);
    });
    list.style.setProperty("--p", i >= 0 ? i / (STOPS.length - 1) : routeShown ? 1 : 0);
    if (i < 0) { card.classList.remove("on"); return; }
    const s = STOPS[i];
    card.querySelector(".sc-year").textContent = s.year;
    card.querySelector(".sc-city").innerHTML = `${s.city}<small>${s.country}</small>`;
    card.querySelector(".sc-title").textContent = s.title;
    card.querySelector(".sc-text").textContent = s.text;
    card.classList.remove("on"); void card.offsetWidth; card.classList.add("on");
  }
  function segsUpTo(i, instant) {
    segs.forEach((sg, k) => {
      sg.classList.toggle("instant", !!instant);
      sg.classList.toggle("on", k < i);
    });
  }

  async function show(i, direct, t) {
    if (t === undefined) t = ++token;
    const s = STOPS[i];
    if (direct || i === 0 || active !== i - 1) {
      segsUpTo(i, false);
      mark(i);
      await tween(frameFor(s.fx, s.fy, s.zoom), 1300, t);
      return;
    }
    // travel from the previous stop
    card.classList.remove("on");
    await tween(fit(STOPS[i - 1], s), 1000, t);
    if (t !== token) return;
    segs[i - 1].classList.remove("instant");
    segs[i - 1].classList.add("on");
    await fly(segs[i - 1], 1400, t);
    if (t !== token) return;
    mark(i);
    await tween(frameFor(s.fx, s.fy, s.zoom), 1100, t);
  }
  let routeShown = true;
  async function overview() {
    const t = ++token;
    routeShown = true;
    mark(-1);
    segsUpTo(segs.length + 1, false);
    await tween(overFrame(), 1300, t);
  }
  async function tour() {
    const t = ++token;
    routeShown = false;
    segsUpTo(0, true);
    svg.getBoundingClientRect();
    segs.forEach((sg) => sg.getBoundingClientRect());
    mark(-1);
    await tween(overFrame(), 800, t);
    for (let i = 0; i < STOPS.length; i++) {
      if (!(await wait(i ? 2600 : 500, t))) return;
      await show(i, false, t);
      if (t !== token) return;
    }
    if (await wait(2800, t)) overview();
  }
  let touched = false;
  function user() { touched = true; }
  document.getElementById("mapOverview").addEventListener("click", () => { user(); overview(); });
  document.getElementById("mapPlay").addEventListener("click", () => { user(); tour(); });
  window.addEventListener("resize", place);
  setVB(overFrame());
  segsUpTo(segs.length + 1, true);

  const jo = new IntersectionObserver(([en]) => {
    if (!en.isIntersecting) return;
    jo.disconnect();
    if (!touched) tour();
  }, { threshold: 0.45 });
  jo.observe(stage);

  /* ---------------------------------------------------------------- scroll-linked bits */
  const tl = document.getElementById("timeline");
  const links = [...document.querySelectorAll(".nav nav a")];
  const secs = links.map((a) => document.querySelector(a.getAttribute("href")));
  let ticking = false;
  function onScroll() {
    const vh = window.innerHeight;
    const r = st.getBoundingClientRect();
    const p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.3));
    const lit = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle("lit", i < lit || reduce));
    const tr = tl.getBoundingClientRect();
    tl.style.setProperty("--p", clamp((vh * 0.65 - tr.top) / tr.height).toFixed(3));
    let current = -1;
    secs.forEach((s, i) => { if (s && s.getBoundingClientRect().top < vh * 0.4) current = i; });
    links.forEach((a, i) => a.classList.toggle("on", i === current));
    ticking = false;
  }
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();
})();
