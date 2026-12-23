import { icons } from "./icons";

let modalEl: HTMLElement | null = null;
let stageEl: HTMLElement | null = null;
let zoomLabelEl: HTMLElement | null = null;
let scale = 1;
let panX = 0;
let panY = 0;
let dragging = false;
let dragStartX = 0;
let dragStartY = 0;

function applyTransform(): void {
  if (!stageEl) return;
  stageEl.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
  if (zoomLabelEl) zoomLabelEl.textContent = `${Math.round(scale * 100)}%`;
}

function resetView(): void {
  scale = 1;
  panX = 0;
  panY = 0;
  applyTransform();
}

function ensureModal(): HTMLElement {
  if (modalEl) return modalEl;

  const backdrop = document.createElement("div");
  backdrop.id = "diagram-lightbox";
  backdrop.className = "diagram-lightbox hidden";
  backdrop.innerHTML = `
    <div class="diagram-lb-toolbar">
      <button class="btn" id="dlb-out" title="缩小">${icons.zoomOut(15)}</button>
      <span class="dlb-label" id="dlb-label">100%</span>
      <button class="btn" id="dlb-in" title="放大">${icons.zoomIn(15)}</button>
      <button class="btn" id="dlb-reset">100%</button>
      <button class="btn" id="dlb-close" title="关闭 (Esc)">${icons.close(15)}</button>
    </div>
    <div class="diagram-lb-viewport" id="dlb-viewport">
      <div class="diagram-lb-stage" id="dlb-stage"></div>
    </div>
  `;
  document.body.appendChild(backdrop);

  modalEl = backdrop;
  stageEl = backdrop.querySelector("#dlb-stage");
  zoomLabelEl = backdrop.querySelector("#dlb-label");
  const viewport = backdrop.querySelector<HTMLElement>("#dlb-viewport")!;

  backdrop.querySelector("#dlb-in")?.addEventListener("click", () => {
    scale = Math.min(6, +(scale * 1.25).toFixed(2));
    applyTransform();
  });
  backdrop.querySelector("#dlb-out")?.addEventListener("click", () => {
    scale = Math.max(0.25, +(scale / 1.25).toFixed(2));
    applyTransform();
  });
  backdrop.querySelector("#dlb-reset")?.addEventListener("click", resetView);
  backdrop.querySelector("#dlb-close")?.addEventListener("click", closeDiagramLightbox);

  viewport.addEventListener("click", (e) => {
    if (e.target === viewport) closeDiagramLightbox();
  });

  viewport.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      scale = Math.max(0.25, Math.min(6, +(scale * factor).toFixed(3)));
      applyTransform();
    },
    { passive: false }
  );

  viewport.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    dragging = true;
    dragStartX = e.clientX - panX;
    dragStartY = e.clientY - panY;
    viewport.classList.add("grabbing");
  });

  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    panX = e.clientX - dragStartX;
    panY = e.clientY - dragStartY;
    applyTransform();
  });

  window.addEventListener("mouseup", () => {
    dragging = false;
    viewport.classList.remove("grabbing");
  });

  return backdrop;
}

export function openDiagramLightbox(svgMarkup: string): void {
  const modal = ensureModal();
  if (stageEl) {
    stageEl.innerHTML = svgMarkup;
    const svg = stageEl.querySelector("svg");
    if (svg) {
      svg.style.maxWidth = "none";
      svg.style.maxHeight = "none";
      svg.style.display = "block";

      // Extract intrinsic dimensions from viewBox so wide Mermaid/BPMN SVGs open
      // immediately large and razor-sharp at 100% instead of collapsing inside flexbox.
      const vb = svg.getAttribute("viewBox");
      let natW = 0;
      let natH = 0;
      if (vb) {
        const parts = vb.trim().split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
          natW = parts[2];
          natH = parts[3];
        }
      }
      if (!natW || !natH) {
        natW = parseFloat(svg.getAttribute("width") || "0") || 900;
        natH = parseFloat(svg.getAttribute("height") || "0") || 450;
      }

      const maxW = Math.max(400, window.innerWidth * 0.88);
      const maxH = Math.max(260, window.innerHeight * 0.8);
      const fitScale = Math.min(maxW / natW, maxH / natH, 2.2);
      svg.setAttribute("width", String(Math.round(natW * fitScale)));
      svg.setAttribute("height", String(Math.round(natH * fitScale)));
    }
  }
  resetView();
  modal.classList.remove("hidden");
}

export function closeDiagramLightbox(): void {
  modalEl?.classList.add("hidden");
}
