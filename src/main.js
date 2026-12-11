import * as THREE from './lib/three/three.module.min.js';
import { OrbitControls } from './lib/three/OrbitControls.js';
import { SWATCH_SUGGESTIONS } from './colors.js';
import { parseCrochetPattern } from './parser.js';
import { assemblePattern } from './solver.js';
import { YarnMaterialLibrary } from './yarnMaterials.js';
import { createStitchGeometries, buildAmigurumiSceneObject } from './stitchBuilder.js';

const INITIAL_PATTERN = `Pastelillo Amigurumi Pattern (3mm hook, 8mm eyes)

• Base (Cupcake Liner):
• R1: MR, 6 sc (0:57)
• R2: 6 inc (12) (1:22)
• R3: (1 sc, 1 inc) x6 (18) (1:48)
• R4: (2 sc, 1 inc) x6 (24) (2:05)
• R5: (3 sc, 1 inc) x6 (30) (2:23)
• R6-end: Back loops only, hdc (change colors: Turquoise, Lilac, Fuchsia) (2:41-8:30)

• Head (Cream yarn):
• R1-5: MR, 6 sc -> 12 -> 18 -> 24 -> 24 sc (10:07-11:51)
• R6: (1 sc, 1 dec) x8 (16) (12:08)
• R7: (1 sc, 1 inc) x8 (24) (12:35)
• R8: (3 sc, 1 inc) x6 (30) (13:02)
• R9: (4 sc, 1 inc) x6 (36) (13:24)
• R10: 36 sc (13:49)
• R11: (5 sc, 1 inc) x6 (42) (14:10)
• R12-13: 42 sc (14:35)
• R14: (5 sc, 1 dec) x6 (36) (14:54)
• R15: (4 sc, 1 dec) x6 (30) (15:23)

• Parts:
• Ears (x2): MR, 4 sc -> 6 (R2) -> 9 (R3) (21:07)
• Arms (x2): MR, 7 sc, 4 more rows of 7 sc (23:13)
• Legs (x2): MR, 5 sc -> 10 (R2) -> 2 rows of 10 sc`;

// Application State
const state = {
  patternText: INITIAL_PATTERN,
  hookMmOverride: null,
  eyeMmOverride: null,
  stuffing: 0.85,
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
  visibleParts: {},
  colorOverrides: {},
  highlightPartId: null,
  highlightRoundNum: null,
  maxGlobalRound: 9999,
  totalTimelineRounds: 1,
  roundTimeline: [],
  animating: false,
  animTimer: null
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
  resetColorsBtn: document.getElementById('resetColorsBtn'),
  formatBtn: document.getElementById('formatBtn'),
  toggleEyes: document.getElementById('toggleEyes'),
  toggleCatFace: document.getElementById('toggleCatFace'),
  toggleSprinkles: document.getElementById('toggleSprinkles'),
  stuffingSlider: document.getElementById('stuffingSlider'),
  stuffingReadout: document.getElementById('stuffingReadout'),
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
      showSprinkles: state.showSprinkles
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
      const dotHex = overrideHex || r.color.hex;
      row.innerHTML = `
        <span class="round-num">R${r.roundNum}</span>
        <span class="color-dot" style="background:${dotHex}" title="${r.color.name}"></span>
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

function updatePatternPipeline(resetTimeline = true) {
  const parsed = parseCrochetPattern(state.patternText);

  if (state.hookMmOverride !== null) parsed.hookMm = state.hookMmOverride;
  else dom.hookMmInput.value = parsed.hookMm.toFixed(1);

  if (state.eyeMmOverride !== null) parsed.eyeMm = state.eyeMmOverride;
  else dom.eyeMmInput.value = parsed.eyeMm.toFixed(1);

  dom.eyeLabelMm.textContent = parsed.eyeMm;

  const assembled = assemblePattern(parsed, state.stuffing);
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

function initInitialPattern() {
  stopAnimation();
  state.patternText = INITIAL_PATTERN;
  state.hookMmOverride = null;
  state.eyeMmOverride = null;
  state.visibleParts = {};
  state.colorOverrides = {};
  dom.patternEditor.value = INITIAL_PATTERN;

  const tempParsed = parseCrochetPattern(INITIAL_PATTERN);
  state.showSprinkles = tempParsed.enableSprinkles;
  state.showCatFace = tempParsed.enableCatFace;
  state.showEyes = tempParsed.parts.some((p) => p.role === 'head');
  dom.toggleSprinkles.checked = state.showSprinkles;
  dom.toggleCatFace.checked = state.showCatFace;
  dom.toggleEyes.checked = state.showEyes;

  updatePatternPipeline(true);
  setCameraView('threeQuarter');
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
dom.stuffingSlider.addEventListener('input', (e) => {
  const val = parseInt(e.target.value, 10);
  state.stuffing = val / 100;
  dom.stuffingReadout.textContent = `${val}%`;
  updatePatternPipeline(false);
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
  link.download = 'amigurumi-crochet3d.png';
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
initInitialPattern();
handleResize();
animate();
