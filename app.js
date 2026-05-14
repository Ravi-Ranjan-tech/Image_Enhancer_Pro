/* FaceAI Studio — Vanilla JS
   Talks to the Supabase Edge Function `face-edit` for AI edits.
   Manual blur / day-night use the Canvas API locally. */

const SUPABASE_URL = "https://jnbvwmomteplrxsiuqnx.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpuYnZ3bW9tdGVwbHJ4c2l1cW54Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzczNjA3NzgsImV4cCI6MjA5MjkzNjc3OH0.-MP2DBl1guovcuiYfkQ0LFsKIZNJIWsDy0dUdrEYQF8";
const EDIT_URL = `${SUPABASE_URL}/functions/v1/face-edit`;

// ---------- State ----------
const state = {
  history: [],   // [{ url, label }]
  index: -1,
  loading: false,
  adjustments: { brightness: 100, contrast: 100, saturation: 100, blur: 0 },
};

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const dropzone = $("dropzone");
const fileInput = $("fileInput");
const viewer = $("viewer");
const mainImg = $("mainImg");
const loading = $("loadingOverlay");
const loadingLabel = $("loadingLabel");
const historyStrip = $("historyStrip");
const statusBox = $("statusBox");

// ---------- Helpers ----------
function setStatus(msg, kind = "") {
  statusBox.innerHTML = `<p class="${kind}">${msg}</p>`;
}
function setLoading(on, label = "Processing…") {
  state.loading = on;
  loading.classList.toggle("hidden", !on);
  loadingLabel.textContent = label;
}
function fileToDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
}
function loadImg(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("Image load failed"));
    img.src = src;
  });
}
function applyFilterStyle() {
  const a = state.adjustments;
  mainImg.style.filter = `brightness(${a.brightness}%) contrast(${a.contrast}%) saturate(${a.saturation}%) blur(${a.blur}px)`;
}

// ---------- History ----------
function pushHistory(url, label) {
  // drop any redo branch
  state.history = state.history.slice(0, state.index + 1);
  state.history.push({ url, label });
  state.index = state.history.length - 1;
  renderViewer();
  renderHistory();
  updateButtons();
}
function renderViewer() {
  const cur = state.history[state.index];
  if (!cur) {
    viewer.classList.add("hidden");
    dropzone.classList.remove("hidden");
    return;
  }
  dropzone.classList.add("hidden");
  viewer.classList.remove("hidden");
  mainImg.src = cur.url;
  applyFilterStyle();
}
function renderHistory() {
  historyStrip.innerHTML = "";
  state.history.forEach((h, i) => {
    const t = document.createElement("div");
    t.className = "thumb" + (i === state.index ? " active" : "");
    t.innerHTML = `<img src="${h.url}" alt=""><span>${i + 1}. ${h.label}</span>`;
    t.onclick = () => { state.index = i; renderViewer(); renderHistory(); updateButtons(); };
    historyStrip.appendChild(t);
  });
}
function updateButtons() {
  const has = state.index >= 0;
  $("undoBtn").disabled = state.index <= 0;
  $("redoBtn").disabled = state.index >= state.history.length - 1;
  $("downloadBtn").disabled = !has;
  $("resetBtn").disabled = !has;
  $("bestVersionBtn").disabled = !has || state.loading;
  document.querySelectorAll(".btn.tool").forEach(b => b.disabled = !has || state.loading);
}

// ---------- AI Edit via edge function ----------
async function aiEdit(prompt, label) {
  if (state.index < 0 || state.loading) return;
  const cur = state.history[state.index];
  setLoading(true, label);
  setStatus(`Running: ${label}…`);
  try {
    const res = await fetch(EDIT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ imageUrl: cur.url, prompt }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`AI failed (${res.status}): ${t}`);
    }
    const data = await res.json();
    if (!data.imageUrl) throw new Error("No image returned");
    pushHistory(data.imageUrl, label);
    setStatus(`✓ ${label} applied`, "ok");
  } catch (e) {
    console.error(e);
    setStatus(`✗ ${e.message}`, "err");
  } finally {
    setLoading(false);
    updateButtons();
  }
}

// ---------- Best Version pipeline ----------
async function bestVersion() {
  const steps = [
    { p: "Apply professional color correction: balance white levels, fix exposure, enhance natural skin tones, magazine-quality lighting. Preserve identity.", l: "Color Correction" },
    { p: "Make the person smile naturally with a warm, genuine, closed-or-soft expression. Keep facial features and identity intact.", l: "Natural Smile" },
    { p: "Replace background with a clean, soft studio gradient. Subject perfectly intact.", l: "Studio Background" },
    { p: "Final cinematic polish: subtle vignette, refined contrast, premium portrait finish. Preserve identity exactly.", l: "Final Polish" },
  ];
  for (const s of steps) {
    if (state.loading) break;
    await aiEdit(s.p, s.l);
  }
}

// ---------- Manual FX (canvas) ----------
const manual = {
  open: false,
  mode: "blur",      // 'blur' | 'night'
  region: { cx: .5, cy: .45, rx: .28, ry: .38 },
  intensity: 50,
  drag: null,
};

function openManual(mode) {
  if (state.index < 0) return;
  manual.mode = mode;
  manual.region = { cx: .5, cy: .45, rx: .28, ry: .38 };
  manual.intensity = 50;
  $("intensity").value = 50;
  $("intensityVal").textContent = 50;
  $("manualKicker").textContent = `Manual ${mode === "blur" ? "Blur" : "Night"}`;
  $("intensityLabel").textContent = mode === "blur" ? "Blur Strength" : "Darkness";
  const cur = state.history[state.index].url;
  $("manualImgFx").src = cur;
  $("manualImgSharp").src = cur;
  $("manualModal").classList.remove("hidden");
  syncManualPreview();
}
function closeManual() { $("manualModal").classList.add("hidden"); }

function syncManualPreview() {
  const r = manual.region;
  const i = manual.intensity;
  const fx = $("manualImgFx");
  if (manual.mode === "blur") {
    fx.style.filter = `blur(${Math.round(i / 100 * 24)}px)`;
  } else {
    fx.style.filter = `brightness(${Math.max(15, 100 - i * 0.85)}%) contrast(110%)`;
  }
  const clip = `ellipse(${r.rx * 100}% ${r.ry * 100}% at ${r.cx * 100}% ${r.cy * 100}%)`;
  $("manualImgSharp").style.clipPath = clip;
  $("manualImgSharp").style.webkitClipPath = clip;

  const move = $("moveHandle");
  move.style.left = `${(r.cx - r.rx) * 100}%`;
  move.style.top = `${(r.cy - r.ry) * 100}%`;
  move.style.width = `${r.rx * 200}%`;
  move.style.height = `${r.ry * 200}%`;
  const rh = $("resizeHandle");
  rh.style.left = `calc(${(r.cx + r.rx) * 100}% - 9px)`;
  rh.style.top = `calc(${(r.cy + r.ry) * 100}% - 9px)`;
}

function bindManualDrag() {
  const preview = $("manualPreview");
  const startDrag = (e, type) => {
    e.preventDefault();
    e.target.setPointerCapture?.(e.pointerId);
    manual.drag = { type, sx: e.clientX, sy: e.clientY, orig: { ...manual.region } };
  };
  $("moveHandle").addEventListener("pointerdown", e => startDrag(e, "move"));
  $("resizeHandle").addEventListener("pointerdown", e => startDrag(e, "resize"));
  preview.addEventListener("pointermove", e => {
    if (!manual.drag) return;
    const rect = preview.getBoundingClientRect();
    const dx = (e.clientX - manual.drag.sx) / rect.width;
    const dy = (e.clientY - manual.drag.sy) / rect.height;
    const o = manual.drag.orig;
    if (manual.drag.type === "move") {
      manual.region = {
        ...o,
        cx: Math.max(o.rx, Math.min(1 - o.rx, o.cx + dx)),
        cy: Math.max(o.ry, Math.min(1 - o.ry, o.cy + dy)),
      };
    } else {
      manual.region = {
        ...o,
        rx: Math.max(.05, Math.min(.5, o.rx + dx)),
        ry: Math.max(.05, Math.min(.5, o.ry + dy)),
      };
    }
    syncManualPreview();
  });
  preview.addEventListener("pointerup", () => manual.drag = null);
  preview.addEventListener("pointercancel", () => manual.drag = null);
}

async function applyManual() {
  if (state.index < 0) return;
  setLoading(true, manual.mode === "blur" ? "Manual blur" : "Manual night");
  try {
    const cur = state.history[state.index].url;
    const img = await loadImg(cur);
    const W = img.naturalWidth, H = img.naturalHeight;

    // Base canvas — full effect everywhere
    const base = document.createElement("canvas");
    base.width = W; base.height = H;
    const bctx = base.getContext("2d");
    if (manual.mode === "blur") {
      const px = Math.max(4, Math.round(manual.intensity / 100 * 60));
      bctx.filter = `blur(${px}px)`;
      const pad = px * 2;
      bctx.drawImage(img, -pad, -pad, W + pad * 2, H + pad * 2);
      bctx.filter = "none";
    } else {
      bctx.drawImage(img, 0, 0);
      const dark = 0.35 + manual.intensity / 100 * 0.6;
      bctx.fillStyle = `rgba(5,10,25,${dark})`;
      bctx.fillRect(0, 0, W, H);
    }

    // Subject layer with feathered ellipse mask
    const subj = document.createElement("canvas");
    subj.width = W; subj.height = H;
    const sctx = subj.getContext("2d");
    sctx.drawImage(img, 0, 0);

    const r = manual.region;
    const cx = r.cx * W, cy = r.cy * H;
    const rx = r.rx * W, ry = r.ry * H;
    const maxR = Math.max(rx, ry);

    const mask = document.createElement("canvas");
    mask.width = W; mask.height = H;
    const mctx = mask.getContext("2d");
    mctx.save();
    mctx.translate(cx, cy);
    mctx.scale(rx / maxR, ry / maxR);
    mctx.translate(-cx, -cy);
    const grad = mctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(0.65, "rgba(0,0,0,1)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    mctx.fillStyle = grad;
    mctx.fillRect(cx - maxR * 1.2, cy - maxR * 1.2, maxR * 2.4, maxR * 2.4);
    mctx.restore();

    sctx.globalCompositeOperation = "destination-in";
    sctx.drawImage(mask, 0, 0);
    sctx.globalCompositeOperation = "source-over";

    bctx.drawImage(subj, 0, 0);

    const url = base.toDataURL("image/png");
    pushHistory(url, manual.mode === "blur" ? "Manual Blur" : "Manual Night");
    setStatus(`✓ Manual ${manual.mode} applied`, "ok");
    closeManual();
  } catch (e) {
    console.error(e);
    setStatus(`✗ ${e.message}`, "err");
  } finally {
    setLoading(false);
    updateButtons();
  }
}

// ---------- Bake CSS adjustments ----------
async function bakeAdjustments() {
  if (state.index < 0) return;
  const a = state.adjustments;
  if (a.brightness === 100 && a.contrast === 100 && a.saturation === 100 && a.blur === 0) {
    setStatus("Nothing to bake.", "err"); return;
  }
  setLoading(true, "Baking adjustments");
  try {
    const img = await loadImg(state.history[state.index].url);
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext("2d");
    ctx.filter = `brightness(${a.brightness}%) contrast(${a.contrast}%) saturate(${a.saturation}%) blur(${a.blur}px)`;
    ctx.drawImage(img, 0, 0);
    const url = c.toDataURL("image/png");
    // reset sliders
    state.adjustments = { brightness: 100, contrast: 100, saturation: 100, blur: 0 };
    ["brightness", "contrast", "saturation", "cssblur"].forEach(id => $(id).value = id === "cssblur" ? 0 : 100);
    ["brVal", "ctVal", "saVal"].forEach(id => $(id).textContent = 100);
    $("blVal").textContent = 0;
    pushHistory(url, "Adjustments");
    setStatus("✓ Adjustments baked", "ok");
  } catch (e) {
    setStatus(`✗ ${e.message}`, "err");
  } finally {
    setLoading(false);
    updateButtons();
  }
}

// ---------- File input ----------
async function handleFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    setStatus("Please choose an image file.", "err"); return;
  }
  const url = await fileToDataURL(file);
  state.history = []; state.index = -1;
  pushHistory(url, "Original");
  setStatus("✓ Image loaded — ready to edit", "ok");
}

// ---------- Wire up ----------
function init() {
  // upload
  dropzone.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", e => handleFile(e.target.files[0]));
  ["dragover", "dragenter"].forEach(ev => dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.add("drag"); }));
  ["dragleave", "drop"].forEach(ev => dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.remove("drag"); }));
  dropzone.addEventListener("drop", e => handleFile(e.dataTransfer.files[0]));

  // top bar
  $("undoBtn").onclick = () => { if (state.index > 0) { state.index--; renderViewer(); renderHistory(); updateButtons(); } };
  $("redoBtn").onclick = () => { if (state.index < state.history.length - 1) { state.index++; renderViewer(); renderHistory(); updateButtons(); } };
  $("downloadBtn").onclick = () => {
    const cur = state.history[state.index]; if (!cur) return;
    const a = document.createElement("a"); a.href = cur.url; a.download = `faceai-${Date.now()}.png`; a.click();
  };
  $("resetBtn").onclick = () => { if (state.history.length) { state.index = 0; renderViewer(); renderHistory(); updateButtons(); } };

  // Best version
  $("bestVersionBtn").onclick = bestVersion;

  // Tool buttons (data-prompt)
  document.querySelectorAll(".btn.tool[data-prompt]").forEach(b => {
    b.onclick = () => aiEdit(b.dataset.prompt, b.dataset.label);
  });

  // Auto blur / night
  $("autoBlurBtn").onclick = () => aiEdit(
    "Apply realistic depth-of-field background blur. Detect the main subject and keep them perfectly sharp; blur the entire background with smooth natural bokeh. Preserve identity exactly.",
    "Auto Blur"
  );
  $("autoNightBtn").onclick = () => aiEdit(
    "Convert to a nighttime scene: keep the subject's brightness and skin tones intact, but make the background dark with deep shadows and a subtle cool blue tint. Subject lit naturally as if under a spotlight at night. Preserve identity.",
    "Auto Night"
  );
  $("manualBlurBtn").onclick = () => openManual("blur");
  $("manualNightBtn").onclick = () => openManual("night");

  // Manual modal
  $("manualCancel").onclick = closeManual;
  $("manualReset").onclick = () => { manual.region = { cx: .5, cy: .45, rx: .28, ry: .38 }; syncManualPreview(); };
  $("manualApply").onclick = applyManual;
  $("intensity").addEventListener("input", e => { manual.intensity = +e.target.value; $("intensityVal").textContent = e.target.value; syncManualPreview(); });
  bindManualDrag();

  // Adjustments
  const adjMap = { brightness: "brVal", contrast: "ctVal", saturation: "saVal", cssblur: "blVal" };
  Object.entries(adjMap).forEach(([id, labelId]) => {
    $(id).addEventListener("input", e => {
      const v = +e.target.value;
      $(labelId).textContent = v;
      const key = id === "cssblur" ? "blur" : id;
      state.adjustments[key] = v;
      applyFilterStyle();
    });
  });
  $("bakeBtn").onclick = bakeAdjustments;

  updateButtons();
}
init();
