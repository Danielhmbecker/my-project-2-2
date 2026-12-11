import * as THREE from './lib/three/three.module.min.js';
import { OrbitControls } from './lib/three/OrbitControls.js';
import { SWATCH_SUGGESTIONS } from './colors.js';
import { parseCrochetPattern } from './parser.js';
import { assemblePattern } from './solver.js';
import { YarnMaterialLibrary } from './yarnMaterials.js';
import { createStitchGeometries, buildAmigurumiSceneObject } from './stitchBuilder.js';
import { PATTERN_PRESETS } from './presets.js';
import { analyzeCrochetPhoto } from './photoAnalyzer.js';

// Application State
const state = {
  activePresetId: 'pastelillo',
  patternText: PATTERN_PRESETS[0].pattern,
  hookMmOverride: null,
  eyeMmOverride: null,
  parsed: null,
  assembled: null,
  viewMode: 'stitches', // 'stitches' | 'smooth' | 'topology'
  exploded: false,
  autoSpin: false,
  showGrid: true,
  darkStudio: false,
  showEyes: true,
  showCatFace: true,
  showSprinkles: true,
  showButtons: false,
  visibleParts: {},
  colorOverrides: {},
  highlightPartId: null,
  highlightRoundNum: null,
  maxGlobalRound: 9999,
  totalTimelineRounds: 1,
  roundTimeline: [],
  animating: false,
  animTimer: null,
  uploadedPhotos: [],
  activePhotoIdx: 0,
  lastScanResult: null
};

// DOM References
const dom = {
  sidebar: document.getElementById('sidebar'),
  toggleSidebarBtn: document.getElementById('toggleSidebarBtn'),
  openSidebarBtn: document.getElementById('openSidebarBtn'),
  hookMmInput: document.getElementById('hookMmInput'),
  eyeMmInput: document.getElementById('eyeMmInput'),
  eyeLabelMm: document.getElementById('eyeLabelMm'),
  sizeReadout: document.getElementById('sizeReadout'),
  stitchReadout: document.getElementById('stitchReadout'),
  patternEditor: document.getElementById('patternEditor'),
  validationBadge: document.getElementById('validationBadge'),
  roundsBreakdown: document.getElementById('roundsBreakdown'),
  partsList: document.getElementById('partsList'),
  presetsList: document.getElementById('presetsList'),
  resetColorsBtn: document.getElementById('resetColorsBtn'),
  formatBtn: document.getElementById('formatBtn'),
  toggleEyes: document.getElementById('toggleEyes'),
  toggleCatFace: document.getElementById('toggleCatFace'),
  toggleSprinkles: document.getElementById('toggleSprinkles'),
  toggleButtons: document.getElementById('toggleButtons'),
  photoDropzone: document.getElementById('photoDropzone'),
  photoFileInput: document.getElementById('photoFileInput'),
  photoThumbs: document.getElementById('photoThumbs'),
  photoAnalyzerBox: document.getElementById('photoAnalyzerBox'),
  photoPreviewCanvas: document.getElementById('photoPreviewCanvas'),
  scanHookMm: document.getElementById('scanHookMm'),
  scanHeightCm: document.getElementById('scanHeightCm'),
  cropTopSlider: document.getElementById('cropTopSlider'),
  cropBotSlider: document.getElementById('cropBotSlider'),
  bgTolSlider: document.getElementById('bgTolSlider'),
  valCropTop: document.getElementById('valCropTop'),
  valCropBot: document.getElementById('valCropBot'),
  valBgTol: document.getElementById('valBgTol'),
  scanSummary: document.getElementById('scanSummary'),
  generateFromPhotoBtn: document.getElementById('generateFromPhotoBtn'),
  viewportWrap: document.getElementById('viewportWrap'),
  renderCanvas: document.getElementById('renderCanvas'),
  viewModeGroup: document.getElementById('viewModeGroup'),
  explodeBtn: document.getElementById('explodeBtn'),
  spinBtn: document.getElementById('spinBtn'),
  gridBtn: document.getElementById('gridBtn'),
  themeBtn: document.getElementById('themeBtn'),
  snapshotBtn: document.getElementById('snapshotBtn'),
  roundScrubber: document.getElementById('roundScrubber'),
  scrubberLabel: document.getElementById('scrubberLabel'),
  scrubberCounter: document.getElementById('scrubberCounter'),
  playAnimBtn: document.getElementById('playAnimBtn'),
  toastMsg: document.getElementById('toastMsg')
};

// Three.js Setup
const renderer = new THREE.WebGLRenderer({
  canvas: dom.renderCanvas,
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(35, 1, 1, 1500);
camera.position.set(82, 74, 152);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.target.set(0, 36, 4);
controls.minDistance = 45;
controls.maxDistance = 360;
controls.maxPolarAngle = Math.PI * 0.56;

// Studio Three-Point Lighting
const hemiLight = new THREE.HemisphereLight('#fffaf2', '#cab8a2', 1.15);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight('#fff8ee', 1.6);
keyLight.position.set(110, 175, 130);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 20;
keyLight.shadow.camera.far = 450;
keyLight.shadow.camera.left = -90;
keyLight.shadow.camera.right = 90;
keyLight.shadow.camera.top = 120;
keyLight.shadow.camera.bottom = -60;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight('#dcecff', 0.65);
fillLight.position.set(-125, 95, 85);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight('#ffe4f0', 0.80);
rimLight.position.set(0, 120, -145);
scene.add(rimLight);

// Ground Shadow Floor & 1cm Reference Craft Grid (1 unit = 1 mm, 200mm x 200mm / 20 divisions = 1cm squares)
const shadowFloor = new THREE.Mesh(
  new THREE.CircleGeometry(145, 64),
  new THREE.ShadowMaterial({ opacity: 0.14 })
);
shadowFloor.rotation.x = -Math.PI / 2;
shadowFloor.position.y = -0.2;
shadowFloor.receiveShadow = true;
scene.add(shadowFloor);

const craftGrid = new THREE.GridHelper(200, 20, '#b5a48f', '#d9cebe');
craftGrid.position.y = -0.15;
craftGrid.material.transparent = true;
craftGrid.material.opacity = 0.55;
scene.add(craftGrid);

// Shared Resources
const yarnMaterials = new YarnMaterialLibrary();
const stitchTemplates = createStitchGeometries();
let modelGroup = null;

function disposeObjectGroup(group) {
  if (!group) return;
  group.traverse((obj) => {
    if (obj.geometry && !Object.values(stitchTemplates).includes(obj.geometry)) {
      obj.geometry.dispose();
    }
  });
  scene.remove(group);
}

function showToast(msg) {
  dom.toastMsg.textContent = msg;
  dom.toastMsg.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => dom.toastMsg.classList.remove('show'), 2200);
}

function rebuildTimeline(assembled) {
  const list = [];
  for (const inst of assembled.instances) {
    for (const ring of inst.profile.rings) {
      list.push({
        partId: inst.part.id,
        partName: inst.displayName || inst.part.name,
        roundNum: ring.roundNum,
        notation: ring.round.notation,
        count: ring.round.count
      });
    }
  }
  state.roundTimeline = list;
  state.totalTimelineRounds = Math.max(1, list.length);
}

function syncScrubberUI() {
  const maxR = state.totalTimelineRounds;
  dom.roundScrubber.max = String(maxR);
  const clamped = Math.min(state.maxGlobalRound, maxR);
  dom.roundScrubber.value = String(clamped);

  if (clamped >= maxR) {
    dom.scrubberLabel.textContent = `Complete Model`;
    dom.scrubberCounter.textContent = `${maxR} / ${maxR} rounds`;
  } else {
    const info = state.roundTimeline[Math.max(0, clamped - 1)];
    dom.scrubberLabel.textContent = info
      ? `${info.partName} · R${info.roundNum}: ${info.notation}`
      : `Round ${clamped}`;
    dom.scrubberCounter.textContent = `${clamped} / ${maxR} (${info ? info.count : 0} sts)`;
  }
}

function rebuild3DModel() {
  if (!state.assembled) return;
  disposeObjectGroup(modelGroup);

  const result = buildAmigurumiSceneObject(
    state.assembled,
    yarnMaterials,
    stitchTemplates,
    {
      viewMode: state.viewMode,
      exploded: state.exploded,
      visibleParts: state.visibleParts,
      colorOverrides: state.colorOverrides,
      highlightPartId: state.highlightPartId,
      highlightRoundNum: state.highlightRoundNum,
      maxGlobalRound: state.maxGlobalRound,
      showEyes: state.showEyes,
      showCatFace: state.showCatFace,
      showSprinkles: state.showSprinkles,
      showButtons: state.showButtons
    }
  );

  modelGroup = result.root;
  scene.add(modelGroup);
}

function renderRoundsBreakdown() {
  const parsed = state.parsed;
  if (!parsed) return;

  dom.roundsBreakdown.innerHTML = '';
  for (const part of parsed.parts) {
    const block = document.createElement('div');
    block.className = 'part-block';

    const totalPartSts = part.rounds.reduce((a, r) => a + r.count, 0);
    const head = document.createElement('div');
    head.className = 'part-block-head';
    head.innerHTML = `
      <span>${part.name}${part.multiplier > 1 ? ` (×${part.multiplier})` : ''}</span>
      <span class="part-block-meta">${part.rounds.length} rounds · ${totalPartSts} sts</span>
    `;
    head.addEventListener('mouseenter', () => {
      state.highlightPartId = part.id;
      state.highlightRoundNum = null;
      rebuild3DModel();
    });
    head.addEventListener('mouseleave', () => {
      state.highlightPartId = null;
      state.highlightRoundNum = null;
      rebuild3DModel();
    });
    block.appendChild(head);

    const rowsWrap = document.createElement('div');
    for (const r of part.rounds) {
      const row = document.createElement('div');
      row.className = 'round-row';
      const overrideHex = state.colorOverrides[part.id];
      let dotBg = overrideHex || r.color.hex;
      let colorTitle = r.color.name;
      if (!overrideHex && r.stitchColors) {
        const uniq = [...new Map(r.stitchColors.map((c) => [c.name, c])).values()];
        if (uniq.length >= 2) {
          dotBg = `linear-gradient(135deg, ${uniq[0].hex} 50%, ${uniq[1].hex} 50%)`;
          colorTitle = uniq.map((c) => c.name).join(' + ');
        }
      }
      row.innerHTML = `
        <span class="round-num">R${r.roundNum}</span>
        <span class="color-dot" style="background:${dotBg}" title="${colorTitle}"></span>
        <span class="round-notation" title="${r.notation}">${r.notation}</span>
        <span class="round-badge ${r.status}" title="${r.validationMsg}">${r.count}</span>
      `;
      row.addEventListener('mouseenter', () => {
        state.highlightPartId = part.id;
        state.highlightRoundNum = r.roundNum;
        rebuild3DModel();
      });
      row.addEventListener('mouseleave', () => {
        state.highlightPartId = null;
        state.highlightRoundNum = null;
        rebuild3DModel();
      });
      row.addEventListener('click', () => {
        // Jump scrubber right to this round!
        const idx = state.roundTimeline.findIndex(
          (item) => item.partId === part.id && item.roundNum === r.roundNum
        );
        if (idx >= 0) {
          stopAnimation();
          state.maxGlobalRound = idx + 1;
          syncScrubberUI();
          rebuild3DModel();
        }
      });
      rowsWrap.appendChild(row);
    }
    block.appendChild(rowsWrap);
    dom.roundsBreakdown.appendChild(block);
  }
}

function renderPartsList() {
  const parsed = state.parsed;
  if (!parsed) return;

  dom.partsList.innerHTML = '';
  for (const part of parsed.parts) {
    const card = document.createElement('div');
    card.className = 'part-card';

    const isHidden = state.visibleParts[part.id] === false;
    const totalSts = part.rounds.reduce((a, r) => a + r.count, 0);
    const activeHex = state.colorOverrides[part.id] || part.rounds[0]?.color.hex || '#f4ead8';

    const top = document.createElement('div');
    top.className = 'part-card-top';
    top.innerHTML = `
      <span class="color-dot" style="background:${activeHex}"></span>
      <span class="part-title">${part.name}${part.multiplier > 1 ? ` ×${part.multiplier}` : ''}</span>
      <span class="part-block-meta">${part.rounds.length}R · ${totalSts} sts</span>
      <button class="part-vis-btn ${isHidden ? 'hidden-part' : ''}">${isHidden ? 'Hidden' : 'Visible'}</button>
    `;
    top.querySelector('.part-vis-btn').addEventListener('click', () => {
      state.visibleParts[part.id] = isHidden ? true : false;
      renderPartsList();
      rebuild3DModel();
    });
    card.appendChild(top);

    const colorsRow = document.createElement('div');
    colorsRow.className = 'part-card-colors';
    for (const sw of SWATCH_SUGGESTIONS.slice(0, 8)) {
      const btn = document.createElement('button');
      btn.className = 'swatch-mini' + (activeHex.toLowerCase() === sw.hex.toLowerCase() && state.colorOverrides[part.id] ? ' selected' : '');
      btn.style.background = sw.hex;
      btn.title = sw.name;
      btn.addEventListener('click', () => {
        state.colorOverrides[part.id] = sw.hex;
        renderPartsList();
        renderRoundsBreakdown();
        rebuild3DModel();
      });
      colorsRow.appendChild(btn);
    }

    const customPicker = document.createElement('input');
    customPicker.type = 'color';
    customPicker.className = 'color-picker-input';
    customPicker.value = activeHex;
    customPicker.title = 'Custom yarn color';
    customPicker.addEventListener('input', (e) => {
      state.colorOverrides[part.id] = e.target.value;
      renderPartsList();
      renderRoundsBreakdown();
      rebuild3DModel();
    });
    colorsRow.appendChild(customPicker);

    if (state.colorOverrides[part.id]) {
      const clr = document.createElement('button');
      clr.className = 'text-btn';
      clr.textContent = 'Default';
      clr.addEventListener('click', () => {
        delete state.colorOverrides[part.id];
        renderPartsList();
        renderRoundsBreakdown();
        rebuild3DModel();
      });
      colorsRow.appendChild(clr);
    }

    card.appendChild(colorsRow);
    dom.partsList.appendChild(card);
  }
}

function renderPresetsList() {
  dom.presetsList.innerHTML = '';
  for (const preset of PATTERN_PRESETS) {
    const card = document.createElement('button');
    card.className = 'preset-card' + (state.activePresetId === preset.id ? ' active' : '');
    card.innerHTML = `
      <div class="preset-head">
        <span class="preset-name">${preset.name}</span>
        <span class="preset-badge">${preset.badge}</span>
      </div>
      <div class="preset-sub">${preset.subtitle}</div>
    `;
    card.addEventListener('click', () => loadPreset(preset.id));
    dom.presetsList.appendChild(card);
  }
}

function updatePatternPipeline(resetTimeline = true) {
  const parsed = parseCrochetPattern(state.patternText);

  if (state.hookMmOverride !== null) parsed.hookMm = state.hookMmOverride;
  else dom.hookMmInput.value = parsed.hookMm.toFixed(1);

  if (state.eyeMmOverride !== null) parsed.eyeMm = state.eyeMmOverride;
  else dom.eyeMmInput.value = parsed.eyeMm.toFixed(1);

  dom.eyeLabelMm.textContent = parsed.eyeMm;

  const assembled = assemblePattern(parsed);
  state.parsed = parsed;
  state.assembled = assembled;

  rebuildTimeline(assembled);
  if (resetTimeline) {
    state.maxGlobalRound = state.totalTimelineRounds;
  } else {
    state.maxGlobalRound = Math.min(state.maxGlobalRound, state.totalTimelineRounds);
  }

  // Update specs bar
  const hCm = (assembled.dimensionsMm.height / 10).toFixed(1);
  const wCm = (assembled.dimensionsMm.width / 10).toFixed(1);
  dom.sizeReadout.textContent = `${hCm}×${wCm}cm`;
  dom.stitchReadout.textContent = `${parsed.stats.totalStitches}`;

  const { errors, warnings, totalRounds } = parsed.stats;
  dom.validationBadge.className = 'status-pill ' + (errors > 0 ? 'error' : warnings > 0 ? 'warn' : 'ok');
  dom.validationBadge.textContent = errors > 0
    ? `${errors} count error${errors > 1 ? 's' : ''}`
    : warnings > 0
      ? `${warnings} warning${warnings > 1 ? 's' : ''} · ${totalRounds}R`
      : `Valid · ${totalRounds} rounds`;

  syncScrubberUI();
  renderRoundsBreakdown();
  renderPartsList();
  rebuild3DModel();
}

function loadPreset(id) {
  const preset = PATTERN_PRESETS.find((p) => p.id === id);
  if (!preset) return;
  stopAnimation();
  state.activePresetId = preset.id;
  state.patternText = preset.pattern;
  state.hookMmOverride = null;
  state.eyeMmOverride = null;
  state.visibleParts = {};
  state.colorOverrides = {};
  dom.patternEditor.value = preset.pattern;

  const tempParsed = parseCrochetPattern(preset.pattern);
  state.showSprinkles = tempParsed.enableSprinkles;
  state.showCatFace = tempParsed.enableCatFace;
  state.showButtons = tempParsed.enableButtons;
  state.showEyes = tempParsed.parts.some((p) => p.role === 'head' || p.role === 'body');
  dom.toggleSprinkles.checked = state.showSprinkles;
  dom.toggleCatFace.checked = state.showCatFace;
  dom.toggleButtons.checked = state.showButtons;
  dom.toggleEyes.checked = state.showEyes;

  renderPresetsList();
  updatePatternPipeline(true);
  setCameraView('threeQuarter');
  showToast(`Loaded ${preset.name}`);
}

function setCameraView(mode) {
  const h = state.assembled ? state.assembled.dimensionsMm.height : 72;
  const centerY = Math.max(20, h * 0.48);
  const dist = Math.max(120, h * 2.35);

  controls.target.set(0, centerY, 2);
  if (mode === 'front') {
    camera.position.set(0, centerY + 6, dist);
  } else if (mode === 'side') {
    camera.position.set(dist, centerY + 6, 0);
  } else if (mode === 'top') {
    camera.position.set(0, centerY + dist * 0.95, 22);
  } else {
    camera.position.set(dist * 0.52, centerY + dist * 0.25, dist * 0.88);
  }
  controls.update();
}

function stopAnimation() {
  state.animating = false;
  clearInterval(state.animTimer);
  dom.playAnimBtn.textContent = '▶';
}

function toggleAnimation() {
  if (state.animating) {
    stopAnimation();
    return;
  }
  if (state.maxGlobalRound >= state.totalTimelineRounds) {
    state.maxGlobalRound = 1;
  }
  state.animating = true;
  dom.playAnimBtn.textContent = '❚❚';
  syncScrubberUI();
  rebuild3DModel();

  state.animTimer = setInterval(() => {
    if (state.maxGlobalRound >= state.totalTimelineRounds) {
      stopAnimation();
      return;
    }
    state.maxGlobalRound++;
    syncScrubberUI();
    rebuild3DModel();
  }, 190);
}

// Wire Events
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

let editDebounce = null;
dom.patternEditor.addEventListener('input', () => {
  state.patternText = dom.patternEditor.value;
  state.activePresetId = null;
  renderPresetsList();
  clearTimeout(editDebounce);
  editDebounce = setTimeout(() => updatePatternPipeline(true), 220);
});

document.querySelectorAll('#quickChips .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const snippet = btn.dataset.insert;
    const el = dom.patternEditor;
    const start = el.selectionStart || 0;
    const end = el.selectionEnd || 0;
    el.value = el.value.slice(0, start) + snippet + el.value.slice(end);
    el.focus();
    el.selectionStart = el.selectionEnd = start + snippet.length;
    state.patternText = el.value;
    updatePatternPipeline(true);
  });
});

dom.hookMmInput.addEventListener('input', () => {
  const v = parseFloat(dom.hookMmInput.value);
  if (v >= 1 && v <= 15) {
    state.hookMmOverride = v;
    updatePatternPipeline(false);
  }
});

dom.eyeMmInput.addEventListener('input', () => {
  const v = parseFloat(dom.eyeMmInput.value);
  if (v >= 2 && v <= 30) {
    state.eyeMmOverride = v;
    updatePatternPipeline(false);
  }
});

dom.toggleEyes.addEventListener('change', (e) => {
  state.showEyes = e.target.checked;
  rebuild3DModel();
});
dom.toggleCatFace.addEventListener('change', (e) => {
  state.showCatFace = e.target.checked;
  rebuild3DModel();
});
dom.toggleSprinkles.addEventListener('change', (e) => {
  state.showSprinkles = e.target.checked;
  rebuild3DModel();
});
dom.toggleButtons.addEventListener('change', (e) => {
  state.showButtons = e.target.checked;
  rebuild3DModel();
});

// Photo Scan Analyzer Wiring
function runPhotoAnalysisPreview() {
  const photo = state.uploadedPhotos[state.activePhotoIdx];
  if (!photo) return;

  dom.photoAnalyzerBox.style.display = 'flex';
  const cropTopPct = parseInt(dom.cropTopSlider.value, 10) / 100;
  const cropBottomPct = parseInt(dom.cropBotSlider.value, 10) / 100;
  const bgTolerance = parseInt(dom.bgTolSlider.value, 10);
  const hookMm = parseFloat(dom.scanHookMm.value) || 5.0;
  const targetHeightCm = parseFloat(dom.scanHeightCm.value) || 6.5;

  dom.valCropTop.textContent = `${Math.round(cropTopPct * 100)}%`;
  dom.valCropBot.textContent = `${Math.round(cropBottomPct * 100)}%`;
  dom.valBgTol.textContent = String(bgTolerance);

  // Draw scaled preview into offscreen buffer for fast pixel analysis
  const canvas = dom.photoPreviewCanvas;
  const ctx = canvas.getContext('2d');
  const maxDim = 240;
  const scale = Math.min(maxDim / photo.img.naturalWidth, maxDim / photo.img.naturalHeight);
  const w = Math.max(40, Math.round(photo.img.naturalWidth * scale));
  const h = Math.max(40, Math.round(photo.img.naturalHeight * scale));
  canvas.width = w;
  canvas.height = h;
  ctx.drawImage(photo.img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const result = analyzeCrochetPhoto(imgData, {
    cropTopPct,
    cropBottomPct,
    bgTolerance,
    hookMm,
    targetHeightCm
  });
  state.lastScanResult = result;

  // Render overlay mask + round slice lines on preview canvas
  const overlay = ctx.createImageData(w, h);
  overlay.data.set(imgData.data);
  const { mask, bounds } = result.segmentation;
  for (let y = 0; y < h; y++) {
    const insideCrop = y >= bounds.cropBox.yStart && y <= bounds.cropBox.yEnd;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (!insideCrop) {
        overlay.data[idx] *= 0.45;
        overlay.data[idx + 1] *= 0.45;
        overlay.data[idx + 2] *= 0.45;
      } else if (mask[y * w + x]) {
        // Subtle teal silhouette tint
        overlay.data[idx] = Math.round(overlay.data[idx] * 0.78 + 34 * 0.22);
        overlay.data[idx + 1] = Math.round(overlay.data[idx + 1] * 0.78 + 181 * 0.22);
        overlay.data[idx + 2] = Math.round(overlay.data[idx + 2] * 0.78 + 176 * 0.22);
      }
    }
  }
  ctx.putImageData(overlay, 0, 0);

  // Draw round slice guides
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  for (const r of result.rounds) {
    ctx.beginPath();
    ctx.moveTo(bounds.cropBox.xStart, r.midY);
    ctx.lineTo(bounds.cropBox.xEnd, r.midY);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const uniqueColors = [...new Set(result.rounds.flatMap((r) => [r.colL.name, r.colC.name]))];
  dom.scanSummary.innerHTML = `
    <strong>Estimated:</strong> ${result.metrics.numRounds} rounds · max ${result.metrics.maxStitches} sts · ~${result.metrics.estimatedWidthCm} cm wide<br/>
    <strong>Colors:</strong> ${uniqueColors.join(', ')}<br/>
    <strong>Eyes:</strong> ${result.metrics.hasDetectedEyes ? `Detected (~R${result.metrics.eyeRoundApprox})` : 'None auto-detected'}
  `;
}

function handlePhotoFiles(files) {
  const imageFiles = [...files].filter((f) => f.type.startsWith('image/')).slice(0, 4);
  if (imageFiles.length === 0) return;

  state.uploadedPhotos = [];
  state.activePhotoIdx = 0;
  dom.photoThumbs.innerHTML = '';

  imageFiles.forEach((file, idx) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      state.uploadedPhotos[idx] = { name: file.name, url, img };
      const thumb = document.createElement('img');
      thumb.src = url;
      thumb.className = 'photo-thumb' + (idx === 0 ? ' active' : '');
      thumb.title = file.name;
      thumb.addEventListener('click', () => {
        state.activePhotoIdx = idx;
        dom.photoThumbs.querySelectorAll('.photo-thumb').forEach((t, j) => t.classList.toggle('active', j === idx));
        runPhotoAnalysisPreview();
      });
      dom.photoThumbs.appendChild(thumb);
      if (idx === 0) runPhotoAnalysisPreview();
    };
    img.src = url;
  });
}

dom.photoFileInput.addEventListener('change', (e) => handlePhotoFiles(e.target.files));
dom.photoDropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dom.photoDropzone.classList.add('dragover');
});
dom.photoDropzone.addEventListener('dragleave', () => dom.photoDropzone.classList.remove('dragover'));
dom.photoDropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dom.photoDropzone.classList.remove('dragover');
  if (e.dataTransfer?.files) handlePhotoFiles(e.dataTransfer.files);
});

[dom.cropTopSlider, dom.cropBotSlider, dom.bgTolSlider, dom.scanHookMm, dom.scanHeightCm].forEach((el) => {
  el.addEventListener('input', runPhotoAnalysisPreview);
});

dom.generateFromPhotoBtn.addEventListener('click', () => {
  if (!state.lastScanResult) return;
  stopAnimation();
  state.patternText = state.lastScanResult.pattern;
  state.activePresetId = null;
  state.hookMmOverride = null;
  state.eyeMmOverride = null;
  state.visibleParts = {};
  state.colorOverrides = {};
  dom.patternEditor.value = state.patternText;

  state.showSprinkles = false;
  state.showCatFace = false;
  state.showButtons = false;
  state.showEyes = Boolean(state.lastScanResult.metrics.hasDetectedEyes);
  dom.toggleSprinkles.checked = false;
  dom.toggleCatFace.checked = false;
  dom.toggleButtons.checked = false;
  dom.toggleEyes.checked = state.showEyes;

  renderPresetsList();
  updatePatternPipeline(true);
  setCameraView('threeQuarter');
  showToast('Generated 3D crochet pattern from photo!');
});

dom.resetColorsBtn.addEventListener('click', () => {
  state.colorOverrides = {};
  state.visibleParts = {};
  renderPartsList();
  renderRoundsBreakdown();
  rebuild3DModel();
  showToast('Restored pattern yarn colors');
});

dom.formatBtn.addEventListener('click', async () => {
  if (!state.parsed) return;
  const lines = [`${state.parsed.title} (${state.parsed.hookMm}mm hook, ${state.parsed.eyeMm}mm eyes)`];
  for (const p of state.parsed.parts) {
    lines.push(`\n${p.name}${p.multiplier > 1 ? ` (x${p.multiplier})` : ''}:`);
    for (const r of p.rounds) {
      lines.push(`  R${r.roundNum}: ${r.notation} (${r.count}) [${r.color.name}]`);
    }
  }
  const text = lines.join('\n');
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copied formatted pattern to clipboard');
  } catch {
    dom.patternEditor.value = text;
    state.patternText = text;
    showToast('Formatted pattern into editor');
  }
});

dom.viewModeGroup.querySelectorAll('.seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    dom.viewModeGroup.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.viewMode = btn.dataset.mode;
    rebuild3DModel();
  });
});

dom.explodeBtn.addEventListener('click', () => {
  state.exploded = !state.exploded;
  dom.explodeBtn.classList.toggle('active', state.exploded);
  rebuild3DModel();
});

dom.spinBtn.addEventListener('click', () => {
  state.autoSpin = !state.autoSpin;
  dom.spinBtn.classList.toggle('active', state.autoSpin);
  controls.autoRotate = state.autoSpin;
  controls.autoRotateSpeed = 1.6;
});

dom.gridBtn.addEventListener('click', () => {
  state.showGrid = !state.showGrid;
  craftGrid.visible = state.showGrid;
  dom.gridBtn.classList.toggle('active', state.showGrid);
});

dom.themeBtn.addEventListener('click', () => {
  state.darkStudio = !state.darkStudio;
  dom.viewportWrap.classList.toggle('dark-studio', state.darkStudio);
  dom.themeBtn.classList.toggle('active', state.darkStudio);
  dom.themeBtn.textContent = state.darkStudio ? 'Light Studio' : 'Dark Studio';
  craftGrid.material.opacity = state.darkStudio ? 0.22 : 0.55;
});

dom.snapshotBtn.addEventListener('click', () => {
  renderer.render(scene, camera);
  const link = document.createElement('a');
  link.download = `${state.activePresetId || 'amigurumi'}-crochet3d.png`;
  link.href = dom.renderCanvas.toDataURL('image/png');
  link.click();
  showToast('Saved 3D PNG snapshot');
});

document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => setCameraView(btn.dataset.cam));
});

dom.roundScrubber.addEventListener('input', (e) => {
  stopAnimation();
  state.maxGlobalRound = parseInt(e.target.value, 10);
  syncScrubberUI();
  rebuild3DModel();
});

dom.playAnimBtn.addEventListener('click', toggleAnimation);

dom.openSidebarBtn.addEventListener('click', () => dom.sidebar.classList.add('open'));
dom.toggleSidebarBtn.addEventListener('click', () => dom.sidebar.classList.remove('open'));

// Resize Observer & Render Loop
function handleResize() {
  const rect = dom.viewportWrap.getBoundingClientRect();
  const w = Math.max(100, rect.width);
  const h = Math.max(100, rect.height);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

const resizeObserver = new ResizeObserver(handleResize);
resizeObserver.observe(dom.viewportWrap);
window.addEventListener('resize', handleResize);

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

// Initialize App
loadPreset('pastelillo');
handleResize();
animate();
