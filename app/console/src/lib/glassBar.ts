/* ============================================================
   Liquid Glass · 底栏透镜引擎（由 liquid-glass-ui skill 移植）
   只给移动端的 .tabbar 生成边缘折射贴图；桌面左栏 / 手表不参与。
   ============================================================ */

const FILTER_ID = "lg-lens";
const REFRACTION_HEIGHT = 24;
const REFRACTION_AMOUNT = 24;

type Shared = {
  mapImage: SVGFEImageElement;
  disp: SVGFEDisplacementMapElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
};

let shared: Shared | null = null;
const bound = new WeakSet<HTMLElement>();

function ensureFilter(): Shared {
  if (shared) return shared;

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("aria-hidden", "true");
  svg.style.position = "absolute";

  const filter = document.createElementNS(svgNS, "filter");
  filter.setAttribute("id", FILTER_ID);
  filter.setAttribute("x", "-12%");
  filter.setAttribute("y", "-20%");
  filter.setAttribute("width", "124%");
  filter.setAttribute("height", "140%");
  filter.setAttribute("filterUnits", "objectBoundingBox");
  filter.setAttribute("color-interpolation-filters", "sRGB");

  const blur = document.createElementNS(svgNS, "feGaussianBlur");
  blur.setAttribute("in", "SourceGraphic");
  blur.setAttribute("stdDeviation", "0.4");
  blur.setAttribute("result", "blur");

  const image = document.createElementNS(svgNS, "feImage");
  image.setAttribute("result", "map");
  image.setAttribute("preserveAspectRatio", "none");

  const disp = document.createElementNS(svgNS, "feDisplacementMap");
  disp.setAttribute("in", "blur");
  disp.setAttribute("in2", "map");
  disp.setAttribute("scale", "24");
  disp.setAttribute("xChannelSelector", "R");
  disp.setAttribute("yChannelSelector", "G");

  filter.appendChild(blur);
  filter.appendChild(image);
  filter.appendChild(disp);
  svg.appendChild(filter);
  document.body.appendChild(svg);

  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 2;
  canvas.style.display = "none";
  document.body.appendChild(canvas);

  shared = {
    mapImage: image as SVGFEImageElement,
    disp: disp as SVGFEDisplacementMapElement,
    canvas,
    ctx: canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D,
  };
  return shared;
}

function sdRoundedRect(px: number, py: number, hw: number, hh: number, r: number): number {
  const qx = Math.abs(px) - hw + r;
  const qy = Math.abs(py) - hh + r;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}

let dragInstalled = false;
let suppressUntil = 0;

/**
 * 底栏拖动：按住白色胶囊左右滑，松手吸附到最近的 tab。
 * 用 document 级事件委托，底栏因路由重建也不受影响。
 */
function installDrag(): void {
  if (dragInstalled) return;
  dragInstalled = true;

  type DragState = {
    bar: HTMLElement;
    ind: HTMLElement;
    startX: number;
    startY: number;
    base: number;
    x: number;
    moved: boolean;
    lefts: number[];
    width: number;
  };
  let drag: DragState | null = null;

  // 拖动结束后吞掉这次误触发的 click
  document.addEventListener("click", (e) => {
    if (performance.now() < suppressUntil && (e.target as Element | null)?.closest(".tab")) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    const bar = (e.target as Element | null)?.closest<HTMLElement>(".tabbar");
    if (!bar) return;
    const ind = bar.querySelector<HTMLElement>(".tab-ind");
    const tabs = Array.from(bar.querySelectorAll<HTMLElement>(".tab"));
    if (!ind || !tabs.length) return;

    const barRect = bar.getBoundingClientRect();
    const lefts = tabs.map((t) => t.getBoundingClientRect().left - barRect.left - 5);
    const active = tabs.findIndex((t) => t.classList.contains("on"));
    const base = lefts[Math.max(0, active)] ?? 0;
    drag = {
      bar, ind,
      startX: e.clientX, startY: e.clientY,
      base, x: base, moved: false,
      lefts,
      width: tabs[0].getBoundingClientRect().width,
    };
  }, true);

  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
      drag.moved = true;
      drag.ind.style.transition = "none";
      drag.ind.style.width = drag.width + "px";
      drag.bar.classList.add("dragging");
    }
    if (!drag.moved) return;
    const max = drag.lefts[drag.lefts.length - 1] ?? 0;
    drag.x = Math.min(max, Math.max(0, drag.base + dx));
    drag.ind.style.transform = `translateX(${drag.x}px)`;
    e.preventDefault();
  }, { passive: false });

  function end(): void {
    if (!drag) return;
    const d = drag;
    drag = null;
    d.bar.classList.remove("dragging");
    if (!d.moved) return;
    let idx = 0;
    let best = Infinity;
    d.lefts.forEach((left, i) => {
      const dist = Math.abs(left - d.x);
      if (dist < best) { best = dist; idx = i; }
    });
    const tabs = Array.from(d.bar.querySelectorAll<HTMLElement>(".tab"));
    // 先触发目标 tab 的点击（不能被下面的 suppress 吞掉），再拦截浏览器补发的 click
    tabs[idx]?.click();
    suppressUntil = performance.now() + 350;
    window.setTimeout(() => {
      d.ind.style.transform = "";
      d.ind.style.transition = "";
      d.ind.style.width = "";
    }, 80);
  }
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}

/**
 * 初始化底栏折射。可重复调用：同一元素只绑定一次；
 * 路由切走再切回导致底栏重建时，会绑定到新元素上。
 */
export function initGlassBar(): void {
  installDrag();
  const bar = document.querySelector<HTMLElement>(".tabbar");
  if (!bar || bound.has(bar)) return;

  const canLens =
    typeof CSS !== "undefined" &&
    CSS.supports("backdrop-filter", `url(#${FILTER_ID})`) &&
    /Chrome|Chromium/.test(navigator.userAgent) &&
    !/Firefox/.test(navigator.userAgent);

  if (!canLens) {
    bar.classList.add("no-lens");
    return;
  }

  bound.add(bar);
  const f = ensureFilter();

  const rebuild = () => {
    // 桌面左栏 / 手表：不生成贴图（CSS 也只给移动端挂 url() 滤镜）
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    if (bar.offsetWidth <= bar.offsetHeight) return;

    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(2, Math.round(bar.offsetWidth * dpr));
    const h = Math.max(2, Math.round(bar.offsetHeight * dpr));
    if (f.canvas.width !== w || f.canvas.height !== h) {
      f.canvas.width = w;
      f.canvas.height = h;
    }

    const hw = w / 2;
    const hh = h / 2;
    const r = hh;
    const R = REFRACTION_HEIGHT * dpr;
    const amount = REFRACTION_AMOUNT * dpr;

    const img = f.ctx.createImageData(w, h);
    const F = new Float32Array(w * h * 2);
    let maxMag = 1e-6;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cx = x - w / 2;
        const cy = y - h / 2;
        const sd = sdRoundedRect(cx, cy, hw, hh, r);
        const inside = -sd;
        if (inside < R) {
          const t = 1 - inside / R;
          const cm = 1 - Math.sqrt(Math.max(0, 1 - t * t));
          const e = 0.75;
          let gx = sdRoundedRect(cx + e, cy, hw, hh, r) - sdRoundedRect(cx - e, cy, hw, hh, r);
          let gy = sdRoundedRect(cx, cy + e, hw, hh, r) - sdRoundedRect(cx, cy - e, hw, hh, r);
          const gl = Math.hypot(gx, gy) || 1;
          gx /= gl;
          gy /= gl;
          const i = (y * w + x) * 2;
          F[i] = -amount * cm * gx;
          F[i + 1] = -amount * cm * gy;
          const m = Math.abs(F[i]) + Math.abs(F[i + 1]);
          if (m > maxMag) maxMag = m;
        }
      }
    }

    const M = maxMag;
    for (let p = 0; p < w * h; p++) {
      img.data[p * 4] = Math.round((F[p * 2] / (2 * M) + 0.5) * 255);
      img.data[p * 4 + 1] = Math.round((F[p * 2 + 1] / (2 * M) + 0.5) * 255);
      img.data[p * 4 + 2] = 128;
      img.data[p * 4 + 3] = 255;
    }
    f.ctx.putImageData(img, 0, 0);
    f.mapImage.setAttribute("href", f.canvas.toDataURL());
    f.mapImage.setAttribute("width", String(bar.offsetWidth));
    f.mapImage.setAttribute("height", String(bar.offsetHeight));
    f.disp.setAttribute("scale", String(2 * M));
  };

  if (typeof ResizeObserver !== "undefined") new ResizeObserver(rebuild).observe(bar);
  window.addEventListener("resize", rebuild);
  rebuild();
}
