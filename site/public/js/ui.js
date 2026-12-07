// Page chrome: theme toggle, scroll reveals, nav state, the edge-network globe hero, challenge counter and copy buttons.
(() => {
  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.classList.add("js");

  // Theme: system by default, toggle saves a choice.
  const isDark = () => root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  const themeBtn = document.getElementById("theme");
  const label = () => themeBtn.setAttribute("aria-label", isDark() ? "Switch to light mode" : "Switch to dark mode");
  label();
  themeBtn.addEventListener("click", () => {
    root.dataset.theme = isDark() ? "light" : "dark";
    try { localStorage.setItem("sja-theme", root.dataset.theme); } catch (e) { /* storage blocked: still works this visit */ }
    label();
  });

  // Nav gets a surface once you scroll.
  const nav = document.getElementById("nav");
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 12);
  onScroll(); addEventListener("scroll", onScroll, { passive: true });

  // Reveal on scroll, with a small stagger for siblings.
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const sibs = [...e.target.parentElement.children].filter((c) => c.classList.contains("reveal"));
      e.target.style.transitionDelay = `${Math.min(sibs.indexOf(e.target), 6) * 70}ms`;
      e.target.classList.add("in"); io.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  // Challenge counter counts up to 50 when it comes into view.
  const count = document.getElementById("count");
  if (count) new IntersectionObserver(([e], o) => {
    if (!e.isIntersecting) return; o.disconnect();
    if (reduce) { count.textContent = "50"; return; }
    const t0 = performance.now();
    const step = (t) => { const p = Math.min(1, (t - t0) / 1600); count.textContent = Math.round(50 * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }, { threshold: .5 }).observe(count);

  // Copy buttons.
  document.querySelectorAll(".copy").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(document.querySelector(b.dataset.copy).innerText); b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 1600); } catch (e) { /* clipboard blocked: text stays selectable */ }
  }));


  // Hero: a dotted globe of edge locations. A deploy leaves the origin and
  // arcs out to every region; a heartbeat line pulses underneath.
  const cv = document.getElementById("globe");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  let W = 0, H = 0;
  const resize = () => { const dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); if (reduce) draw(0); };
  const N = 620, pts = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = golden * i;
    pts.push([Math.cos(th) * r, y, Math.sin(th) * r]);
  }
  // edge "regions": lat/lon in degrees (generic spread, not real data centres)
  const regions = [[40, -100], [52, 0], [35, 135], [-25, 135], [1, 104], [-23, -46], [19, 73], [60, 18], [37, -122], [-34, 18], [25, 55]].map(([la, lo]) => {
    const a = (la * Math.PI) / 180, b = (lo * Math.PI) / 180;
    return [Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)];
  });
  const css = (v) => getComputedStyle(root).getPropertyValue(v).trim();
  let mx = 0, my = 0;
  cv.parentElement.addEventListener("pointermove", (e) => { const r = cv.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - .5; my = (e.clientY - r.top) / r.height - .5; });
  const t0 = performance.now();
  const tilt = -0.35;
  function project(p, rot, R, cx, cy) {
    const [x, y, z] = p;
    const x1 = x * Math.cos(rot) - z * Math.sin(rot), z1 = x * Math.sin(rot) + z * Math.cos(rot);
    const y2 = y * Math.cos(tilt + my * .3) - z1 * Math.sin(tilt + my * .3), z2 = y * Math.sin(tilt + my * .3) + z1 * Math.cos(tilt + my * .3);
    return [cx + x1 * R, cy - y2 * R, z2];
  }
  function draw(now) {
    const t = reduce ? 6 : (now - t0) / 1000;
    const acc = css("--node"), edge = css("--edge"), ink = css("--ink-3");
    const S = Math.min(W, H), R = S * .38, cx = W / 2, cy = H * .47;
    const rot = t * .18 + mx * .8;
    ctx.clearRect(0, 0, W, H);
    // rim
    ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R + 1, 0, 7); ctx.stroke();
    // dots
    for (const p of pts) {
      const [x, y, z] = project(p, rot, R, cx, cy);
      if (z < -0.05) continue;
      ctx.globalAlpha = .12 + z * .5; ctx.fillStyle = ink;
      ctx.beginPath(); ctx.arc(x, y, .8 + z * 1.1, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // deploy waves: every 6 s the origin pushes out to each region in turn
    const origin = project(regions[0], rot, R, cx, cy);
    const cycle = t % 6;
    regions.slice(1).forEach((reg, i) => {
      const p = project(reg, rot, R, cx, cy);
      const start = .3 + i * .22, prog = Math.min(1, Math.max(0, (cycle - start) / 1.1));
      if (p[2] < -0.1 || origin[2] < -0.1) return;
      const mxp = (origin[0] + p[0]) / 2, myp = (origin[1] + p[1]) / 2;
      const lift = Math.hypot(p[0] - origin[0], p[1] - origin[1]) * .45;
      const dx = mxp - cx, dy = myp - cy, dl = Math.hypot(dx, dy) || 1;
      const qx = mxp + (dx / dl) * lift, qy = myp + (dy / dl) * lift;
      if (prog > 0) {
        ctx.strokeStyle = acc; ctx.lineWidth = 1.4; ctx.globalAlpha = .55 * (cycle > 4.6 ? Math.max(0, (6 - cycle) / 1.4) : 1);
        ctx.beginPath(); ctx.moveTo(origin[0], origin[1]);
        const steps = 24;
        for (let s = 1; s <= steps * prog; s++) { const u = s / steps; ctx.lineTo((1 - u) * (1 - u) * origin[0] + 2 * (1 - u) * u * qx + u * u * p[0], (1 - u) * (1 - u) * origin[1] + 2 * (1 - u) * u * qy + u * u * p[1]); }
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      const lit = prog >= 1;
      ctx.fillStyle = lit ? acc : ink; ctx.globalAlpha = lit ? 1 : .5;
      ctx.beginPath(); ctx.arc(p[0], p[1], lit ? 3.6 : 2.4, 0, 7); ctx.fill();
      if (lit && !reduce) { ctx.globalAlpha = Math.max(0, .35 - (cycle - start - 1.1) * .25); ctx.beginPath(); ctx.arc(p[0], p[1], 3.6 + (cycle - start - 1.1) * 10, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
    });
    if (origin[2] > -0.1) { ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(origin[0], origin[1], 5.5, 0, 7); ctx.fill(); ctx.globalAlpha = .2 + .1 * Math.sin(t * 3); ctx.beginPath(); ctx.arc(origin[0], origin[1], 14, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    // heartbeat under the globe
    const by = cy + R + S * .07, bx0 = cx - R, bw = R * 2;
    ctx.strokeStyle = acc; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = i / 120, ph = (u * 3 - t * .5) % 1, k = ((ph % 1) + 1) % 1;
      const beat = k > .46 && k < .54 ? Math.sin((k - .46) / .08 * Math.PI * 2) * S * .035 : 0;
      const x = bx0 + u * bw, y = by - beat;
      ctx.globalAlpha = Math.sin(u * Math.PI);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke(); ctx.globalAlpha = 1;
    if (!reduce) requestAnimationFrame(draw);
  }
  new ResizeObserver(resize).observe(cv);
  if (reduce) { new MutationObserver(() => draw(0)).observe(root, { attributes: true, attributeFilter: ["data-theme"] }); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => draw(0)); }
  else requestAnimationFrame(draw);
})();
