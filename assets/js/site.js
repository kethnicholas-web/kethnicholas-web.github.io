(() => {
  "use strict";

  const SITE_URL = "https://kethnicholas-web.github.io/";
  const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ------------------------------------------------------------------------
     Header + footer
     ------------------------------------------------------------------------ */

  const header = document.getElementById("site-header");
  if (header) {
    const updateHeader = () => header.classList.toggle("is-scrolled", window.scrollY > 12);
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });
  }

  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ------------------------------------------------------------------------
     Scroll reveals
     ------------------------------------------------------------------------ */

  const revealEls = Array.from(document.querySelectorAll(".reveal"));
  if (!("IntersectionObserver" in window) || reduceMotionQuery.matches) {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -36px 0px" }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  }

  /* ------------------------------------------------------------------------
     Share + copy link
     ------------------------------------------------------------------------ */

  const toast = document.getElementById("toast");
  let toastTimer = 0;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2800);
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // Fall through to the selection-based fallback below.
      }
    }

    const helper = document.createElement("textarea");
    helper.value = text;
    helper.setAttribute("readonly", "");
    helper.style.position = "fixed";
    helper.style.top = "0";
    helper.style.left = "-9999px";
    helper.style.opacity = "0";
    document.body.appendChild(helper);
    helper.focus();
    helper.select();
    helper.setSelectionRange(0, text.length);

    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (_) {
      copied = false;
    }
    helper.remove();
    return copied;
  }

  async function shareSite() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Nicholas Keth — I make games for fun",
          text: "Check out Nicholas Keth — he makes games for fun.",
          url: SITE_URL,
        });
        return;
      } catch (error) {
        if (error && error.name === "AbortError") return;
      }
    }

    const copied = await copyText(SITE_URL);
    showToast(copied ? "Link copied — send it anywhere!" : `Copy this link: ${SITE_URL}`);
  }

  document.querySelectorAll("[data-share]").forEach((button) => {
    button.addEventListener("click", shareSite);
  });

  document.querySelectorAll("[data-copy-url]").forEach((button) => {
    button.addEventListener("click", async () => {
      const copied = await copyText(SITE_URL);
      if (!copied) {
        showToast(`Copy this link: ${SITE_URL}`);
        return;
      }
      const originalLabel = button.textContent;
      button.textContent = "Copied!";
      showToast("Link copied — send it anywhere!");
      window.setTimeout(() => {
        button.textContent = originalLabel;
      }, 2000);
    });
  });

  /* ------------------------------------------------------------------------
     Radar canvas
     ------------------------------------------------------------------------ */

  const canvas = document.getElementById("radar");
  if (!canvas || !canvas.getContext) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const TAU = Math.PI * 2;
  const STATIC_TIME = 20000;
  const COLORS = {
    lime: "#c9f27b",
    mint: "#6de3c1",
    amber: "#ffb454",
    sky: "#7bd7ff",
  };

  let width = 0;
  let height = 0;
  let cx = 0;
  let cy = 0;
  let radius = 1;
  let running = false;
  let rafId = 0;
  let visible = true;
  let pings = [];

  const planes = [
    {
      label: "SKY 01",
      color: COLORS.amber,
      speed: 0.072,
      offset: 0.18,
      route: [
        [-0.78, -0.18],
        [-0.36, -0.58],
        [0.2, -0.45],
        [0.56, 0.04],
        [0.2, 0.56],
        [-0.34, 0.3],
      ],
    },
    {
      label: "NOVA 2",
      color: COLORS.mint,
      speed: 0.062,
      offset: 0.84,
      route: [
        [0.7, -0.48],
        [0.4, 0.08],
        [-0.04, 0.24],
        [-0.46, -0.12],
        [-0.12, -0.66],
      ],
    },
    {
      label: "PIP 03",
      color: COLORS.sky,
      speed: 0.08,
      offset: 0.46,
      route: [
        [-0.3, 0.72],
        [0.3, 0.6],
        [0.72, 0.12],
        [0.44, -0.34],
        [-0.08, -0.14],
      ],
    },
  ];

  function prepareRoute(route) {
    const segments = [];
    let total = 0;
    for (let i = 0; i < route.length; i += 1) {
      const [ax, ay] = route[i];
      const [bx, by] = route[(i + 1) % route.length];
      const length = Math.hypot(bx - ax, by - ay);
      segments.push({ ax, ay, bx, by, length, start: total });
      total += length;
    }
    return { segments, total };
  }

  planes.forEach((plane) => {
    plane.path = prepareRoute(plane.route);
  });

  function hexToRgba(hex, alpha) {
    const value = parseInt(hex.slice(1), 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextWidth = Math.max(1, rect.width);
    const nextHeight = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    width = nextWidth;
    height = nextHeight;
    canvas.width = Math.round(nextWidth * dpr);
    canvas.height = Math.round(nextHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cx = width / 2;
    cy = height / 2;
    radius = Math.min(width, height) * 0.43;

    if (!running) draw(reduceMotionQuery.matches ? STATIC_TIME : performance.now());
  }

  function normalizedBlob(points, fill, stroke) {
    ctx.beginPath();
    points.forEach(([x, y], index) => {
      const px = cx + x * radius;
      const py = cy + y * radius;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  function diamond(x, y, size, stroke) {
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + size, y);
    ctx.lineTo(x, y + size);
    ctx.lineTo(x - size, y);
    ctx.closePath();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  function samplePlane(plane, distance) {
    const { segments, total } = plane.path;
    const wrapped = ((distance % total) + total) % total;
    let segment = segments[segments.length - 1];
    for (let i = 0; i < segments.length; i += 1) {
      if (wrapped <= segments[i].start + segments[i].length) {
        segment = segments[i];
        break;
      }
    }
    const t = segment.length > 0 ? (wrapped - segment.start) / segment.length : 0;
    return {
      x: segment.ax + (segment.bx - segment.ax) * t,
      y: segment.ay + (segment.by - segment.ay) * t,
      angle: Math.atan2(segment.by - segment.ay, segment.bx - segment.ax),
    };
  }

  function drawPlane(px, py, angle, color) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-7, -7);
    ctx.lineTo(-3.4, 0);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.shadowColor = hexToRgba(color, 0.85);
    ctx.shadowBlur = 13;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(7,17,15,0.9)";
    ctx.lineWidth = 1.7;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  }

  function draw(time) {
    ctx.clearRect(0, 0, width, height);

    // Deep radar-tube background
    const backdrop = ctx.createRadialGradient(cx, cy, radius * 0.05, cx, cy, radius * 1.42);
    backdrop.addColorStop(0, "#102d25");
    backdrop.addColorStop(0.62, "#091c18");
    backdrop.addColorStop(1, "#06110e");
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, width, height);

    // Square grid aligned to the radar center
    const gridStep = Math.max(26, radius / 4);
    ctx.save();
    ctx.strokeStyle = "rgba(201,242,123,0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = cx % gridStep; x <= width; x += gridStep) {
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, height);
    }
    for (let y = cy % gridStep; y <= height; y += gridStep) {
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(width, Math.round(y) + 0.5);
    }
    ctx.stroke();
    ctx.restore();

    // Terrain + sweep clipped to the scope
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.clip();

    normalizedBlob(
      [
        [-0.1, 0.55],
        [0.1, 0.38],
        [0.42, 0.34],
        [0.72, 0.46],
        [0.9, 0.68],
        [0.7, 0.98],
        [0.25, 1.06],
        [-0.15, 0.88],
      ],
      "rgba(13, 44, 36, 0.62)",
      "rgba(93, 173, 145, 0.16)"
    );
    normalizedBlob(
      [
        [-1.05, -0.45],
        [-0.68, -0.62],
        [-0.35, -0.48],
        [-0.42, -0.15],
        [-0.75, 0.02],
        [-1.05, -0.12],
      ],
      "rgba(12, 39, 32, 0.62)",
      "rgba(93, 173, 145, 0.14)"
    );
    normalizedBlob(
      [
        [-0.5, 0.1],
        [-0.28, 0.05],
        [-0.18, 0.2],
        [-0.34, 0.34],
        [-0.56, 0.26],
      ],
      "rgba(14, 48, 60, 0.72)",
      "rgba(94, 180, 198, 0.2)"
    );
    normalizedBlob(
      [
        [0.28, -0.7],
        [0.52, -0.78],
        [0.7, -0.58],
        [0.64, -0.36],
        [0.4, -0.34],
        [0.24, -0.5],
      ],
      "rgba(15, 48, 38, 0.7)",
      "rgba(93, 173, 145, 0.15)"
    );

    const sweepAngle = (time * 0.00055) % TAU;
    const trailSegments = 26;
    const segmentAngle = 0.055;
    for (let i = trailSegments; i >= 1; i -= 1) {
      const a0 = sweepAngle - i * segmentAngle;
      const a1 = sweepAngle - (i - 1) * segmentAngle;
      const alpha = (1 - (i - 1) / trailSegments) * 0.1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, a0, a1);
      ctx.closePath();
      ctx.fillStyle = `rgba(201,242,123,${alpha.toFixed(4)})`;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweepAngle) * radius, cy + Math.sin(sweepAngle) * radius);
    ctx.strokeStyle = "rgba(201,242,123,0.58)";
    ctx.lineWidth = 1.6;
    ctx.shadowColor = "rgba(201,242,123,0.8)";
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
    ctx.restore();

    // Rings, crosshair, ticks and compass letters
    ctx.save();
    ctx.strokeStyle = "rgba(201,242,123,0.16)";
    ctx.lineWidth = 1.2;
    [radius * 0.33, radius * 0.66, radius].forEach((r) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
    });

    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.strokeStyle = "rgba(201,242,123,0.085)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    for (let deg = 0; deg < 360; deg += 15) {
      const a = (deg * Math.PI) / 180;
      const inner = deg % 45 === 0 ? radius * 0.94 : radius * 0.972;
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    }
    ctx.strokeStyle = "rgba(201,242,123,0.28)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, TAU);
    ctx.fillStyle = "rgba(243,240,223,0.62)";
    ctx.fill();

    ctx.fillStyle = "rgba(163,184,174,0.62)";
    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("N", cx, cy - radius - 16);
    ctx.fillText("S", cx, cy + radius + 16);
    ctx.fillText("E", cx + radius + 17, cy);
    ctx.fillText("W", cx - radius - 17, cy);
    ctx.restore();

    // Plane routes + waypoints + planes
    planes.forEach((plane) => {
      ctx.save();
      ctx.beginPath();
      plane.route.forEach(([x, y], index) => {
        const px = cx + x * radius;
        const py = cy + y * radius;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.setLineDash([4, 7]);
      ctx.strokeStyle = hexToRgba(plane.color, 0.17);
      ctx.lineWidth = 1.3;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.setLineDash([]);

      plane.route.forEach(([x, y]) => {
        diamond(cx + x * radius, cy + y * radius, 3.2, hexToRgba(plane.color, 0.3));
      });
      ctx.restore();

      const position = samplePlane(plane, plane.offset + (time * 0.001 * plane.speed));
      const px = cx + position.x * radius;
      const py = cy + position.y * radius;

      // Short motion trail behind the aircraft
      ctx.beginPath();
      ctx.moveTo(px - Math.cos(position.angle) * 27, py - Math.sin(position.angle) * 27);
      ctx.lineTo(px - Math.cos(position.angle) * 8, py - Math.sin(position.angle) * 8);
      ctx.strokeStyle = hexToRgba(plane.color, 0.3);
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.stroke();

      drawPlane(px, py, position.angle, plane.color);

      // Callsign tag
      ctx.save();
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const tagWidth = ctx.measureText(plane.label).width;
      let lx = px + 14;
      if (px > cx) lx = px - 14 - tagWidth;
      const ly = py - 15;
      lx = clamp(lx, 8, width - tagWidth - 12);
      const clampedLy = clamp(ly, 12, height - 12);

      ctx.fillStyle = "rgba(7,17,15,0.76)";
      ctx.fillRect(lx - 4, clampedLy - 8, tagWidth + 8, 16);
      ctx.strokeStyle = hexToRgba(plane.color, 0.28);
      ctx.lineWidth = 1;
      ctx.strokeRect(lx - 3.5, clampedLy - 7.5, tagWidth + 7, 15);
      ctx.fillStyle = plane.color;
      ctx.fillText(plane.label, lx, clampedLy + 0.5);
      ctx.restore();
    });

    // Tap ripples
    pings = pings.filter((ping) => time - ping.start <= 950);
    pings.forEach((ping) => {
      const progress = clamp((time - ping.start) / 950, 0, 1);
      const x = cx + ping.nx * radius;
      const y = cy + ping.ny * radius;
      const rippleRadius = radius * (0.04 + progress * 0.24);
      const alpha = (1 - progress) * 0.85;

      ctx.beginPath();
      ctx.arc(x, y, rippleRadius, 0, TAU);
      ctx.strokeStyle = `rgba(243,240,223,${(alpha * 0.8).toFixed(4)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, rippleRadius * 0.55, 0, TAU);
      ctx.strokeStyle = `rgba(201,242,123,${(alpha * 0.7).toFixed(4)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.lineTo(x + 5, y);
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x, y + 5);
      ctx.strokeStyle = `rgba(201,242,123,${alpha.toFixed(4)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    });
  }

  function frame(now) {
    if (!running) return;
    draw(now);
    rafId = window.requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduceMotionQuery.matches || !visible || document.hidden) return;
    running = true;
    rafId = window.requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  canvas.addEventListener("pointerdown", (event) => {
    const rect = canvas.getBoundingClientRect();
    const nx = (event.clientX - rect.left - rect.width / 2) / (Math.min(rect.width, rect.height) * 0.43);
    const ny = (event.clientY - rect.top - rect.height / 2) / (Math.min(rect.width, rect.height) * 0.43);
    if (nx * nx + ny * ny > 1.05) return;

    if (reduceMotionQuery.matches) {
      pings = [{ nx, ny, start: STATIC_TIME - 260 }];
      draw(STATIC_TIME);
    } else {
      pings.push({ nx, ny, start: performance.now() });
      if (pings.length > 12) pings.shift();
      if (!running) draw(performance.now());
    }
  });

  if ("IntersectionObserver" in window) {
    const radarObserver = new IntersectionObserver(
      (entries) => {
        visible = Boolean(entries[0] && entries[0].isIntersecting);
        if (visible) start();
        else stop();
      },
      { threshold: 0.05 }
    );
    radarObserver.observe(canvas);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });

  if (typeof reduceMotionQuery.addEventListener === "function") {
    reduceMotionQuery.addEventListener("change", () => {
      if (reduceMotionQuery.matches) {
        stop();
        pings = [];
        draw(STATIC_TIME);
      } else {
        start();
      }
    });
  }

  if ("ResizeObserver" in window) {
    const resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(canvas);
  } else {
    window.addEventListener("resize", resize, { passive: true });
  }

  resize();
  if (reduceMotionQuery.matches && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (!running) draw(STATIC_TIME);
    });
  }
  start();
})();
