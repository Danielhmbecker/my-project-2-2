import * as THREE from './lib/three/three.module.min.js';

/**
 * Create a curved yarn strand geometry along a 3D Catmull-Rom curve.
 */
function createStrandTube(points, radius = 0.16, tubularSegments = 10, radialSegments = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

/**
 * Merge an array of non-indexed or indexed BufferGeometries into one compact indexed/flat BufferGeometry.
 */
function mergeGeometriesSimple(geoms) {
  let totalVerts = 0;
  const nonIndexed = geoms.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g;
    totalVerts += ni.attributes.position.count;
    return ni;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of nonIndexed) {
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    const uv = g.attributes.uv ? g.attributes.uv.array : null;
    const count = g.attributes.position.count;

    positions.set(pos, offset * 3);
    normals.set(norm, offset * 3);
    if (uv) {
      uvs.set(uv, offset * 2);
    }
    offset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}

/**
 * Create unit-space 3D stitch geometries:
 * Local X in [-0.5, +0.5] (stitch width)
 * Local Y in [0, 1] (stitch base -> top)
 * Local Z outward normal (0 = surface core, +0.35 = outer relief)
 */
export function createStitchGeometries() {
  const rStrand = 0.155;

  // 1. Single Crochet (sc): classic V-post + plump top chain braid
  const scParts = [
    createStrandTube([[-0.12, 0.0, 0.06], [-0.26, 0.44, 0.25], [-0.20, 0.88, 0.16]], rStrand, 7, 6),
    createStrandTube([[0.12, 0.0, 0.06], [0.26, 0.44, 0.25], [0.20, 0.88, 0.16]], rStrand, 7, 6),
    createStrandTube([[-0.46, 0.84, 0.14], [-0.12, 0.96, 0.28], [0.46, 0.88, 0.14]], rStrand * 0.95, 7, 6)
  ];

  // 2. Half Double Crochet (hdc): taller ribbed post + signature diagonal 3rd-loop bar + top loop
  const hdcParts = [
    createStrandTube([[-0.13, 0.0, 0.05], [-0.25, 0.46, 0.24], [-0.19, 0.88, 0.15]], rStrand * 0.96, 8, 6),
    createStrandTube([[0.13, 0.0, 0.05], [0.25, 0.46, 0.24], [0.19, 0.88, 0.15]], rStrand * 0.96, 8, 6),
    createStrandTube([[-0.42, 0.42, 0.22], [0.0, 0.56, 0.34], [0.42, 0.66, 0.20]], rStrand * 0.92, 6, 6),
    createStrandTube([[-0.48, 0.86, 0.14], [0.0, 0.97, 0.27], [0.48, 0.88, 0.14]], rStrand * 0.95, 7, 6)
  ];

  // 3. Increase (inc): twin V-stitches fanning out from one root
  const incParts = [
    createStrandTube([[-0.06, 0.0, 0.06], [-0.36, 0.48, 0.25], [-0.32, 0.88, 0.16]], rStrand * 0.86, 7, 5),
    createStrandTube([[-0.02, 0.02, 0.08], [-0.08, 0.48, 0.26], [-0.08, 0.88, 0.16]], rStrand * 0.84, 7, 5),
    createStrandTube([[0.02, 0.02, 0.08], [0.08, 0.48, 0.26], [0.08, 0.88, 0.16]], rStrand * 0.84, 7, 5),
    createStrandTube([[0.06, 0.0, 0.06], [0.36, 0.48, 0.25], [0.32, 0.88, 0.16]], rStrand * 0.86, 7, 5),
    createStrandTube([[-0.48, 0.86, 0.14], [-0.22, 0.96, 0.27], [-0.02, 0.88, 0.18]], rStrand * 0.85, 5, 5),
    createStrandTube([[0.02, 0.88, 0.18], [0.22, 0.96, 0.27], [0.48, 0.86, 0.14]], rStrand * 0.85, 5, 5)
  ];

  // 4. Decrease (dec): wide converging legs pulling 2 stitches into 1 top loop
  const decParts = [
    createStrandTube([[-0.34, 0.0, 0.08], [-0.20, 0.48, 0.27], [-0.14, 0.88, 0.17]], rStrand * 0.96, 7, 5),
    createStrandTube([[0.34, 0.0, 0.08], [0.20, 0.48, 0.27], [0.14, 0.88, 0.17]], rStrand * 0.96, 7, 5),
    createStrandTube([[-0.44, 0.86, 0.15], [0.0, 0.96, 0.29], [0.44, 0.86, 0.15]], rStrand * 0.96, 6, 5)
  ];

  // 5. Exposed Front Loop ridge (for BLO rounds)
  const floLoop = mergeGeometriesSimple([
    createStrandTube([[-0.46, 0.0, 0.22], [0.0, 0.06, 0.42], [0.46, 0.0, 0.22]], rStrand * 0.88, 6, 5)
  ]);

  return {
    sc: mergeGeometriesSimple(scParts),
    hdc: mergeGeometriesSimple(hdcParts),
    inc: mergeGeometriesSimple(incParts),
    dec: mergeGeometriesSimple(decParts),
    flo: floLoop
  };
}

/**
 * Helper to map canonical profile ring (r, y) into local part coords respecting build direction.
 */
function getLocalRingRY(ring, profile, direction) {
  return {
    r: ring.r,
    y: direction === 'down' ? (profile.height - ring.y) : ring.y
  };
}

/**
 * Build smooth/inner-core revolution surface BufferGeometry up to `maxRoundCount` rounds.
 */
function buildPartSurfaceGeometry(profile, direction, maxRoundCount, radialOffset = 0, darkenFactor = 1.0, radialSegments = 42, overrideHex = null) {
  const rings = profile.rings;
  const visibleCount = Math.min(rings.length, maxRoundCount);
  if (visibleCount === 0) return null;

  // Build meridian samples: center cap at R1 magic ring + each visible round
  const meridian = [];
  const capY = direction === 'down' ? profile.height : 0;
  meridian.push({
    r: 0.01,
    y: capY,
    color: new THREE.Color(overrideHex || rings[0].round.color.hex).multiplyScalar(darkenFactor)
  });

  for (let i = 0; i < visibleCount; i++) {
    const p = getLocalRingRY(rings[i], profile, direction);
    meridian.push({
      r: Math.max(0.2, p.r + radialOffset),
      y: p.y,
      color: new THREE.Color(overrideHex || rings[i].round.color.hex).multiplyScalar(darkenFactor)
    });
  }

  // If closed end on final round, add slight closed cap if visibleCount === rings.length and final count <= 9
  if (visibleCount === rings.length && profile.isClosedEnd) {
    const last = meridian[meridian.length - 1];
    meridian.push({
      r: 0.01,
      y: last.y + (direction === 'down' ? -1.2 : 1.2),
      color: last.color.clone()
    });
  }

  const rowStride = radialSegments + 1;
  const vertCount = meridian.length * rowStride;
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  for (let m = 0; m < meridian.length; m++) {
    const pt = meridian[m];
    const vCoord = m / Math.max(1, meridian.length - 1);
    const roundRef = (m >= 1 && m - 1 < visibleCount) ? rings[m - 1].round : null;
    const stitchCols = (!overrideHex && roundRef?.stitchColors) ? roundRef.stitchColors : null;
    const baseAngle = (m - 1 >= 0 && roundRef) ? (-Math.PI / 2 + ((m - 1) % 2) * (Math.PI / Math.max(1, roundRef.stitches.length))) : -Math.PI / 2;

    for (let s = 0; s <= radialSegments; s++) {
      const theta = (s / radialSegments) * Math.PI * 2;
      const idx = m * rowStride + s;
      positions[idx * 3] = Math.cos(theta) * pt.r;
      positions[idx * 3 + 1] = pt.y;
      positions[idx * 3 + 2] = Math.sin(theta) * pt.r;

      let vCol = pt.color;
      if (stitchCols && stitchCols.length > 0) {
        const twoPi = Math.PI * 2;
        const rel = (((theta - baseAngle) % twoPi) + twoPi) % twoPi;
        const stIdx = Math.floor((rel / twoPi) * stitchCols.length) % stitchCols.length;
        vCol = new THREE.Color(stitchCols[stIdx].hex).multiplyScalar(darkenFactor);
      }

      colors[idx * 3] = vCol.r;
      colors[idx * 3 + 1] = vCol.g;
      colors[idx * 3 + 2] = vCol.b;

      uvs[idx * 2] = (s / radialSegments) * 6;
      uvs[idx * 2 + 1] = vCoord * 4;
    }
  }

  const indices = [];
  for (let m = 0; m < meridian.length - 1; m++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = m * rowStride + s;
      const b = a + 1;
      const c = (m + 1) * rowStride + s;
      const d = c + 1;

      if (direction === 'down') {
        indices.push(a, b, d, a, d, c);
      } else {
        indices.push(a, d, b, a, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Compute full list of 3D stitch placement descriptors for a part instance.
 */
function computeStitchPlacements(inst, overrideHex = null) {
  const { profile, direction } = inst;
  const rings = profile.rings;
  const dims = profile.dims;
  const placements = [];
  const floPlacements = [];

  const capY = direction === 'down' ? profile.height : 0;
  const dirSign = direction === 'down' ? -1 : 1;

  for (let k = 0; k < rings.length; k++) {
    const curRing = rings[k];
    const curRY = getLocalRingRY(curRing, profile, direction);
    const prevRY = k === 0
      ? { r: 0.25, y: capY }
      : getLocalRingRY(rings[k - 1], profile, direction);

    const stitches = curRing.round.stitches;
    const N = stitches.length;
    const defaultColHex = overrideHex || curRing.round.color.hex;

    // Back-seam start (-Z) with half-stitch brick stagger so front colorwork windows align cleanly at +Z
    const baseAngle = -Math.PI / 2 + (k % 2) * (Math.PI / Math.max(1, N));

    // Outward normal in (r, y) meridian plane
    const dR = curRY.r - prevRY.r;
    const dYCanon = curRing.y - (k === 0 ? 0 : rings[k - 1].y);
    let nR = dYCanon;
    let nY = -dR * dirSign;
    const nLen = Math.hypot(nR, nY) || 1;
    nR /= nLen;
    nY /= nLen;

    for (let j = 0; j < N; j++) {
      const frac = (j + 0.5) / N;
      const theta = baseAngle + frac * Math.PI * 2;

      // Helical interpolation between previous round and current round
      const prevSubR = k === 0 ? prevRY.r : THREE.MathUtils.lerp(prevRY.r, curRY.r, Math.max(0, frac - 0.15) * 0.25);
      const prevSubY = k === 0 ? prevRY.y : THREE.MathUtils.lerp(prevRY.y, curRY.y, Math.max(0, frac - 0.15) * 0.25);

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const pBase = new THREE.Vector3(cosT * prevSubR, prevSubY, sinT * prevSubR);
      const pTop = new THREE.Vector3(cosT * curRY.r, curRY.y, sinT * curRY.r);

      const yAxis = pTop.clone().sub(pBase);
      const stitchH = Math.max(dims.sc * 0.65, yAxis.length());
      yAxis.normalize();

      const zAxis = new THREE.Vector3(cosT * nR, nY, sinT * nR).normalize();
      // Orthogonalize zAxis against yAxis so stitch sits flush on surface
      zAxis.addScaledVector(yAxis, -zAxis.dot(yAxis)).normalize();
      if (zAxis.lengthSq() < 0.01) {
        zAxis.set(cosT, 0, sinT).normalize();
      }
      const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();

      // Stitch width based on ring circumference / stitch count
      const avgR = 0.5 * (prevSubR + curRY.r);
      const ringW = Math.max(dims.width * 0.72, (2 * Math.PI * Math.max(avgR, dims.width * 0.35)) / N);

      const stRaw = stitches[j];
      let templateType = 'sc';
      if (stRaw === 'inc' || stRaw === 'hdc_inc' || stRaw === 'dc_inc') templateType = 'inc';
      else if (stRaw === 'dec' || stRaw === 'hdc_dec' || stRaw === 'dc_dec') templateType = 'dec';
      else if (stRaw === 'hdc' || stRaw === 'dc' || stRaw === 'tr') templateType = 'hdc';

      const scaleZ = dims.yarnRadius * 2.15;
      const mat = new THREE.Matrix4().makeBasis(
        xAxis.clone().multiplyScalar(ringW * 1.06),
        yAxis.clone().multiplyScalar(stitchH * 1.04),
        zAxis.clone().multiplyScalar(scaleZ)
      );
      mat.setPosition(pBase);

      const stColorHex = overrideHex || curRing.round.stitchColors?.[j]?.hex || defaultColHex;
      const ringCol = new THREE.Color(stColorHex);

      placements.push({
        roundIndex: k,
        roundNum: curRing.roundNum,
        templateType,
        matrix: mat,
        color: ringCol,
        pos: pTop.clone(),
        rawType: stRaw
      });

      // If this round is BLO, place an exposed front-loop arc along the previous round's rim!
      if (curRing.round.loopMode === 'BLO' && k > 0) {
        const prevColor = new THREE.Color(overrideHex || rings[k - 1].round.color.hex);
        const floPos = new THREE.Vector3(cosT * (prevRY.r + dims.yarnRadius * 0.35), prevRY.y, sinT * (prevRY.r + dims.yarnRadius * 0.35));
        const floX = new THREE.Vector3(-sinT, 0, cosT).multiplyScalar(ringW * 1.02);
        const floY = new THREE.Vector3(0, dirSign, 0).multiplyScalar(dims.sc * 0.6);
        const floZ = new THREE.Vector3(cosT, 0, sinT).multiplyScalar(scaleZ * 0.9);
        const floMat = new THREE.Matrix4().makeBasis(floX, floY, floZ);
        floMat.setPosition(floPos);

        floPlacements.push({
          roundIndex: k,
          matrix: floMat,
          color: prevColor
        });
      }
    }
  }

  return { placements, floPlacements };
}

/**
 * Build Topology Graph geometry (nodes + parent-child stitch edges, inspired by CrochetPARADE).
 */
function buildTopologyGraphGroup(inst, maxRoundCount) {
  const group = new THREE.Group();
  const rings = inst.profile.rings;
  const visibleCount = Math.min(rings.length, maxRoundCount);
  if (visibleCount === 0) return group;

  const nodeGeo = new THREE.SphereGeometry(0.68, 8, 8);
  const nodePositions = [];
  const nodeColors = [];
  const edgePositions = [];
  const edgeColors = [];

  const typeColors = {
    sc: new THREE.Color('#2bb5b0'),
    hdc: new THREE.Color('#8d64c2'),
    dc: new THREE.Color('#5d9be0'),
    inc: new THREE.Color('#34b86a'),
    dec: new THREE.Color('#f08a4b'),
    flo: new THREE.Color('#db3c89')
  };

  let prevNodes = [];
  for (let k = 0; k < visibleCount; k++) {
    const ring = rings[k];
    const ry = getLocalRingRY(ring, inst.profile, inst.direction);
    const stitches = ring.round.stitches;
    const N = stitches.length;
    const baseAngle = -Math.PI / 2 + (k % 2) * (Math.PI / Math.max(1, N));

    const curNodes = [];
    for (let j = 0; j < N; j++) {
      const theta = baseAngle + ((j + 0.5) / N) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(theta) * ry.r, ry.y, Math.sin(theta) * ry.r);
      const st = stitches[j];
      const key = st.includes('inc') ? 'inc' : st.includes('dec') ? 'dec' : st.startsWith('hdc') ? 'hdc' : st.startsWith('dc') ? 'dc' : 'sc';
      const col = ring.round.loopMode === 'BLO' ? typeColors.flo : typeColors[key];

      curNodes.push(p);
      nodePositions.push(p);
      nodeColors.push(col);

      // Horizontal ring edge to previous stitch in same round
      if (j > 0) {
        edgePositions.push(curNodes[j - 1], p);
        edgeColors.push(col, col);
      }
      if (j === N - 1 && N > 2) {
        edgePositions.push(p, curNodes[0]);
        edgeColors.push(col, col);
      }

      // Vertical parent edge to previous round
      if (prevNodes.length > 0) {
        const pIdx = Math.floor((j * prevNodes.length) / N) % prevNodes.length;
        const parent = prevNodes[pIdx];
        edgePositions.push(parent, p);
        edgeColors.push(col, col);
      }
    }
    prevNodes = curNodes;
  }

  // Instanced stitch nodes
  const nodeMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 });
  const nodeMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, nodePositions.length);
  const dummy = new THREE.Matrix4();
  for (let i = 0; i < nodePositions.length; i++) {
    dummy.makeTranslation(nodePositions[i].x, nodePositions[i].y, nodePositions[i].z);
    nodeMesh.setMatrixAt(i, dummy);
    nodeMesh.setColorAt(i, nodeColors[i]);
  }
  nodeMesh.instanceMatrix.needsUpdate = true;
  if (nodeMesh.instanceColor) nodeMesh.instanceColor.needsUpdate = true;
  group.add(nodeMesh);

  // Line segments for topological connections
  const linePosArr = new Float32Array(edgePositions.length * 3);
  const lineColArr = new Float32Array(edgeColors.length * 3);
  for (let i = 0; i < edgePositions.length; i++) {
    linePosArr[i * 3] = edgePositions[i].x;
    linePosArr[i * 3 + 1] = edgePositions[i].y;
    linePosArr[i * 3 + 2] = edgePositions[i].z;
    lineColArr[i * 3] = edgeColors[i].r;
    lineColArr[i * 3 + 1] = edgeColors[i].g;
    lineColArr[i * 3 + 2] = edgeColors[i].b;
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePosArr, 3));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineColArr, 3));
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85 });
  group.add(new THREE.LineSegments(lineGeo, lineMat));

  return group;
}

/**
 * Build 8mm Safety Eyes, Kawaii Cat Nose/:3 Mouth/Cheeks, and Frosting Sprinkles for the model.
 */
function buildFaceAndSprinkles(assembled, materials, options) {
  const detailsGroup = new THREE.Group();
  const face = assembled.face;
  if (!face) return detailsGroup;

  // 1. 8mm Glossy Safety Eyes
  if (options.showEyes !== false) {
    const eyeRadius = (assembled.eyeMm || 8.0) * 0.5;
    const eyeGeo = new THREE.SphereGeometry(eyeRadius, 28, 22);
    const glintGeo = new THREE.SphereGeometry(eyeRadius * 0.20, 12, 10);

    for (const [eyePos, sign] of [[face.eyeL, -1], [face.eyeR, 1]]) {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(eyePos[0], eyePos[1], eyePos[2]);
      eyeHolder.lookAt(eyePos[0] * 2.2, eyePos[1], eyePos[2] * 2.2);

      const eyeMesh = new THREE.Mesh(eyeGeo, materials.safetyEyeMaterial);
      eyeMesh.scale.set(1, 1.04, 0.72);
      eyeMesh.castShadow = true;
      eyeHolder.add(eyeMesh);

      // Tiny crisp kawaii catchlight dot (helps eyes sparkle gently from every angle)
      const glintMain = new THREE.Mesh(glintGeo, materials.eyeSpecularMaterial);
      glintMain.position.set(-eyeRadius * 0.28 * sign * -1, eyeRadius * 0.28, eyeRadius * 0.64);
      glintMain.scale.set(1, 1, 0.45);
      eyeHolder.add(glintMain);

      detailsGroup.add(eyeHolder);
    }
  }

  // 2. Kawaii Cat Nose, :3 Mouth & Blush Cheeks
  if (options.showCatFace) {
    // Pink embroidered nose
    const noseMat = materials.getYarnMaterial('#ee789c');
    const noseGeo = new THREE.SphereGeometry(1.75, 16, 12);
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.position.set(face.nosePos[0], face.nosePos[1], face.nosePos[2]);
    nose.scale.set(1.25, 0.85, 0.65);
    detailsGroup.add(nose);

    // Embroidered :3 cat smile in warm dark espresso yarn
    const threadMat = materials.getYarnMaterial('#3a2a28');
    const mx = face.mouthPos[0];
    const my = face.mouthPos[1];
    const mz = face.mouthPos[2];

    const leftSmile = createStrandTube([
      [mx, my + 1.8, mz],
      [mx - 0.8, my + 0.1, mz + 0.2],
      [mx - 2.3, my + 0.0, mz - 0.1],
      [mx - 3.3, my + 1.0, mz - 0.5]
    ], 0.42, 12, 6);
    const rightSmile = createStrandTube([
      [mx, my + 1.8, mz],
      [mx + 0.8, my + 0.1, mz + 0.2],
      [mx + 2.3, my + 0.0, mz - 0.1],
      [mx + 3.3, my + 1.0, mz - 0.5]
    ], 0.42, 12, 6);

    detailsGroup.add(new THREE.Mesh(leftSmile, threadMat));
    detailsGroup.add(new THREE.Mesh(rightSmile, threadMat));

    // Soft pastel blush cheeks
    const cheekGeo = new THREE.SphereGeometry(2.4, 14, 10);
    for (const pos of [face.cheekL, face.cheekR]) {
      const cheek = new THREE.Mesh(cheekGeo, materials.blushMaterial);
      cheek.position.set(pos[0], pos[1], pos[2]);
      cheek.lookAt(pos[0] * 2.2, pos[1], pos[2] * 2.2);
      cheek.scale.set(1.25, 0.72, 0.32);
      detailsGroup.add(cheek);
    }
  }

  // 3. Colorful Embroidered Sprinkles + Cakey Cat Cheek Sprinkle-Whiskers
  if (options.showSprinkles && face.headBounds) {
    const hb = face.headBounds;
    // Dollmaker Pastelillo sprinkle palette: Turquoise, Lilac, Fuchsia, Canary Yellow, Orange, Sky Blue
    const sprinkleColors = ['#2bb5b0', '#b695df', '#db3c89', '#f6d658', '#f08a4b', '#5d9be0'];
    const capsuleGeo = new THREE.CapsuleGeometry(0.64, 2.30, 5, 8);

    // 3a. Signature cheek sprinkle-whiskers (2 colorful dashes on each cheek)
    const whiskerAngles = [0.64, 0.72];
    const whiskerDy = [-1.4, -4.4];
    const whiskerTilts = [0.18, -0.14];
    const whiskerColors = ['#b695df', '#db3c89', '#f08a4b', '#2bb5b0'];
    let wIdx = 0;
    for (const sideSign of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const ang = sideSign * whiskerAngles[k];
        const wy = (face.eyeWorldY || (hb.minY + hb.height * 0.6)) + whiskerDy[k];
        const rSurface = (face.eyeRingR || hb.maxR) + 0.7;
        const pos = new THREE.Vector3(
          Math.sin(ang) * rSurface,
          wy,
          Math.cos(ang) * rSurface
        );
        const tangent = new THREE.Vector3(Math.cos(ang), whiskerTilts[k] * sideSign, -Math.sin(ang)).normalize();
        const mesh = new THREE.Mesh(capsuleGeo, materials.getSprinkleMaterial(whiskerColors[wIdx++ % whiskerColors.length]));
        mesh.position.copy(pos);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
        mesh.castShadow = true;
        detailsGroup.add(mesh);
      }
    }

    // 3b. Crown, forehead (between ears) & upper dome sprinkles
    const rings = hb.rings;
    const minRingIdx = hb.neckIdx >= 0 ? hb.neckIdx + 2 : 1;
    let seed = 29;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const placed = [];
    for (let attempt = 0; attempt < 110 && placed.length < 22; attempt++) {
      const rIdx = Math.min(rings.length - 2, Math.max(minRingIdx, Math.floor(minRingIdx + rand() * (rings.length - minRingIdx - 1))));
      const ring = rings[rIdx];
      const yWorld = hb.direction === 'down'
        ? hb.minY + (hb.height - ring.y)
        : hb.minY + ring.y;

      const theta = rand() * Math.PI * 2;
      const x = Math.sin(theta) * (ring.r + 0.72);
      const z = Math.cos(theta) * (ring.r + 0.72);

      // Keep clear of the eye & mouth zone on front lower-mid face, while allowing forehead crown sprinkles!
      const frontAngle = Math.atan2(x, z);
      const eyeY = face.eyeWorldY || (hb.minY + hb.height * 0.58);
      if (Math.abs(frontAngle) < 0.75 && yWorld < eyeY + 8.5) continue;
      // Avoid ear attachment zones on upper left/right crown
      if (Math.abs(Math.abs(frontAngle) - Math.PI / 2) < 0.44 && yWorld > hb.maxY - 14.0) continue;

      const candidate = new THREE.Vector3(x, yWorld, z);
      if (placed.some((p) => p.distanceTo(candidate) < 6.4)) continue;

      placed.push(candidate);
      const col = sprinkleColors[placed.length % sprinkleColors.length];
      const mesh = new THREE.Mesh(capsuleGeo, materials.getSprinkleMaterial(col));
      mesh.position.copy(candidate);

      const normal = new THREE.Vector3(Math.sin(theta), 0.35, Math.cos(theta)).normalize();
      const randTangent = new THREE.Vector3(Math.cos(theta), (rand() - 0.5) * 1.4, -Math.sin(theta)).normalize();
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), randTangent);
      mesh.position.addScaledVector(normal, 0.25);
      mesh.castShadow = true;

      detailsGroup.add(mesh);
    }
  }

  // 4. Embroidered Chest Buttons (e.g. Buzz Lightyear Blue & Red suit buttons)
  if (options.showButtons && face.chestButtons) {
    const btnGeo = new THREE.CapsuleGeometry(0.95, 2.8, 6, 8);
    const blueBtn = new THREE.Mesh(btnGeo, materials.getSprinkleMaterial('#1d4fb8'));
    blueBtn.position.set(...face.chestButtons.left);
    blueBtn.castShadow = true;
    detailsGroup.add(blueBtn);

    const redBtn = new THREE.Mesh(btnGeo, materials.getSprinkleMaterial('#cf2a30'));
    redBtn.position.set(...face.chestButtons.right);
    redBtn.castShadow = true;
    detailsGroup.add(redBtn);
  }

  return detailsGroup;
}

/**
 * Main scene builder: constructs a rich, inspectable 3D Three.js Group for the entire assembled amigurumi.
 */
export function buildAmigurumiSceneObject(assembled, materials, stitchTemplates, options = {}) {
  const {
    viewMode = 'stitches', // 'stitches' | 'smooth' | 'topology'
    exploded = false,
    visibleParts = {},
    colorOverrides = {},
    highlightPartId = null,
    highlightRoundNum = null,
    maxGlobalRound = Infinity,
    showEyes = true,
    showCatFace = true,
    showSprinkles = true,
    showButtons = false
  } = options;

  const root = new THREE.Group();
  const partControllers = [];

  let runningRoundCounter = 0;

  for (const inst of assembled.instances) {
    const partGroup = new THREE.Group();
    partGroup.name = inst.instanceId;
    const overrideHex = colorOverrides[inst.part.id] || null;

    const px = inst.position[0] + (exploded ? inst.explodedOffset[0] : 0);
    const py = inst.position[1] + (exploded ? inst.explodedOffset[1] : 0);
    const pz = inst.position[2] + (exploded ? inst.explodedOffset[2] : 0);
    partGroup.position.set(px, py, pz);
    partGroup.rotation.set(inst.rotation[0], inst.rotation[1], inst.rotation[2]);

    const isVisible = visibleParts[inst.instanceId] !== false && visibleParts[inst.part.id] !== false;
    partGroup.visible = isVisible;

    const roundsInPart = inst.profile.rings.length;
    const partVisibleRounds = Math.max(0, Math.min(roundsInPart, maxGlobalRound - runningRoundCounter));
    runningRoundCounter += roundsInPart;

    if (partVisibleRounds === 0) {
      root.add(partGroup);
      continue;
    }

    const isPartHighlighted = highlightPartId === inst.part.id;

    if (viewMode === 'stitches') {
      // 1. Cozy inner yarn-core backing mesh (recessed slightly inside stitch relief)
      const coreGeo = buildPartSurfaceGeometry(inst.profile, inst.direction, partVisibleRounds, -0.55, 0.72, 40, overrideHex);
      if (coreGeo) {
        const coreMesh = new THREE.Mesh(coreGeo, materials.coreMaterial);
        coreMesh.castShadow = true;
        coreMesh.receiveShadow = true;
        partGroup.add(coreMesh);
      }

      // 2. Individual 3D procedural crochet stitches grouped by template type via InstancedMesh
      const { placements, floPlacements } = computeStitchPlacements(inst, overrideHex);
      const visiblePlacements = placements.filter((p) => p.roundIndex < partVisibleRounds);

      const byType = { sc: [], hdc: [], inc: [], dec: [] };
      for (const p of visiblePlacements) {
        byType[p.templateType].push(p);
      }

      const stitchBaseMat = materials.getYarnMaterial('#ffffff', false);
      for (const [typeKey, list] of Object.entries(byType)) {
        if (list.length === 0) continue;
        const mesh = new THREE.InstancedMesh(stitchTemplates[typeKey], stitchBaseMat, list.length);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          mesh.setMatrixAt(i, item.matrix);
          const col = item.color.clone();
          if (isPartHighlighted && (highlightRoundNum === null || item.roundNum === highlightRoundNum)) {
            col.lerp(new THREE.Color('#fff5cc'), 0.42);
          } else if (highlightRoundNum !== null && isPartHighlighted && item.roundNum !== highlightRoundNum) {
            col.multiplyScalar(0.65);
          }
          mesh.setColorAt(i, col);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        partGroup.add(mesh);
      }

      // 3. Exposed front-loop ridges for BLO rounds
      const visibleFlo = floPlacements.filter((f) => f.roundIndex < partVisibleRounds);
      if (visibleFlo.length > 0) {
        const floMesh = new THREE.InstancedMesh(stitchTemplates.flo, stitchBaseMat, visibleFlo.length);
        floMesh.castShadow = true;
        for (let i = 0; i < visibleFlo.length; i++) {
          floMesh.setMatrixAt(i, visibleFlo[i].matrix);
          floMesh.setColorAt(i, visibleFlo[i].color);
        }
        floMesh.instanceMatrix.needsUpdate = true;
        if (floMesh.instanceColor) floMesh.instanceColor.needsUpdate = true;
        partGroup.add(floMesh);
      }
    } else if (viewMode === 'smooth') {
      const smoothGeo = buildPartSurfaceGeometry(inst.profile, inst.direction, partVisibleRounds, 0.35, 1.0, 56, overrideHex);
      if (smoothGeo) {
        const mesh = new THREE.Mesh(smoothGeo, materials.smoothMeshMaterial);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        partGroup.add(mesh);
      }
    } else if (viewMode === 'topology') {
      const ghostGeo = buildPartSurfaceGeometry(inst.profile, inst.direction, partVisibleRounds, -0.2, 0.9, 36, overrideHex);
      if (ghostGeo) {
        const ghostMesh = new THREE.Mesh(ghostGeo, materials.topoSurfaceMaterial);
        partGroup.add(ghostMesh);
      }
      partGroup.add(buildTopologyGraphGroup(inst, partVisibleRounds));
    }

    root.add(partGroup);
    partControllers.push({ inst, group: partGroup });
  }

  // Add Safety Eyes, Cat Face, Buttons & Sprinkles once target part is mostly built
  const targetPartId = assembled.face?.headBounds?.targetPartId;
  let headVisible = false;
  let headStartRound = 0;
  let headTotalRounds = 0;
  let cursor = 0;
  for (const inst of assembled.instances) {
    const rLen = inst.profile.rings.length;
    if ((targetPartId && inst.part.id === targetPartId) || (!targetPartId && inst.part.role === 'head')) {
      headStartRound = cursor;
      headTotalRounds = rLen;
      headVisible = visibleParts[inst.instanceId] !== false && visibleParts[inst.part.id] !== false;
      break;
    }
    cursor += rLen;
  }

  if (headVisible && maxGlobalRound >= headStartRound + Math.floor(headTotalRounds * 0.65)) {
    const details = buildFaceAndSprinkles(assembled, materials, {
      showEyes,
      showCatFace,
      showSprinkles,
      showButtons
    });
    if (exploded) {
      const targetInst = assembled.instances.find((i) => i.part.id === targetPartId);
      if (targetInst) details.position.set(...targetInst.explodedOffset);
    }
    root.add(details);
  }

  return { root, partControllers, totalRounds: runningRoundCounter };
}
