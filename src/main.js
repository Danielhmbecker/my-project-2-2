import * as THREE from './lib/three/three.module.min.js';
import { OrbitControls } from './lib/three/OrbitControls.js';
import { SWATCH_SUGGESTIONS } from './colors.js';
import { parseCrochetPattern } from './parser.js';
import { assemblePattern } from './solver.js';
import { YarnMaterialLibrary } from './yarnMaterials.js';
import { createStitchGeometries, buildAmigurumiSceneObject } from './stitchBuilder.js';

const PASTELILLO_PATTERN = `Pastelillo Amigurumi Pattern (3mm hook, 8mm eyes)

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

const DJ_MUSIC_PATTERN = `DJ Music amigurumi (11–12 cm):

Head (Lila):

• R1: MR, 6sc (6)
• R2: Inc x6 (12)
• R3: (1sc, inc) x6 (18)
• R4: (2sc, inc) x6 (24)
• R5: (3sc, inc) x6 (30)
• R6: (4sc, inc) x6 (36)
• R7–R12: 36sc (6 rounds)
• R13: (4sc, dec) x6 (30)
• R14: (3sc, dec) x6 (24)
• R15: (2sc, dec) x6 (18)
• R16: (1sc, dec) x6 (12)
• R17: Dec x6 (6) (01:17–06:31)

Hood (Carmine):

• R1: MR, 6sc (6)
• R2: Inc x6 (12)
• R3: (1sc, inc) x6 (18)
• R4: (2sc, inc) x6 (24)
• R5: (3sc, inc) x6 (30)
• R6: (4sc, inc) x6 (36)
• R7: (17sc, inc) x2 (38)
• R8–R12: 38sc (5 rounds)
• R13: (4sc, dec) x6, 1sc (32)
• R14: BLO 32sc (08:15–13:54)

Body (Carmine):

• R1: MR, 6sc (6)
• R2: Inc x6 (12)
• R3: (1sc, inc) x6 (18)
• R4: (2sc, inc) x6 (24)
• R5: (3sc, inc) x6 (30)
• R6: BLO 30sc
• R7: 30sc
• R8: (3sc, dec) x6 (24)
• R9–R10: 24sc (16:57–20:22)

Ears (x2, Carmine):

• R1: MR, 4sc (4)
• R2: (1sc, inc) x2 (6)
• R3: (1sc, inc) x3 (9)
• R4: (2sc, inc) x3 (12) (22:04–24:16)

Limbs (x4) & Tail (x1):

• MR, 8sc. Work 7 rounds for limbs, 8 rounds for tail with color changes (24:16–30:55).`;

const ADAGATINA_PATTERN = `Adagatina Amigurumi (2.5mm hook, 8mm eyes, 11 cm):

Head (x1, Tender Pink):

• R1: MR, 6 sc (6)
• R2: 6 inc (12)
• R3: (1 sc, inc) x6 (18)
• R4: (2 sc, inc) x6 (24)
• R5: (3 sc, inc) x6 (30)
• R6: (4 sc, inc) x6 (36)
• R7–R12: 36 sc (36)
• R13: (4 sc, dec) x6 (30)
• R14: (3 sc, dec) x6 (24)
• R15: (2 sc, dec) x6 (18)

Legs (x2, Tender Pink):

• R1: MR, 9 sc (9)
• R2–R4: 9 sc (9)

Body (x1, Tender Pink transitioning to Leaf Green):

• R5 (Union Round): 1 ch, 9 sc (leg 1) + 2 inc (front loops of ch), 9 sc (leg 2) + 2 inc (back loops of ch) (22)
• R6–R7: 22 sc (22)
• R8–R9: BLO, 22 sc [Leaf Green] (22)
• R10: (9 sc, dec) x2 (20)
• R11: 20 sc (20)
• R12: (8 sc, dec) x2 (18)
• R13: 18 sc (18)

Skirt (x1, Medium Yellow):

• R1: FLO (from R8 of body), (1 sc, inc) around (33)
• R2–R3: 33 sc (33)

Dress Details (x1, Leaf Green):

• R1: Work in remaining front loops from R9 of body: (ch 3, skip 1, sl st in next) repeat around.

Arms (x2, Tender Pink):

• R1: MR, 7 sc (7)
• R2–R7: 7 sc (7)

Ears (x2, Tender Pink):

• R1: MR, 4 sc (4)
• R2: (1 sc, inc) x2 (6)
• R3: (1 sc, inc) x3 (9)
• R4: (2 sc, inc) x3 (12)

Antennae/Tail Cords (x3, Leaf Green or Tender Pink):

• R1: ch 6 (for antennae) or ch 12 (for tail), work back with sl st, repeat in 4 rows, join into cord shape.

Wings (x2, White):

• R1: MR, 5 sc (5)
• R2: 5 inc (10)
• R3–R4: 10 sc (10)
• [Repeat for second piece to join]
• Union Round: 20 sc (20)
• R6: (3 sc, dec) x4 (16)
• R7: (2 sc, dec) x4 (12)
• R8: (1 sc, dec) x4, finish with flat closure.

Capullo Tail Tip (x1, Mexican Pink):

• R1: MR, 5 sc (5)
• R2: 5 inc (10)
• R3–R4: 10 sc (10)
• R5: 5 dec (5)

Assembly & Details:

• Safety eyes: Placed between R9 and R10 of the head, with 6 stitches of separation.
• Nose: Embroidered with Mexican Pink thread one row below eyes.
• Eyes: Detail added with white thread to mark the conjunctiva and long eyelashes.
• Ears: Sewn to the top of the head at row 3 from the magic ring, positioned parallel to the eyes.
• Flowers: Three sewn to the top of the head (one white, two yellow) and one yellow flower sewn to the chest.
• Wings: Sewn to the back of the body.
• Tail: Sewn to the back bottom of the body with the capullo tip attached.`;

const GATIRENA_PATTERN = `Gatirena Amigurumi (3mm hook, 8-9mm kawaii safety eyes, ~13-14 cm finished size):

Head (Aqua Yarn):

• R1: MR, ch 6, return working sc along chain: 4 sc, 3 sc in last st, 3 sc on other side, 2 sc in first st (12)
• R2: Inc, 3 sc, 3 inc, 3 sc, 2 inc (18)
• R3: (2 sc, inc) x 6 (24)
• R4: (3 sc, inc) x 6 (30)
• R5: (4 sc, inc) x 6 (36)
• R6-R11: 36 sc (36)
• R12: (4 sc, dec) x 6 (30)
• R13: (3 sc, dec) x 6 (24)
• R14: (2 sc, dec) x 6 (18)
• Fasten off, leaving a long tail for sewing.

Tail/Fins (Purple Yarn):

• R1: MR, 4 sc (4)
• R2: (1 sc, inc) x 2 (6)
• R3: (1 sc, inc) x 3 (9)
• R4: (2 sc, inc) x 3 (12)
• R5: (2 sc, dec) x 3 (9)
• R6: (1 sc, dec) x 3 (6)
• Make two of these fins, then join them with 6 sc from each (12 total).
• R8: 12 sc (12)
• R9: (2 sc, 2 inc), 5 sc, 2 dec (12)
• R10: 1 sc, 2 inc, 2 sc, 3 dec, 1 sc (12)
• R11: (1 sc, inc) x 6 (18)
• R12: (1 sc, inc, 1 sc, inc, 1 sc, inc), 5 sc, 3 dec (18)
• R13-R19: 24 sc (increase adjustments used to achieve 24 sts).
• R20: Front/Back panels: Work corset top section (middle high stitches: half double, 3 double, half double) then switch to Aqua yarn for body.
• R21-R26: Continue with body shaping back to 18 sc.

Assembly & Details:

• Eyes: Place between R8 and R9 of the head, with 6 stitches of separation.
• Face: Embroider nose with 'Rosa Niña' (baby pink) yarn in a heart shape.
• Hair/Copete: Ch 7, return with sc, create three rows, then edge with shells (half double, 3 doubles, half double in one stitch).
• Assembly: Sew the head to the body. Attach fins at the base. Sew the hair/copete piece and add the fuchsia star accessory to the head.`;

const STORAGE_KEY = 'crochet3d_studio_v2';
const LEGACY_STORAGE_KEY = 'crochet3d_pattern_tabs_v1';

const DEFAULT_FOLDERS = [
  { id: 'gabbys-dollhouse', name: "Gabby's Dollhouse" }
];

const BUILTIN_TABS = [
  { id: 'pastelillo', name: 'Pastelillo', folderId: 'gabbys-dollhouse', patternText: PASTELILLO_PATTERN },
  { id: 'dj-music', name: 'DJ Music', folderId: 'gabbys-dollhouse', patternText: DJ_MUSIC_PATTERN },
  { id: 'adagatina', name: 'Adagatina', folderId: 'gabbys-dollhouse', patternText: ADAGATINA_PATTERN },
  { id: 'gatirena', name: 'Gatirena', folderId: 'gabbys-dollhouse', patternText: GATIRENA_PATTERN }
];

const PLAY_SPEEDS = [
  { id: 'slow', label: 'Slow', ms: 1500, title: 'Slow auto-build (1.5s / round)' },
  { id: 'med', label: 'Med', ms: 600, title: 'Medium auto-build (0.6s / round)' },
  { id: 'fast', label: 'Fast', ms: 190, title: 'Fast auto-build (0.19s / round)' }
];

// Application State
const state = {
  folders: [],
  activeFolderId: 'gabbys-dollhouse',
  tabs: [],
  activeTabId: 'gatirena',
  closedBuiltinIds: [],
  patternText: GATIRENA_PATTERN,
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
  showSprinkles: false,
  visibleParts: {},
  colorOverrides: {},
  highlightPartId: null,
  highlightRoundNum: null,
  stepMode: false,
  playSpeedIdx: 0,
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
  foldersBar: document.getElementById('foldersBar'),
  folderCreator: document.getElementById('folderCreator'),
  newFolderInput: document.getElementById('newFolderInput'),
  cancelFolderBtn: document.getElementById('cancelFolderBtn'),
  patternFolderSelect: document.getElementById('patternFolderSelect'),
  patternTabsBar: document.getElementById('patternTabsBar'),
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
  scrubberColorDot: document.getElementById('scrubberColorDot'),
  scrubberPartBadge: document.getElementById('scrubberPartBadge'),
  scrubberLabel: document.getElementById('scrubberLabel'),
  scrubberStatusPill: document.getElementById('scrubberStatusPill'),
  scrubberCounter: document.getElementById('scrubberCounter'),
  stepStartBtn: document.getElementById('stepStartBtn'),
  stepPrevBtn: document.getElementById('stepPrevBtn'),
  stepNextBtn: document.getElementById('stepNextBtn'),
  stepFullBtn: document.getElementById('stepFullBtn'),
  playAnimBtn: document.getElementById('playAnimBtn'),
  speedBtn: document.getElementById('speedBtn'),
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
controls.maxDistance = 460;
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
        instanceId: inst.instanceId,
        partId: inst.part.id,
        partName: inst.displayName || inst.part.name,
        roundNum: ring.roundNum,
        notation: ring.round.notation,
        count: ring.round.count,
        colorHex: ring.round.color.hex,
        colorName: ring.round.color.name,
        status: ring.round.status,
        validationMsg: ring.round.validationMsg
      });
    }
  }
  state.roundTimeline = list;
  state.totalTimelineRounds = Math.max(1, list.length);
}

function getActiveStepInfo() {
  if (!state.stepMode || state.roundTimeline.length === 0) return null;
  const idx = Math.max(0, Math.min(state.maxGlobalRound, state.roundTimeline.length) - 1);
  return state.roundTimeline[idx] || null;
}

function syncActiveRoundRow(scrollIntoView = false) {
  const activeInfo = getActiveStepInfo();
  let activeEl = null;
  dom.roundsBreakdown.querySelectorAll('.round-row').forEach((row) => {
    const isMatch = Boolean(
      activeInfo &&
      row.dataset.partId === activeInfo.partId &&
      Number(row.dataset.roundNum) === activeInfo.roundNum
    );
    row.classList.toggle('active', isMatch);
    if (isMatch) activeEl = row;
  });

  if (scrollIntoView && activeEl && document.activeElement !== dom.patternEditor) {
    const patternPanel = document.getElementById('tab-pattern');
    if (patternPanel && patternPanel.classList.contains('active')) {
      activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
}

function syncScrubberUI(scrollRow = false) {
  const hasRounds = state.roundTimeline.length > 0;
  const maxR = state.totalTimelineRounds;
  dom.roundScrubber.max = String(maxR);
  const clamped = hasRounds ? Math.max(1, Math.min(state.maxGlobalRound, maxR)) : 1;
  dom.roundScrubber.value = String(clamped);
  dom.roundScrubber.disabled = !hasRounds;

  const speed = PLAY_SPEEDS[state.playSpeedIdx] || PLAY_SPEEDS[0];
  dom.speedBtn.textContent = speed.label;
  dom.speedBtn.title = speed.title;

  if (!hasRounds) {
    dom.scrubberColorDot.classList.add('hidden');
    dom.scrubberPartBadge.classList.add('hidden');
    dom.scrubberStatusPill.classList.add('hidden');
    dom.scrubberLabel.textContent = 'No rounds yet';
    dom.scrubberCounter.textContent = '0 / 0';
    dom.stepStartBtn.disabled = true;
    dom.stepPrevBtn.disabled = true;
    dom.stepNextBtn.disabled = true;
    dom.stepNextBtn.textContent = 'Next ›';
    dom.stepNextBtn.className = 'step-btn primary';
    dom.stepFullBtn.disabled = true;
    dom.playAnimBtn.disabled = true;
    syncActiveRoundRow(false);
    return;
  }

  dom.stepStartBtn.disabled = false;
  dom.stepFullBtn.disabled = false;
  dom.playAnimBtn.disabled = false;

  if (!state.stepMode && clamped >= maxR) {
    dom.scrubberColorDot.classList.add('hidden');
    dom.scrubberPartBadge.classList.add('hidden');
    dom.scrubberStatusPill.classList.add('hidden');
    dom.scrubberLabel.textContent = 'Complete Model';
    dom.scrubberLabel.title = 'Complete Model';
    dom.scrubberCounter.textContent = `${maxR} / ${maxR} rounds`;
    dom.stepPrevBtn.disabled = maxR <= 1;
    dom.stepNextBtn.disabled = false;
    dom.stepNextBtn.textContent = 'Start R1 ›';
    dom.stepNextBtn.className = 'step-btn primary';
    dom.stepNextBtn.title = 'Start slow step-by-step build from Round 1 (→)';
    dom.stepFullBtn.classList.add('active-pill');
  } else {
    const info = state.roundTimeline[Math.max(0, clamped - 1)];
    const activeHex = info ? (state.colorOverrides[info.partId] || info.colorHex) : '#f4ead8';

    dom.scrubberColorDot.classList.remove('hidden');
    dom.scrubberColorDot.style.background = activeHex;
    dom.scrubberColorDot.title = info ? info.colorName : '';

    dom.scrubberPartBadge.classList.remove('hidden');
    dom.scrubberPartBadge.textContent = info ? `${info.partName} · R${info.roundNum}` : `R${clamped}`;

    dom.scrubberLabel.textContent = info ? info.notation : `Round ${clamped}`;
    dom.scrubberLabel.title = info ? `${info.partName} R${info.roundNum}: ${info.notation}` : '';

    if (info && (info.status === 'error' || info.status === 'warn')) {
      dom.scrubberStatusPill.className = `step-status-badge ${info.status}`;
      dom.scrubberStatusPill.textContent = info.status === 'error' ? 'Check count' : 'Note';
      dom.scrubberStatusPill.title = info.validationMsg || '';
    } else {
      dom.scrubberStatusPill.className = 'step-status-badge hidden';
      dom.scrubberStatusPill.textContent = '';
      dom.scrubberStatusPill.title = '';
    }

    dom.scrubberCounter.textContent = `${clamped}/${maxR} · ${info ? info.count : 0} sts`;
    dom.stepPrevBtn.disabled = clamped <= 1;
    dom.stepFullBtn.classList.remove('active-pill');

    if (clamped >= maxR) {
      dom.stepNextBtn.disabled = false;
      dom.stepNextBtn.textContent = 'Finish ✓';
      dom.stepNextBtn.className = 'step-btn finish';
      dom.stepNextBtn.title = 'Finish step-by-step and view complete plush (→)';
    } else {
      dom.stepNextBtn.disabled = false;
      dom.stepNextBtn.textContent = 'Next ›';
      dom.stepNextBtn.className = 'step-btn primary';
      dom.stepNextBtn.title = 'Add next round (→)';
    }
  }

  syncActiveRoundRow(scrollRow);
}

function rebuild3DModel() {
  if (!state.assembled) return;
  disposeObjectGroup(modelGroup);

  const activeStep = getActiveStepInfo();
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
      activeStepInstanceId: activeStep ? activeStep.instanceId : null,
      activeStepRoundNum: activeStep ? activeStep.roundNum : null,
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
  if (parsed.parts.length === 0) {
    dom.roundsBreakdown.innerHTML = '<div class="empty-state-card">Paste or write a crochet pattern above to inspect rounds and build your 3D amigurumi.</div>';
    return;
  }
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
      row.dataset.partId = part.id;
      row.dataset.roundNum = String(r.roundNum);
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
        // Jump step-by-step builder right to this round!
        const idx = state.roundTimeline.findIndex(
          (item) => item.partId === part.id && item.roundNum === r.roundNum
        );
        if (idx >= 0) {
          stopAnimation();
          state.stepMode = true;
          state.maxGlobalRound = idx + 1;
          syncScrubberUI(false);
          rebuild3DModel();
        }
      });
      rowsWrap.appendChild(row);
    }
    block.appendChild(rowsWrap);
    dom.roundsBreakdown.appendChild(block);
  }
  syncActiveRoundRow(false);
}

function renderPartsList() {
  const parsed = state.parsed;
  if (!parsed) return;

  dom.partsList.innerHTML = '';
  if (parsed.parts.length === 0) {
    dom.partsList.innerHTML = '<div class="empty-state-card">No parts yet. Switch to the <strong>Pattern</strong> tab and paste your crochet instructions.</div>';
    return;
  }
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
      syncActiveTabState();
      renderPartsList();
      rebuild3DModel();
    });
    card.appendChild(top);

    const colorsRow = document.createElement('div');
    colorsRow.className = 'part-card-colors';
    for (const sw of SWATCH_SUGGESTIONS.slice(0, 9)) {
      const btn = document.createElement('button');
      btn.className = 'swatch-mini' + (activeHex.toLowerCase() === sw.hex.toLowerCase() && state.colorOverrides[part.id] ? ' selected' : '');
      btn.style.background = sw.hex;
      btn.title = sw.name;
      btn.addEventListener('click', () => {
        state.colorOverrides[part.id] = sw.hex;
        syncActiveTabState();
        renderPartsList();
        renderRoundsBreakdown();
        syncScrubberUI(false);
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
      syncActiveTabState();
      renderPartsList();
      renderRoundsBreakdown();
      syncScrubberUI(false);
      rebuild3DModel();
    });
    colorsRow.appendChild(customPicker);

    if (state.colorOverrides[part.id]) {
      const clr = document.createElement('button');
      clr.className = 'text-btn';
      clr.textContent = 'Default';
      clr.addEventListener('click', () => {
        delete state.colorOverrides[part.id];
        syncActiveTabState();
        renderPartsList();
        renderRoundsBreakdown();
        syncScrubberUI(false);
        rebuild3DModel();
      });
      colorsRow.appendChild(clr);
    }

    card.appendChild(colorsRow);
    dom.partsList.appendChild(card);
  }
}

function createTabRecord({ id, name, folderId = 'gabbys-dollhouse', patternText = '', autoNamed = false }) {
  return {
    id,
    name,
    folderId,
    autoNamed,
    patternText,
    hookMmOverride: null,
    eyeMmOverride: null,
    stuffing: 0.85,
    visibleParts: {},
    colorOverrides: {},
    showEyes: null,
    showCatFace: null,
    showSprinkles: null
  };
}

function ensureFolderExists(folderId, fallbackName = 'General') {
  if (!folderId || folderId === 'all') return;
  if (!state.folders.some((f) => f.id === folderId)) {
    state.folders.push({ id: folderId, name: fallbackName });
  }
}

function deriveShortTabName(parsed, fallbackName) {
  if (!parsed || parsed.parts.length === 0) return fallbackName;
  let candidate = parsed.title && parsed.title !== 'Custom Crochet Pattern'
    ? parsed.title
    : parsed.parts[0].name;
  candidate = candidate
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\b(?:amigurumi|crochet|pattern)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!candidate) return fallbackName;
  return candidate.length > 20 ? `${candidate.slice(0, 19).trim()}…` : candidate;
}

function getActiveTab() {
  return state.tabs.find((t) => t.id === state.activeTabId) || state.tabs[0] || null;
}

function saveTabsToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      folders: state.folders,
      activeFolderId: state.activeFolderId,
      activeTabId: state.activeTabId,
      closedBuiltinIds: state.closedBuiltinIds,
      tabs: state.tabs
    }));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function syncActiveTabState() {
  const tab = getActiveTab();
  if (!tab) return;
  tab.patternText = state.patternText;
  tab.hookMmOverride = state.hookMmOverride;
  tab.eyeMmOverride = state.eyeMmOverride;
  tab.stuffing = state.stuffing;
  tab.visibleParts = { ...state.visibleParts };
  tab.colorOverrides = { ...state.colorOverrides };
  saveTabsToStorage();
}

function switchSidebarTab(tabKey) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    const active = b.dataset.tab === tabKey;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tabKey}`);
  });
}

function renderFolderSelect() {
  if (!dom.patternFolderSelect) return;
  const activeTab = getActiveTab();
  const folderOptions = [...state.folders];
  if (!folderOptions.some((f) => f.id === 'general')) {
    folderOptions.push({ id: 'general', name: 'General' });
  }
  dom.patternFolderSelect.innerHTML = '';
  for (const folder of folderOptions) {
    const opt = document.createElement('option');
    opt.value = folder.id;
    opt.textContent = folder.name;
    dom.patternFolderSelect.appendChild(opt);
  }
  if (activeTab) {
    dom.patternFolderSelect.value = activeTab.folderId || 'general';
  }
}

function renderFoldersBar() {
  if (!dom.foldersBar) return;
  dom.foldersBar.innerHTML = '';

  const buildFolderPill = (id, labelText, count, removable = false) => {
    const isActive = state.activeFolderId === id;
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'folder-pill' + (isActive ? ' active' : '');
    pill.setAttribute('role', 'tab');
    pill.setAttribute('aria-selected', isActive ? 'true' : 'false');
    pill.title = labelText;

    const text = document.createElement('span');
    text.className = 'pattern-tab-label';
    text.textContent = id === 'all' ? labelText : `📁 ${labelText}`;
    pill.appendChild(text);

    const badge = document.createElement('span');
    badge.className = 'folder-pill-count';
    badge.textContent = String(count);
    pill.appendChild(badge);

    if (removable) {
      const del = document.createElement('span');
      del.className = 'pattern-tab-close';
      del.textContent = '×';
      del.title = `Delete folder ${labelText}`;
      del.setAttribute('role', 'button');
      del.setAttribute('aria-label', `Delete folder ${labelText}`);
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteFolder(id);
      });
      pill.appendChild(del);
    }

    pill.addEventListener('click', () => selectFolder(id));
    return pill;
  };

  dom.foldersBar.appendChild(buildFolderPill('all', 'All', state.tabs.length, false));
  for (const folder of state.folders) {
    const count = state.tabs.filter((t) => t.folderId === folder.id).length;
    dom.foldersBar.appendChild(buildFolderPill(folder.id, folder.name, count, state.folders.length > 1));
  }

  const addFolderBtn = document.createElement('button');
  addFolderBtn.type = 'button';
  addFolderBtn.className = 'folder-add-btn';
  addFolderBtn.textContent = '+ Folder';
  addFolderBtn.title = 'Create a new pattern folder';
  addFolderBtn.addEventListener('click', () => {
    dom.folderCreator.classList.remove('hidden');
    dom.newFolderInput.value = '';
    dom.newFolderInput.focus();
  });
  dom.foldersBar.appendChild(addFolderBtn);

  renderFolderSelect();
}

function renderPatternTabs() {
  if (!dom.patternTabsBar) return;
  dom.patternTabsBar.innerHTML = '';

  const visibleTabs = state.activeFolderId === 'all'
    ? state.tabs
    : state.tabs.filter((t) => t.folderId === state.activeFolderId);

  for (const tab of visibleTabs) {
    const isActive = tab.id === state.activeTabId;
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'pattern-tab-pill' + (isActive ? ' active' : '');
    pill.setAttribute('role', 'tab');
    pill.setAttribute('aria-selected', isActive ? 'true' : 'false');
    pill.title = tab.name;

    const label = document.createElement('span');
    label.className = 'pattern-tab-label';
    label.textContent = tab.name;
    pill.appendChild(label);

    if (state.tabs.length > 1) {
      const closeBtn = document.createElement('span');
      closeBtn.className = 'pattern-tab-close';
      closeBtn.textContent = '×';
      closeBtn.title = `Close ${tab.name}`;
      closeBtn.setAttribute('role', 'button');
      closeBtn.setAttribute('aria-label', `Close ${tab.name}`);
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closePatternTab(tab.id);
      });
      pill.appendChild(closeBtn);
    }

    pill.addEventListener('click', () => {
      if (tab.id !== state.activeTabId) {
        selectPatternTab(tab.id);
      }
    });
    dom.patternTabsBar.appendChild(pill);
  }

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'pattern-tab-add';
  addBtn.textContent = '+ New';
  addBtn.title = 'Add a new pattern tab in this folder';
  addBtn.addEventListener('click', addNewPatternTab);
  dom.patternTabsBar.appendChild(addBtn);
}

function selectFolder(folderId) {
  syncActiveTabState();
  state.activeFolderId = folderId;
  if (folderId !== 'all') {
    const current = getActiveTab();
    if (!current || current.folderId !== folderId) {
      const firstInFolder = state.tabs.find((t) => t.folderId === folderId);
      if (firstInFolder) {
        applyTabToState(firstInFolder, true);
        return;
      }
    }
  }
  renderFoldersBar();
  renderPatternTabs();
  saveTabsToStorage();
}

function createFolder(rawName) {
  const name = rawName.trim();
  if (!name) return;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'folder';
  let id = slug;
  let n = 2;
  while (id === 'all' || state.folders.some((f) => f.id === id)) {
    id = `${slug}_${n++}`;
  }
  state.folders.push({ id, name });
  state.activeFolderId = id;
  dom.folderCreator.classList.add('hidden');
  renderFoldersBar();
  renderPatternTabs();
  saveTabsToStorage();
  showToast(`Created folder "${name}"`);
}

function deleteFolder(folderId) {
  if (state.folders.length <= 1) return;
  const idx = state.folders.findIndex((f) => f.id === folderId);
  if (idx < 0) return;
  const fallbackFolder = state.folders.find((f) => f.id !== folderId);
  for (const tab of state.tabs) {
    if (tab.folderId === folderId) {
      tab.folderId = fallbackFolder.id;
    }
  }
  state.folders.splice(idx, 1);
  if (state.activeFolderId === folderId) {
    state.activeFolderId = 'all';
  }
  renderFoldersBar();
  renderPatternTabs();
  saveTabsToStorage();
}

function applyTabToState(tab, reframeCamera = true) {
  stopAnimation();
  state.activeTabId = tab.id;
  if (state.activeFolderId !== 'all' && tab.folderId) {
    state.activeFolderId = tab.folderId;
  }
  state.patternText = tab.patternText || '';
  state.hookMmOverride = tab.hookMmOverride ?? null;
  state.eyeMmOverride = tab.eyeMmOverride ?? null;
  state.stuffing = typeof tab.stuffing === 'number' ? tab.stuffing : 0.85;
  state.visibleParts = { ...(tab.visibleParts || {}) };
  state.colorOverrides = { ...(tab.colorOverrides || {}) };
  dom.patternEditor.value = state.patternText;

  const pct = Math.round(state.stuffing * 100);
  dom.stuffingSlider.value = String(pct);
  dom.stuffingReadout.textContent = `${pct}%`;

  const tempParsed = parseCrochetPattern(state.patternText);
  state.showSprinkles = typeof tab.showSprinkles === 'boolean' ? tab.showSprinkles : tempParsed.enableSprinkles;
  state.showCatFace = typeof tab.showCatFace === 'boolean' ? tab.showCatFace : tempParsed.enableCatFace;
  state.showEyes = typeof tab.showEyes === 'boolean' ? tab.showEyes : tempParsed.parts.some((p) => p.role === 'head');
  dom.toggleSprinkles.checked = state.showSprinkles;
  dom.toggleCatFace.checked = state.showCatFace;
  dom.toggleEyes.checked = state.showEyes;

  updatePatternPipeline(true);
  renderFoldersBar();
  renderPatternTabs();
  saveTabsToStorage();
  if (reframeCamera) setCameraView('threeQuarter');
}

function selectPatternTab(tabId) {
  syncActiveTabState();
  const next = state.tabs.find((t) => t.id === tabId);
  if (next) applyTabToState(next, true);
}

function addNewPatternTab() {
  syncActiveTabState();
  let nextNum = state.tabs.length + 1;
  while (state.tabs.some((t) => t.name === `Pattern ${nextNum}`)) {
    nextNum++;
  }
  const targetFolderId = state.activeFolderId === 'all'
    ? (state.folders[0]?.id || 'general')
    : state.activeFolderId;
  ensureFolderExists(targetFolderId, 'General');

  const newTab = createTabRecord({
    id: `pattern_${Date.now()}`,
    name: `Pattern ${nextNum}`,
    folderId: targetFolderId,
    patternText: '',
    autoNamed: true
  });
  state.tabs.push(newTab);
  applyTabToState(newTab, true);
  switchSidebarTab('pattern');
  dom.patternEditor.focus();
}

function closePatternTab(tabId) {
  if (state.tabs.length <= 1) return;
  const idx = state.tabs.findIndex((t) => t.id === tabId);
  if (idx < 0) return;

  if (BUILTIN_TABS.some((b) => b.id === tabId) && !state.closedBuiltinIds.includes(tabId)) {
    state.closedBuiltinIds.push(tabId);
  }
  state.tabs.splice(idx, 1);

  if (state.activeTabId === tabId) {
    const sameFolderTab = state.activeFolderId === 'all'
      ? null
      : state.tabs.find((t) => t.folderId === state.activeFolderId);
    const nextTab = sameFolderTab || state.tabs[Math.min(idx, state.tabs.length - 1)];
    if (!sameFolderTab && state.activeFolderId !== 'all') {
      state.activeFolderId = nextTab.folderId || 'all';
    }
    applyTabToState(nextTab, true);
  } else {
    renderFoldersBar();
    renderPatternTabs();
    saveTabsToStorage();
  }
}

function updatePatternPipeline(resetTimeline = true) {
  const prevStepInfo = getActiveStepInfo();
  const prevGlobalRound = state.maxGlobalRound;
  const parsed = parseCrochetPattern(state.patternText);

  if (state.hookMmOverride !== null) parsed.hookMm = state.hookMmOverride;
  else dom.hookMmInput.value = parsed.hookMm.toFixed(1);

  if (state.eyeMmOverride !== null) parsed.eyeMm = state.eyeMmOverride;
  else dom.eyeMmInput.value = parsed.eyeMm.toFixed(1);

  dom.eyeLabelMm.textContent = parsed.eyeMm;

  const assembled = assemblePattern(parsed, state.stuffing);
  state.parsed = parsed;
  state.assembled = assembled;

  const activeTab = getActiveTab();
  if (activeTab) {
    if (activeTab.autoNamed && parsed.parts.length > 0) {
      const derived = deriveShortTabName(parsed, activeTab.name);
      if (derived !== activeTab.name) {
        activeTab.name = derived;
        renderPatternTabs();
      }
    }
    if (activeTab.showSprinkles === null) {
      state.showSprinkles = parsed.enableSprinkles;
      dom.toggleSprinkles.checked = state.showSprinkles;
    }
    if (activeTab.showCatFace === null) {
      state.showCatFace = parsed.enableCatFace;
      dom.toggleCatFace.checked = state.showCatFace;
    }
    if (activeTab.showEyes === null) {
      state.showEyes = parsed.parts.some((p) => p.role === 'head');
      dom.toggleEyes.checked = state.showEyes;
    }
  }

  rebuildTimeline(assembled);
  if (resetTimeline === true) {
    state.stepMode = false;
    state.maxGlobalRound = state.totalTimelineRounds;
  } else if (state.stepMode && state.roundTimeline.length > 0) {
    // Stay right on the round the user is currently inspecting/fixing!
    let matchedIdx = -1;
    if (prevStepInfo) {
      matchedIdx = state.roundTimeline.findIndex(
        (item) => item.instanceId === prevStepInfo.instanceId && item.roundNum === prevStepInfo.roundNum
      );
      if (matchedIdx < 0) {
        matchedIdx = state.roundTimeline.findIndex(
          (item) => item.partName === prevStepInfo.partName && item.roundNum === prevStepInfo.roundNum
        );
      }
    }
    state.maxGlobalRound = matchedIdx >= 0
      ? matchedIdx + 1
      : Math.max(1, Math.min(prevGlobalRound, state.totalTimelineRounds));
  } else {
    state.stepMode = false;
    state.maxGlobalRound = state.totalTimelineRounds;
  }

  // Update specs bar
  if (parsed.parts.length === 0) {
    dom.sizeReadout.textContent = '—';
    dom.stitchReadout.textContent = '0';
    dom.validationBadge.className = 'status-pill ok';
    dom.validationBadge.textContent = 'Ready · paste a pattern';
  } else {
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
  }

  renderRoundsBreakdown();
  syncScrubberUI(false);
  renderPartsList();
  rebuild3DModel();
}

function initPatternTabs() {
  let loaded = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) loaded = JSON.parse(raw);
  } catch {
    loaded = null;
  }

  if (loaded && Array.isArray(loaded.tabs) && loaded.tabs.length > 0) {
    state.folders = Array.isArray(loaded.folders) && loaded.folders.length > 0
      ? loaded.folders.map((f) => ({ ...f }))
      : DEFAULT_FOLDERS.map((f) => ({ ...f }));
    state.tabs = loaded.tabs.map((t) => {
      const rec = createTabRecord(t);
      Object.assign(rec, t);
      if (!rec.folderId) {
        rec.folderId = BUILTIN_TABS.some((b) => b.id === rec.id) ? 'gabbys-dollhouse' : 'general';
      }
      ensureFolderExists(rec.folderId, rec.folderId === 'gabbys-dollhouse' ? "Gabby's Dollhouse" : 'General');
      return rec;
    });
    state.closedBuiltinIds = Array.isArray(loaded.closedBuiltinIds) ? loaded.closedBuiltinIds : [];
    state.activeTabId = loaded.activeTabId || state.tabs[0].id;
    state.activeFolderId = loaded.activeFolderId || 'gabbys-dollhouse';
    if (state.activeFolderId !== 'all' && !state.folders.some((f) => f.id === state.activeFolderId)) {
      state.activeFolderId = 'all';
    }

    for (const builtin of BUILTIN_TABS) {
      if (!state.tabs.some((t) => t.id === builtin.id) && !state.closedBuiltinIds.includes(builtin.id)) {
        ensureFolderExists(builtin.folderId, "Gabby's Dollhouse");
        state.tabs.push(createTabRecord(builtin));
        state.activeTabId = builtin.id;
        state.activeFolderId = builtin.folderId;
      }
    }
  } else {
    state.folders = DEFAULT_FOLDERS.map((f) => ({ ...f }));
    state.tabs = BUILTIN_TABS.map((b) => createTabRecord(b));
    state.closedBuiltinIds = [];
    state.activeFolderId = 'gabbys-dollhouse';
    state.activeTabId = 'gatirena';
  }

  const startTab = getActiveTab();
  applyTabToState(startTab, true);
}

function setCameraView(mode) {
  const rawH = state.assembled ? state.assembled.dimensionsMm.height : 0;
  const h = rawH > 0 ? rawH : 72;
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
  state.animTimer = null;
  dom.playAnimBtn.textContent = '▶';
  dom.playAnimBtn.classList.remove('playing');
}

function startAnimInterval() {
  clearInterval(state.animTimer);
  const speed = PLAY_SPEEDS[state.playSpeedIdx] || PLAY_SPEEDS[0];
  state.animTimer = setInterval(() => {
    if (state.maxGlobalRound >= state.totalTimelineRounds) {
      stopAnimation();
      return;
    }
    state.maxGlobalRound++;
    state.stepMode = true;
    syncScrubberUI(true);
    rebuild3DModel();
  }, speed.ms);
}

function toggleAnimation() {
  if (state.roundTimeline.length === 0) return;
  if (state.animating) {
    stopAnimation();
    return;
  }
  if (!state.stepMode || state.maxGlobalRound >= state.totalTimelineRounds) {
    state.maxGlobalRound = 1;
  }
  state.stepMode = true;
  state.animating = true;
  dom.playAnimBtn.textContent = '❚❚';
  dom.playAnimBtn.classList.add('playing');
  syncScrubberUI(true);
  rebuild3DModel();
  startAnimInterval();
}

function startStepBuild() {
  if (state.roundTimeline.length === 0) return;
  stopAnimation();
  state.stepMode = true;
  state.maxGlobalRound = 1;
  syncScrubberUI(true);
  rebuild3DModel();
}

function stepPrevRound() {
  if (state.roundTimeline.length === 0) return;
  stopAnimation();
  if (!state.stepMode && state.maxGlobalRound >= state.totalTimelineRounds) {
    state.stepMode = true;
    state.maxGlobalRound = Math.max(1, state.totalTimelineRounds - 1);
  } else {
    state.stepMode = true;
    state.maxGlobalRound = Math.max(1, state.maxGlobalRound - 1);
  }
  syncScrubberUI(true);
  rebuild3DModel();
}

function stepNextRound() {
  if (state.roundTimeline.length === 0) return;
  stopAnimation();
  const maxR = state.totalTimelineRounds;
  if (!state.stepMode && state.maxGlobalRound >= maxR) {
    startStepBuild();
    return;
  }
  if (state.maxGlobalRound < maxR) {
    state.stepMode = true;
    state.maxGlobalRound++;
    syncScrubberUI(true);
    rebuild3DModel();
  } else {
    showFullModel();
  }
}

function showFullModel() {
  if (state.roundTimeline.length === 0) return;
  stopAnimation();
  state.stepMode = false;
  state.maxGlobalRound = state.totalTimelineRounds;
  syncScrubberUI(false);
  rebuild3DModel();
}

function cyclePlaySpeed() {
  state.playSpeedIdx = (state.playSpeedIdx + 1) % PLAY_SPEEDS.length;
  const speed = PLAY_SPEEDS[state.playSpeedIdx];
  syncScrubberUI(false);
  if (state.animating) {
    startAnimInterval();
  }
  showToast(`Build speed: ${speed.label} (${(speed.ms / 1000).toFixed(speed.ms < 500 ? 2 : 1)}s/round)`);
}

// Wire Events
dom.folderCreator.addEventListener('submit', (e) => {
  e.preventDefault();
  createFolder(dom.newFolderInput.value);
});
dom.cancelFolderBtn.addEventListener('click', () => {
  dom.folderCreator.classList.add('hidden');
});
dom.patternFolderSelect.addEventListener('change', (e) => {
  const tab = getActiveTab();
  if (!tab) return;
  const targetId = e.target.value;
  ensureFolderExists(targetId, targetId === 'general' ? 'General' : targetId);
  tab.folderId = targetId;
  if (state.activeFolderId !== 'all') {
    state.activeFolderId = targetId;
  }
  renderFoldersBar();
  renderPatternTabs();
  saveTabsToStorage();
  const folderName = state.folders.find((f) => f.id === targetId)?.name || targetId;
  showToast(`Moved "${tab.name}" to ${folderName}`);
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchSidebarTab(btn.dataset.tab));
});

let editDebounce = null;
dom.patternEditor.addEventListener('input', () => {
  state.patternText = dom.patternEditor.value;
  clearTimeout(editDebounce);
  editDebounce = setTimeout(() => {
    updatePatternPipeline(false);
    syncActiveTabState();
  }, 220);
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
    updatePatternPipeline(false);
    syncActiveTabState();
  });
});

dom.hookMmInput.addEventListener('input', () => {
  const v = parseFloat(dom.hookMmInput.value);
  if (v >= 1 && v <= 15) {
    state.hookMmOverride = v;
    updatePatternPipeline(false);
    syncActiveTabState();
  }
});

dom.eyeMmInput.addEventListener('input', () => {
  const v = parseFloat(dom.eyeMmInput.value);
  if (v >= 2 && v <= 30) {
    state.eyeMmOverride = v;
    updatePatternPipeline(false);
    syncActiveTabState();
  }
});

dom.toggleEyes.addEventListener('change', (e) => {
  state.showEyes = e.target.checked;
  const tab = getActiveTab();
  if (tab) tab.showEyes = state.showEyes;
  saveTabsToStorage();
  rebuild3DModel();
});
dom.toggleCatFace.addEventListener('change', (e) => {
  state.showCatFace = e.target.checked;
  const tab = getActiveTab();
  if (tab) tab.showCatFace = state.showCatFace;
  saveTabsToStorage();
  rebuild3DModel();
});
dom.toggleSprinkles.addEventListener('change', (e) => {
  state.showSprinkles = e.target.checked;
  const tab = getActiveTab();
  if (tab) tab.showSprinkles = state.showSprinkles;
  saveTabsToStorage();
  rebuild3DModel();
});
dom.stuffingSlider.addEventListener('input', (e) => {
  const val = parseInt(e.target.value, 10);
  state.stuffing = val / 100;
  dom.stuffingReadout.textContent = `${val}%`;
  updatePatternPipeline(false);
  syncActiveTabState();
});

dom.resetColorsBtn.addEventListener('click', () => {
  state.colorOverrides = {};
  state.visibleParts = {};
  syncActiveTabState();
  renderPartsList();
  renderRoundsBreakdown();
  syncScrubberUI(false);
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
  state.stepMode = true;
  state.maxGlobalRound = parseInt(e.target.value, 10);
  syncScrubberUI(true);
  rebuild3DModel();
});

dom.stepStartBtn.addEventListener('click', startStepBuild);
dom.stepPrevBtn.addEventListener('click', stepPrevRound);
dom.stepNextBtn.addEventListener('click', stepNextRound);
dom.stepFullBtn.addEventListener('click', showFullModel);
dom.playAnimBtn.addEventListener('click', toggleAnimation);
dom.speedBtn.addEventListener('click', cyclePlaySpeed);

window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT' || document.activeElement?.isContentEditable) {
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (e.key === 'ArrowRight') {
    e.preventDefault();
    stepNextRound();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    stepPrevRound();
  } else if (e.key === 'Home') {
    e.preventDefault();
    startStepBuild();
  } else if (e.key === 'End') {
    e.preventDefault();
    showFullModel();
  } else if (e.key === ' ') {
    e.preventDefault();
    toggleAnimation();
  }
});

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
initPatternTabs();
handleResize();
animate();
