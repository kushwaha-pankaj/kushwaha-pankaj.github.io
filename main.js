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

  /* ---------------------------------------------------------------- journey: draw the route, fly a dot */
  const journey = document.querySelector(".journey");
  const guide = document.querySelector(".route-bg");
  const dot = document.querySelector(".traveller");
  const len = guide.getTotalLength();
  const jo = new IntersectionObserver(([en]) => {
    if (!en.isIntersecting) return;
    jo.disconnect();
    journey.classList.add("in");
    if (reduce) return;
    const start = performance.now() + 300, ms = 4200;
    dot.style.opacity = 1;
    const fly = (now) => {
      const e = clamp((now - start) / ms);
      const k = e < 0.5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2;
      const p = guide.getPointAtLength(k * len);
      dot.setAttribute("cx", p.x);
      dot.setAttribute("cy", p.y);
      if (e < 1) requestAnimationFrame(fly);
      else dot.style.opacity = 0;
    };
    requestAnimationFrame(fly);
  }, { threshold: 0.35 });
  jo.observe(journey);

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
