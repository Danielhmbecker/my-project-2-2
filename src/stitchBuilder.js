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
 * Helper to map canonical profile ring (r, y, offsetX, offsetZ) into local part coords respecting build direction.
 */
function getLocalRingRY(ring, profile, direction) {
  return {
    r: ring.r,
    y: direction === 'down' ? (profile.height - ring.y) : ring.y,
    ox: ring.offsetX || 0,
    oz: ring.offsetZ || 0
  };
}

function corsetDeltaY(theta, boost) {
  if (!boost) return 0;
  return (Math.pow(Math.abs(Math.sin(theta)), 2.2) - 0.37) * boost;
}

/**
 * Evaluate a point on a ring with optional cross-section scale, spine offset, and skirt ruffle wave.
 */
function evalRingPoint(r, y, ox, oz, theta, profile, ringFrac = 0) {
  const sx = profile.crossScale ? profile.crossScale.x : 1.0;
  const sz = profile.crossScale ? profile.crossScale.z : 1.0;
  const wave = profile.skirtWave ? Math.sin(theta * 11) * profile.skirtWave * ringFrac : 0;
  const rr = Math.max(0.01, r + wave);
  return {
    x: ox + Math.cos(theta) * rr * sx,
    y: y + (profile.skirtWave ? Math.cos(theta * 11) * profile.skirtWave * 0.35 * ringFrac : 0),
    z: oz + Math.sin(theta) * rr * sz
  };
}

/**
 * Build smooth/inner-core revolution surface BufferGeometry up to `maxRoundCount` rounds.
 */
function buildPartSurfaceGeometry(profile, direction, maxRoundCount, radialOffset = 0, darkenFactor = 1.0, radialSegments = 42, overrideHex = null) {
  const rings = profile.rings;
  const visibleCount = Math.min(rings.length, maxRoundCount);
  if (visibleCount === 0) return null;

  const meridian = [];
  const capY = direction === 'down' ? profile.height : 0;

  if (!profile.isOpenStart) {
    meridian.push({
      r: 0.01,
      y: capY,
      ox: rings[0].offsetX || 0,
      oz: rings[0].offsetZ || 0,
      corsetBoost: 0,
      frac: 0,
      color: new THREE.Color(overrideHex || rings[0].round.color.hex).multiplyScalar(darkenFactor)
    });
  } else if (visibleCount === 1) {
    // Open single-ring band: extrude a thin collar strip
    const p = getLocalRingRY(rings[0], profile, direction);
    const col = new THREE.Color(overrideHex || rings[0].round.color.hex).multiplyScalar(darkenFactor);
    meridian.push({ r: Math.max(0.2, p.r + radialOffset), y: p.y + profile.dims.sc * 0.45, ox: p.ox, oz: p.oz, corsetBoost: 0, frac: 0, color: col });
    meridian.push({ r: Math.max(0.2, p.r + radialOffset), y: p.y - profile.dims.sc * 0.45, ox: p.ox, oz: p.oz, corsetBoost: 0, frac: 1, color: col.clone() });
  }

  if (!(profile.isOpenStart && visibleCount === 1)) {
    for (let i = 0; i < visibleCount; i++) {
      const p = getLocalRingRY(rings[i], profile, direction);
      meridian.push({
        r: Math.max(0.2, p.r + radialOffset),
        y: p.y,
        ox: p.ox,
        oz: p.oz,
        corsetBoost: rings[i].corsetBoost || 0,
        frac: rings.length > 1 ? i / (rings.length - 1) : 0,
        color: new THREE.Color(overrideHex || rings[i].round.color.hex).multiplyScalar(darkenFactor)
      });
    }
  }

  // If closed end on final round, close cleanly at the solved pole height
  if (visibleCount === rings.length && profile.isClosedEnd) {
    const last = meridian[meridian.length - 1];
    meridian.push({
      r: 0.01,
      y: direction === 'down' ? 0 : profile.height,
      ox: last.ox,
      oz: last.oz,
      corsetBoost: 0,
      frac: 1,
      color: last.color.clone()
    });
  }

  if (meridian.length < 2) return null;

  const rowStride = radialSegments + 1;
  const vertCount = meridian.length * rowStride;
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  for (let m = 0; m < meridian.length; m++) {
    const pt = meridian[m];
    const vCoord = m / Math.max(1, meridian.length - 1);
    for (let s = 0; s <= radialSegments; s++) {
      const theta = (s / radialSegments) * Math.PI * 2;
      const idx = m * rowStride + s;
      const ev = evalRingPoint(pt.r, pt.y + corsetDeltaY(theta, pt.corsetBoost), pt.ox, pt.oz, theta, profile, pt.frac);
      positions[idx * 3] = ev.x;
      positions[idx * 3 + 1] = ev.y;
      positions[idx * 3 + 2] = ev.z;

      colors[idx * 3] = pt.color.r;
      colors[idx * 3 + 1] = pt.color.g;
      colors[idx * 3 + 2] = pt.color.b;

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
 * Compute full list of 3D stitch placement descriptors for a profile.
 */
function computeStitchPlacements(profile, direction, overrideHex = null) {
  const rings = profile.rings;
  const dims = profile.dims;
  const placements = [];
  const floPlacements = [];

  const capY = direction === 'down' ? profile.height : 0;
  const dirSign = direction === 'down' ? -1 : 1;
  const sx = profile.crossScale ? profile.crossScale.x : 1.0;
  const sz = profile.crossScale ? profile.crossScale.z : 1.0;

  for (let k = 0; k < rings.length; k++) {
    const curRing = rings[k];
    const curRY = getLocalRingRY(curRing, profile, direction);
    const curFrac = rings.length > 1 ? k / (rings.length - 1) : 0;
    const prevFrac = rings.length > 1 ? Math.max(0, k - 1) / (rings.length - 1) : 0;

    let prevRY;
    if (k === 0) {
      if (profile.isOpenStart) {
        // Open-start round (e.g. Body R5 Union Round, Skirt R1 FLO): stitch grows from open rim, not center pole!
        const firstStep = rings.length > 1
          ? Math.max(dims.sc * 0.72, Math.abs(rings[1].y - rings[0].y))
          : dims.sc;
        prevRY = {
          r: Math.max(dims.width * 0.4, curRY.r * 0.96),
          y: curRY.y - dirSign * firstStep * 0.85,
          ox: curRY.ox,
          oz: curRY.oz
        };
      } else {
        prevRY = { r: 0.25, y: capY, ox: curRY.ox, oz: curRY.oz };
      }
    } else {
      prevRY = getLocalRingRY(rings[k - 1], profile, direction);
    }

    const stitches = curRing.round.stitches;
    const N = stitches.length;
    const ringCol = new THREE.Color(overrideHex || curRing.round.color.hex);

    // Spiral phase offset so stitches naturally progress helically (or align corset bust peaks to Front +Z / Back -Z)
    let baseAngle = (k * 0.41) % (Math.PI * 2);
    if (curRing.round.isCorset) {
      const firstDc = stitches.indexOf('dc');
      const lastDc = firstDc >= 0 ? (() => {
        let end = firstDc;
        while (end + 1 < N && stitches[end + 1] === 'dc') end++;
        return end;
      })() : -1;
      const centerIdx = firstDc >= 0 ? 0.5 * (firstDc + lastDc) : N * 0.25;
      baseAngle = Math.PI / 2 - ((centerIdx + 0.5) / N) * Math.PI * 2;
    }

    // Outward normal in (r, y) meridian plane
    const dR = curRY.r - prevRY.r;
    const dYCanon = k === 0 && profile.isOpenStart
      ? dims.sc * 0.85
      : (curRing.y - (k === 0 ? 0 : rings[k - 1].y));
    let nR = dYCanon;
    let nY = -dR * dirSign;
    const nLen = Math.hypot(nR, nY) || 1;
    nR /= nLen;
    nY /= nLen;

    for (let j = 0; j < N; j++) {
      const frac = (j + 0.5) / N;
      const theta = baseAngle + frac * Math.PI * 2;

      // Helical interpolation between previous round and current round
      const hBlend = k === 0 ? 0 : Math.max(0, frac - 0.15) * 0.25;
      const prevSubR = THREE.MathUtils.lerp(prevRY.r, curRY.r, hBlend);
      const prevSubY = THREE.MathUtils.lerp(prevRY.y, curRY.y, hBlend);
      const prevSubOx = THREE.MathUtils.lerp(prevRY.ox, curRY.ox, hBlend);
      const prevSubOz = THREE.MathUtils.lerp(prevRY.oz, curRY.oz, hBlend);

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const prevCorsetBoost = k > 0 ? (rings[k - 1].corsetBoost || 0) : 0;
      const curCorsetBoost = curRing.corsetBoost || 0;
      const pBaseEv = evalRingPoint(prevSubR, prevSubY + corsetDeltaY(theta, prevCorsetBoost), prevSubOx, prevSubOz, theta, profile, prevFrac);
      const pTopEv = evalRingPoint(curRY.r, curRY.y + corsetDeltaY(theta, curCorsetBoost), curRY.ox, curRY.oz, theta, profile, curFrac);
      const pBase = new THREE.Vector3(pBaseEv.x, pBaseEv.y, pBaseEv.z);
      const pTop = new THREE.Vector3(pTopEv.x, pTopEv.y, pTopEv.z);

      const yAxis = pTop.clone().sub(pBase);
      const stitchH = Math.max(dims.sc * 0.42, yAxis.length());
      if (yAxis.lengthSq() < 1e-6) yAxis.set(0, dirSign, 0);
      else yAxis.normalize();

      // Outward elliptical normal: (cosT / sx, nY, sinT / sz)
      const zAxis = new THREE.Vector3((cosT / sx) * nR, nY, (sinT / sz) * nR).normalize();
      zAxis.addScaledVector(yAxis, -zAxis.dot(yAxis)).normalize();
      if (zAxis.lengthSq() < 0.01) {
        zAxis.set(cosT / sx, 0, sinT / sz).normalize();
      }
      const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();

      // Local circumferential arc width per stitch (respecting elliptical cross-section)
      const avgR = 0.5 * (prevSubR + curRY.r);
      const localCircum = 2 * Math.PI * Math.max(avgR, dims.width * 0.35) * Math.hypot(-sinT * sx, cosT * sz);
      const ringW = Math.max(dims.width * 0.68, localCircum / N);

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
        const floEv = evalRingPoint(prevRY.r + dims.yarnRadius * 0.35, prevRY.y, prevRY.ox, prevRY.oz, theta, profile, prevFrac);
        const floPos = new THREE.Vector3(floEv.x, floEv.y, floEv.z);
        const floX = new THREE.Vector3(-sinT * sx, 0, cosT * sz).normalize().multiplyScalar(ringW * 1.02);
        const floY = new THREE.Vector3(0, dirSign, 0).multiplyScalar(dims.sc * 0.6);
        const floZ = new THREE.Vector3(cosT / sx, 0, sinT / sz).normalize().multiplyScalar(scaleZ * 0.9);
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
function buildTopologyGraphGroup(profile, direction, maxRoundCount) {
  const group = new THREE.Group();
  const rings = profile.rings;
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
    const ry = getLocalRingRY(ring, profile, direction);
    const ringFrac = rings.length > 1 ? k / (rings.length - 1) : 0;
    const stitches = ring.round.stitches;
    const N = stitches.length;
    let baseAngle = (k * 0.41) % (Math.PI * 2);
    if (ring.round.isCorset) {
      const firstDc = stitches.indexOf('dc');
      const lastDc = firstDc >= 0 ? (() => {
        let end = firstDc;
        while (end + 1 < N && stitches[end + 1] === 'dc') end++;
        return end;
      })() : -1;
      const centerIdx = firstDc >= 0 ? 0.5 * (firstDc + lastDc) : N * 0.25;
      baseAngle = Math.PI / 2 - ((centerIdx + 0.5) / N) * Math.PI * 2;
    }

    const curNodes = [];
    for (let j = 0; j < N; j++) {
      const theta = baseAngle + ((j + 0.5) / N) * Math.PI * 2;
      const ev = evalRingPoint(ry.r, ry.y + corsetDeltaY(theta, ring.corsetBoost), ry.ox, ry.oz, theta, profile, ringFrac);
      const p = new THREE.Vector3(ev.x, ev.y, ev.z);
      const st = stitches[j];
      const key = st.includes('inc') ? 'inc' : st.includes('dec') ? 'dec' : st.startsWith('hdc') ? 'hdc' : st.startsWith('dc') ? 'dc' : 'sc';
      const col = ring.round.loopMode === 'BLO' ? typeColors.flo : typeColors[key];

      curNodes.push(p);
      nodePositions.push(p);
      nodeColors.push(col);

      if (j > 0) {
        edgePositions.push(curNodes[j - 1], p);
        edgeColors.push(col, col);
      }
      if (j === N - 1 && N > 2) {
        edgePositions.push(p, curNodes[0]);
        edgeColors.push(col, col);
      }

      if (prevNodes.length > 0) {
        const pIdx = Math.floor((j * prevNodes.length) / N) % prevNodes.length;
        const parent = prevNodes[pIdx];
        edgePositions.push(parent, p);
        edgeColors.push(col, col);
      }
    }
    prevNodes = curNodes;
  }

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
 * Build scalloped yarn chain-arch dress trim (e.g. Leaf Green "(ch 3, skip 1, sl st in next) repeat around").
 */
function buildScallopTrimGroup(inst, viewMode, materials, overrideHex, isPartHighlighted) {
  const group = new THREE.Group();
  const ring = inst.profile.rings[0];
  if (!ring) return group;

  const rBase = ring.r;
  const dims = inst.profile.dims;
  const scallopCount = inst.part.scallopMeta?.count || 11;
  const chainLen = inst.part.scallopMeta?.chainLen || 3;
  const archOut = dims.sc * (0.48 + chainLen * 0.16);
  const archDrop = dims.sc * 1.15;
  const tubeR = dims.yarnRadius * 1.18;

  const baseHex = overrideHex || ring.round.color.hex;
  const mat = materials.getYarnMaterial(baseHex, isPartHighlighted);

  const petalGeos = [];
  const topoPts = [];
  for (let i = 0; i < scallopCount; i++) {
    const a0 = (i / scallopCount) * Math.PI * 2;
    const a1 = ((i + 1) / scallopCount) * Math.PI * 2;
    const aMid = 0.5 * (a0 + a1);
    const aQ1 = THREE.MathUtils.lerp(a0, aMid, 0.55);
    const aQ3 = THREE.MathUtils.lerp(aMid, a1, 0.45);

    const pts = [
      [Math.cos(a0) * (rBase - 0.3), 0.35, Math.sin(a0) * (rBase - 0.3)],
      [Math.cos(aQ1) * (rBase + archOut * 0.65), -archDrop * 0.48, Math.sin(aQ1) * (rBase + archOut * 0.65)],
      [Math.cos(aMid) * (rBase + archOut), -archDrop, Math.sin(aMid) * (rBase + archOut)],
      [Math.cos(aQ3) * (rBase + archOut * 0.65), -archDrop * 0.48, Math.sin(aQ3) * (rBase + archOut * 0.65)],
      [Math.cos(a1) * (rBase - 0.3), 0.35, Math.sin(a1) * (rBase - 0.3)]
    ];

    if (viewMode === 'topology') {
      for (let p = 0; p < pts.length - 1; p++) {
        topoPts.push(new THREE.Vector3(...pts[p]), new THREE.Vector3(...pts[p + 1]));
      }
    } else {
      // Main scalloped chain loop + plump leaf-tip infill cord
      petalGeos.push(createStrandTube(pts, tubeR, 12, 6));
      petalGeos.push(createStrandTube([
        [Math.cos(aQ1) * (rBase + archOut * 0.2), -archDrop * 0.15, Math.sin(aQ1) * (rBase + archOut * 0.2)],
        [Math.cos(aMid) * (rBase + archOut * 0.62), -archDrop * 0.62, Math.sin(aMid) * (rBase + archOut * 0.62)],
        [Math.cos(aQ3) * (rBase + archOut * 0.2), -archDrop * 0.15, Math.sin(aQ3) * (rBase + archOut * 0.2)]
      ], tubeR * 0.85, 8, 5));
    }
  }

  if (viewMode === 'topology') {
    const posArr = new Float32Array(topoPts.length * 3);
    for (let i = 0; i < topoPts.length; i++) {
      posArr[i * 3] = topoPts[i].x;
      posArr[i * 3 + 1] = topoPts[i].y;
      posArr[i * 3 + 2] = topoPts[i].z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    group.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#63b357' })));
  } else if (petalGeos.length > 0) {
    const merged = mergeGeometriesSimple(petalGeos);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return group;
}

/**
 * Build a sleek 3D crochet stitch-marker halo ring around the active step-by-step round.
 */
function buildActiveRoundMarker(profile, direction, ringIdx, materials) {
  const ring = profile.rings[ringIdx];
  if (!ring || !materials.stepMarkerMaterial) return null;
  const ry = getLocalRingRY(ring, profile, direction);
  const frac = profile.rings.length > 1 ? ringIdx / (profile.rings.length - 1) : 0;
  const radialPad = Math.max(0.55, profile.dims.yarnRadius * 1.15);
  const segs = 40;
  const pts = [];
  for (let s = 0; s < segs; s++) {
    const theta = (s / segs) * Math.PI * 2;
    const ev = evalRingPoint(ry.r + radialPad, ry.y, ry.ox, ry.oz, theta, profile, frac);
    pts.push(new THREE.Vector3(ev.x, ev.y, ev.z));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const tubeR = Math.max(0.32, profile.dims.yarnRadius * 0.42);
  const geo = new THREE.TubeGeometry(curve, 48, tubeR, 8, true);
  return new THREE.Mesh(geo, materials.stepMarkerMaterial);
}

/**
 * Populate a Three.js Group with stitches, smooth plush, or topology graph for a single profile.
 */
function populateProfileVisuals(
  targetGroup,
  profile,
  direction,
  visibleRounds,
  viewMode,
  materials,
  stitchTemplates,
  overrideHex,
  isPartHighlighted,
  highlightRoundNum,
  activeStepRoundNum = null
) {
  if (visibleRounds <= 0 || profile.rings.length === 0) return;

  const activeRingIdx = activeStepRoundNum !== null
    ? profile.rings.slice(0, visibleRounds).findIndex((r) => r.roundNum === activeStepRoundNum)
    : -1;

  if (viewMode === 'stitches') {
    const coreGeo = buildPartSurfaceGeometry(profile, direction, visibleRounds, -0.55, 0.72, 40, overrideHex);
    if (coreGeo) {
      const coreMesh = new THREE.Mesh(coreGeo, materials.coreMaterial);
      coreMesh.castShadow = true;
      coreMesh.receiveShadow = true;
      targetGroup.add(coreMesh);
    }

    const { placements, floPlacements } = computeStitchPlacements(profile, direction, overrideHex);
    const visiblePlacements = placements.filter((p) => p.roundIndex < visibleRounds);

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
        } else if (activeStepRoundNum !== null && item.roundNum === activeStepRoundNum) {
          col.lerp(new THREE.Color('#fff6cc'), 0.36);
        }
        mesh.setColorAt(i, col);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      targetGroup.add(mesh);
    }

    const visibleFlo = floPlacements.filter((f) => f.roundIndex < visibleRounds);
    if (visibleFlo.length > 0) {
      const floMesh = new THREE.InstancedMesh(stitchTemplates.flo, stitchBaseMat, visibleFlo.length);
      floMesh.castShadow = true;
      for (let i = 0; i < visibleFlo.length; i++) {
        floMesh.setMatrixAt(i, visibleFlo[i].matrix);
        floMesh.setColorAt(i, visibleFlo[i].color);
      }
      floMesh.instanceMatrix.needsUpdate = true;
      if (floMesh.instanceColor) floMesh.instanceColor.needsUpdate = true;
      targetGroup.add(floMesh);
    }
  } else if (viewMode === 'smooth') {
    const smoothGeo = buildPartSurfaceGeometry(profile, direction, visibleRounds, 0.35, 1.0, 56, overrideHex);
    if (smoothGeo) {
      const mesh = new THREE.Mesh(smoothGeo, materials.smoothMeshMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      targetGroup.add(mesh);
    }
  } else if (viewMode === 'topology') {
    const ghostGeo = buildPartSurfaceGeometry(profile, direction, visibleRounds, -0.2, 0.9, 36, overrideHex);
    if (ghostGeo) {
      const ghostMesh = new THREE.Mesh(ghostGeo, materials.topoSurfaceMaterial);
      targetGroup.add(ghostMesh);
    }
    targetGroup.add(buildTopologyGraphGroup(profile, direction, visibleRounds));
  }

  if (activeRingIdx >= 0) {
    const marker = buildActiveRoundMarker(profile, direction, activeRingIdx, materials);
    if (marker) targetGroup.add(marker);
  }
}

/**
 * Build 8mm Safety Eyes (with optional white conjunctiva & eyelashes), Kawaii Cat Nose/:3 Mouth/Cheeks, and Frosting Sprinkles.
 */
function buildFaceAndSprinkles(assembled, materials, options) {
  const detailsGroup = new THREE.Group();
  const face = assembled.face;
  if (!face) return detailsGroup;

  // 1. Glossy Safety Eyes + Optional White Thread Conjunctiva & Long Eyelashes
  if (options.showEyes !== false) {
    const eyeRadius = (assembled.eyeMm || 8.0) * 0.5;
    const eyeGeo = new THREE.SphereGeometry(eyeRadius, 28, 22);
    const glintGeo = new THREE.SphereGeometry(eyeRadius * 0.20, 12, 10);
    const whiteThreadMat = materials.getYarnMaterial('#faf7f2');
    const lashThreadMat = materials.getYarnMaterial('#241c1a');

    for (const [eyePos, sign] of [[face.eyeL, -1], [face.eyeR, 1]]) {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(eyePos[0], eyePos[1], eyePos[2]);
      eyeHolder.lookAt(eyePos[0] * 2.2, eyePos[1], eyePos[2] * 2.2);

      const eyeMesh = new THREE.Mesh(eyeGeo, materials.safetyEyeMaterial);
      eyeMesh.scale.set(1, 1.04, 0.72);
      eyeMesh.castShadow = true;
      eyeHolder.add(eyeMesh);

      // Tiny crisp kawaii catchlight dot (plus secondary sparkle on kawaii safety eyes)
      const glintMain = new THREE.Mesh(glintGeo, materials.eyeSpecularMaterial);
      glintMain.position.set(-eyeRadius * 0.28 * sign * -1, eyeRadius * 0.28, eyeRadius * 0.64);
      glintMain.scale.set(1, 1, 0.45);
      eyeHolder.add(glintMain);

      if (face.kawaiiEyes) {
        const glintSubGeo = new THREE.SphereGeometry(eyeRadius * 0.115, 10, 8);
        const glintSub = new THREE.Mesh(glintSubGeo, materials.eyeSpecularMaterial);
        glintSub.position.set(eyeRadius * 0.22 * sign * -1, -eyeRadius * 0.22, eyeRadius * 0.65);
        glintSub.scale.set(1, 1, 0.45);
        eyeHolder.add(glintSub);
      }

      // White thread conjunctiva arc hugging the outer-lower side of each eye
      // Note: inside eyeHolder (looking outward along +Z), local -X is outward for Left eye (sign=-1) and +X is outward for Right eye (sign=+1)
      if (face.hasConjunctiva) {
        const conjR = eyeRadius * 1.03;
        const conjPts = [];
        for (let step = 0; step <= 6; step++) {
          const ang = THREE.MathUtils.lerp(-0.95, 0.42, step / 6);
          conjPts.push([
            sign * Math.cos(ang) * conjR,
            Math.sin(ang) * conjR,
            eyeRadius * 0.26
          ]);
        }
        const conjMesh = new THREE.Mesh(createStrandTube(conjPts, eyeRadius * 0.145, 12, 6), whiteThreadMat);
        eyeHolder.add(conjMesh);
      }

      // Long embroidered eyelashes fanning gently outward from upper-outer rim
      if (face.hasEyelashes) {
        const rE = eyeRadius * 1.02;
        const lashSpecs = [
          { a0: 0.72, len: 0.72, lift: 0.48 },
          { a0: 0.44, len: 0.84, lift: 0.34 },
          { a0: 0.16, len: 0.62, lift: 0.14 }
        ];
        for (const sp of lashSpecs) {
          const x0 = sign * Math.cos(sp.a0) * rE;
          const y0 = Math.sin(sp.a0) * rE;
          const x1 = x0 + sign * eyeRadius * sp.len * 0.55;
          const y1 = y0 + eyeRadius * sp.lift * 0.52;
          const x2 = x0 + sign * eyeRadius * sp.len;
          const y2 = y0 + eyeRadius * sp.lift;
          const lashGeo = createStrandTube([
            [x0, y0, eyeRadius * 0.28],
            [x1, y1, eyeRadius * 0.22],
            [x2, y2, eyeRadius * 0.05]
          ], eyeRadius * 0.085, 8, 5);
          eyeHolder.add(new THREE.Mesh(lashGeo, lashThreadMat));
        }
      }

      detailsGroup.add(eyeHolder);
    }
  }

  // 2. Kawaii Cat Nose (heart-shaped or classic oval), :3 Mouth & Blush Cheeks
  if (options.showCatFace) {
    const noseMat = materials.getYarnMaterial(face.noseColor || '#ee789c');
    if (face.noseShape === 'heart') {
      const hs = new THREE.Shape();
      hs.moveTo(0, -1.45);
      hs.bezierCurveTo(1.75, -0.25, 2.25, 1.25, 1.12, 1.80);
      hs.bezierCurveTo(0.45, 2.10, 0.05, 1.50, 0, 1.08);
      hs.bezierCurveTo(-0.05, 1.50, -0.45, 2.10, -1.12, 1.80);
      hs.bezierCurveTo(-2.25, 1.25, -1.75, -0.25, 0, -1.45);
      const heartGeo = new THREE.ExtrudeGeometry(hs, {
        depth: 0.65,
        bevelEnabled: true,
        bevelThickness: 0.42,
        bevelSize: 0.38,
        bevelSegments: 3,
        curveSegments: 10
      });
      heartGeo.center();
      const nose = new THREE.Mesh(heartGeo, noseMat);
      nose.position.set(face.nosePos[0], face.nosePos[1], face.nosePos[2] + 0.15);
      nose.scale.set(0.95, 0.95, 0.85);
      nose.castShadow = true;
      detailsGroup.add(nose);
    } else {
      const noseGeo = new THREE.SphereGeometry(1.75, 16, 12);
      const nose = new THREE.Mesh(noseGeo, noseMat);
      nose.position.set(face.nosePos[0], face.nosePos[1], face.nosePos[2]);
      nose.scale.set(1.25, 0.85, 0.65);
      detailsGroup.add(nose);
    }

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

    const cheekGeo = new THREE.SphereGeometry(2.4, 14, 10);
    for (const pos of [face.cheekL, face.cheekR]) {
      const cheek = new THREE.Mesh(cheekGeo, materials.blushMaterial);
      cheek.position.set(pos[0], pos[1], pos[2]);
      cheek.lookAt(pos[0] * 2.2, pos[1], pos[2] * 2.2);
      cheek.scale.set(1.25, 0.72, 0.32);
      detailsGroup.add(cheek);
    }
  }

  // 3. Colorful Embroidered Sprinkles on Cream Frosting Head & Top Swirl
  if (options.showSprinkles && face.headBounds) {
    const hb = face.headBounds;
    const sprinkleColors = ['#2bb5b0', '#b695df', '#db3c89', '#f5cb5c', '#f08a4b'];
    const capsuleGeo = new THREE.CapsuleGeometry(0.68, 2.35, 5, 8);

    const rings = hb.rings;
    let seed = 17;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const placed = [];
    for (let attempt = 0; attempt < 95 && placed.length < 22; attempt++) {
      const rIdx = Math.floor(1 + rand() * (rings.length - 3));
      const ring = rings[rIdx];
      const yWorld = hb.direction === 'down'
        ? hb.minY + (hb.height - ring.y)
        : hb.minY + ring.y;

      const theta = rand() * Math.PI * 2;
      const x = Math.sin(theta) * (ring.r + 0.78);
      const z = Math.cos(theta) * (ring.r + 0.78);

      const frontAngle = Math.atan2(x, z);
      if (Math.abs(frontAngle) < 0.78 && yWorld < hb.minY + hb.height * 0.56) continue;
      if (Math.abs(Math.abs(frontAngle) - Math.PI / 2) < 0.42 && yWorld > hb.minY + hb.height * 0.48 && yWorld < hb.minY + hb.height * 0.78) continue;

      const candidate = new THREE.Vector3(x, yWorld, z);
      if (placed.some((p) => p.distanceTo(candidate) < 6.8)) continue;

      placed.push(candidate);
      const col = sprinkleColors[placed.length % sprinkleColors.length];
      const mesh = new THREE.Mesh(capsuleGeo, materials.getSprinkleMaterial(col));
      mesh.position.copy(candidate);

      const normal = new THREE.Vector3(Math.sin(theta), 0.25, Math.cos(theta)).normalize();
      const randTangent = new THREE.Vector3(Math.cos(theta), (rand() - 0.5) * 1.4, -Math.sin(theta)).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), randTangent);
      mesh.quaternion.copy(quat);
      mesh.position.addScaledVector(normal, 0.25);
      mesh.castShadow = true;

      detailsGroup.add(mesh);
    }
  }

  return detailsGroup;
}

/**
 * Build 3D crocheted 5-petal yarn flowers sewn to head crown & chest from Assembly & Details.
 */
function buildFlowersGroup(flowers, materials, exploded) {
  const group = new THREE.Group();
  if (!flowers || flowers.length === 0) return group;

  for (const fl of flowers) {
    const holder = new THREE.Group();
    const s = fl.scale || 1.0;
    const ex = exploded && fl.explodedOffset ? fl.explodedOffset : [0, 0, 0];
    holder.position.set(fl.position[0] + ex[0], fl.position[1] + ex[1], fl.position[2] + ex[2]);

    const up = new THREE.Vector3(0, 0, 1);
    const norm = new THREE.Vector3(fl.normal[0], fl.normal[1], fl.normal[2]).normalize();
    holder.quaternion.setFromUnitVectors(up, norm);

    const petalMat = materials.getYarnMaterial(fl.color.hex);
    const isWhite = fl.color.name.toLowerCase().includes('white');
    const centerHex = isWhite ? '#f6cf4c' : '#e21f7b';
    const centerMat = materials.getYarnMaterial(centerHex);

    const petalGeos = [];
    const numPetals = 5;
    for (let p = 0; p < numPetals; p++) {
      const ang = (p / numPetals) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const px = -sa, py = ca;
      const rOuter = 4.0 * s;
      const rSide = 1.55 * s;
      petalGeos.push(createStrandTube([
        [ca * 0.7 * s, sa * 0.7 * s, 0.2 * s],
        [ca * rOuter * 0.68 + px * rSide, sa * rOuter * 0.68 + py * rSide, 0.75 * s],
        [ca * rOuter, sa * rOuter, 0.55 * s],
        [ca * rOuter * 0.68 - px * rSide, sa * rOuter * 0.68 - py * rSide, 0.75 * s],
        [ca * 0.7 * s, sa * 0.7 * s, 0.2 * s]
      ], 0.92 * s, 10, 6));
    }
    const petalsMesh = new THREE.Mesh(mergeGeometriesSimple(petalGeos), petalMat);
    petalsMesh.castShadow = true;
    petalsMesh.receiveShadow = true;
    holder.add(petalsMesh);

    const centerMesh = new THREE.Mesh(new THREE.SphereGeometry(1.45 * s, 14, 12), centerMat);
    centerMesh.position.set(0, 0, 0.75 * s);
    centerMesh.scale.set(1, 1, 0.65);
    centerMesh.castShadow = true;
    holder.add(centerMesh);

    group.add(holder);
  }

  return group;
}

/**
 * Build 3D crocheted 5-pointed yarn star / starfish accessory sewn to head or chest from Assembly & Details.
 */
function buildStarsGroup(stars, materials, exploded) {
  const group = new THREE.Group();
  if (!stars || stars.length === 0) return group;

  for (const st of stars) {
    const holder = new THREE.Group();
    const s = st.scale || 1.0;
    const ex = exploded && st.explodedOffset ? st.explodedOffset : [0, 0, 0];
    holder.position.set(st.position[0] + ex[0], st.position[1] + ex[1], st.position[2] + ex[2]);

    const up = new THREE.Vector3(0, 0, 1);
    const norm = new THREE.Vector3(st.normal[0], st.normal[1], st.normal[2]).normalize();
    holder.quaternion.setFromUnitVectors(up, norm);

    const starMat = materials.getYarnMaterial(st.color.hex);
    const rayGeos = [];
    const numArms = 5;
    const rOuter = 5.4 * s;
    const rInner = 2.35 * s;

    for (let p = 0; p < numArms; p++) {
      const a0 = (p / numArms) * Math.PI * 2 + Math.PI / 2;
      const aNext = ((p + 1) / numArms) * Math.PI * 2 + Math.PI / 2;
      const aValley = 0.5 * (a0 + aNext);
      const aPrevValley = aValley - (Math.PI * 2) / numArms;

      // Plump yarn arm outline from valley -> rounded tip -> next valley
      rayGeos.push(createStrandTube([
        [Math.cos(aPrevValley) * rInner, Math.sin(aPrevValley) * rInner, 0.45 * s],
        [Math.cos(a0) * rOuter * 0.68, Math.sin(a0) * rOuter * 0.68, 0.85 * s],
        [Math.cos(a0) * rOuter, Math.sin(a0) * rOuter, 0.55 * s],
        [Math.cos(aValley) * rInner, Math.sin(aValley) * rInner, 0.45 * s]
      ], 0.96 * s, 12, 6));

      // Center-to-tip crochet puff rib
      rayGeos.push(createStrandTube([
        [0, 0, 0.75 * s],
        [Math.cos(a0) * rOuter * 0.52, Math.sin(a0) * rOuter * 0.52, 1.05 * s],
        [Math.cos(a0) * rOuter * 0.88, Math.sin(a0) * rOuter * 0.88, 0.65 * s]
      ], 0.92 * s, 8, 6));
    }

    const starMesh = new THREE.Mesh(mergeGeometriesSimple(rayGeos), starMat);
    starMesh.castShadow = true;
    starMesh.receiveShadow = true;
    holder.add(starMesh);

    const centerPuff = new THREE.Mesh(new THREE.SphereGeometry(2.2 * s, 16, 12), starMat);
    centerPuff.position.set(0, 0, 0.65 * s);
    centerPuff.scale.set(1, 1, 0.58);
    centerPuff.castShadow = true;
    holder.add(centerPuff);

    group.add(holder);
  }

  return group;
}

/**
 * Build flat 3-row sc + scalloped shell-edged Hair/Copete bangs strip hugging the front forehead of the head.
 */
function buildHairCopeteGroup(
  inst,
  visibleRounds,
  viewMode,
  materials,
  stitchTemplates,
  overrideHex,
  isPartHighlighted,
  highlightRoundNum,
  activeStepRoundNum
) {
  const group = new THREE.Group();
  const profile = inst.profile;
  const host = profile.hairHost;
  const dims = profile.dims;
  const rings = profile.rings;
  const visibleCount = Math.min(rings.length, visibleRounds);
  if (!host || !host.rings || host.rings.length < 4 || visibleCount === 0) return group;

  const evalForehead = (ringPosFloat, az, radialPad) => {
    const maxI = host.rings.length - 1;
    const clamped = Math.max(0, Math.min(maxI - 0.001, ringPosFloat));
    const idx0 = Math.floor(clamped);
    const idx1 = Math.min(maxI, idx0 + 1);
    const f = clamped - idx0;
    const rg0 = host.rings[idx0];
    const rg1 = host.rings[idx1];
    const r = THREE.MathUtils.lerp(rg0.r, rg1.r, f) + radialPad;
    const yLocal = THREE.MathUtils.lerp(rg0.y, rg1.y, f);
    const wy = host.direction === 'down' ? host.minY + (host.height - yLocal) : host.minY + yLocal;
    return new THREE.Vector3(Math.sin(az) * r * host.sx, wy, Math.cos(az) * r * host.sz);
  };

  const baseHex = overrideHex || rings[0].round.color.hex;
  const baseCol = new THREE.Color(baseHex);
  const stripRows = rings.filter((rg) => !rg.round.isShellEdge).length;
  const visStripRows = Math.min(stripRows, visibleCount);
  const showShells = visibleCount > stripRows && rings[stripRows]?.round.isShellEdge;
  const azHalf = 0.56;
  const padBase = dims.yarnRadius * 0.95;

  if (viewMode === 'topology') {
    const pts = [];
    const edges = [];
    let prevRowPts = [];
    const ringStep = 0.88;
    for (let r = 0; r < visStripRows; r++) {
      const N = rings[r].round.stitches.length;
      const rFloat = 1.65 + (r + 0.5) * ringStep;
      const curRowPts = [];
      for (let j = 0; j < N; j++) {
        const az = THREE.MathUtils.lerp(-azHalf, azHalf, (j + 0.5) / N);
        const p = evalForehead(rFloat, az, padBase + 0.5);
        curRowPts.push(p);
        pts.push({ p, col: new THREE.Color('#2bb5b0') });
        if (j > 0) edges.push(curRowPts[j - 1], p);
        if (prevRowPts[j]) edges.push(prevRowPts[j], p);
      }
      prevRowPts = curRowPts;
    }
    if (showShells) {
      const shellCount = rings[stripRows].round.shellMeta?.shellCount || 3;
      const shellEdgeR = 1.65 + stripRows * ringStep;
      for (let s = 0; s < shellCount; s++) {
        const azCenter = THREE.MathUtils.lerp(-azHalf * 0.72, azHalf * 0.72, shellCount > 1 ? s / (shellCount - 1) : 0.5);
        const anchor = evalForehead(shellEdgeR, azCenter, padBase + 0.5);
        pts.push({ p: anchor, col: new THREE.Color('#db3c89') });
        for (let k = 0; k < 5; k++) {
          const fanFrac = (k - 2) / 2;
          const pFan = evalForehead(shellEdgeR + (1.35 - Math.abs(fanFrac) * 0.35), azCenter + fanFrac * 0.16, padBase + 0.7);
          pts.push({ p: pFan, col: new THREE.Color(k === 0 || k === 4 ? '#8d64c2' : '#5d9be0') });
          edges.push(anchor, pFan);
        }
      }
    }
    const nodeGeo = new THREE.SphereGeometry(0.65, 8, 8);
    const nodeMesh = new THREE.InstancedMesh(nodeGeo, new THREE.MeshStandardMaterial({ roughness: 0.35 }), pts.length);
    const dm = new THREE.Matrix4();
    for (let i = 0; i < pts.length; i++) {
      dm.makeTranslation(pts[i].p.x, pts[i].p.y, pts[i].p.z);
      nodeMesh.setMatrixAt(i, dm);
      nodeMesh.setColorAt(i, pts[i].col);
    }
    nodeMesh.instanceMatrix.needsUpdate = true;
    if (nodeMesh.instanceColor) nodeMesh.instanceColor.needsUpdate = true;
    group.add(nodeMesh);

    const lArr = new Float32Array(edges.length * 3);
    for (let i = 0; i < edges.length; i++) {
      lArr[i * 3] = edges[i].x;
      lArr[i * 3 + 1] = edges[i].y;
      lArr[i * 3 + 2] = edges[i].z;
    }
    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.BufferAttribute(lArr, 3));
    group.add(new THREE.LineSegments(lGeo, new THREE.LineBasicMaterial({ color: '#63d2cb' })));
    return group;
  }

  // Smooth plush / inner backing surface covering rows 1..visStripRows + optional shell fringe
  const ringStep = 0.88;
  const shellCount = rings[stripRows]?.round.shellMeta?.shellCount || 3;
  const rowsSegs = visStripRows * 4 + (showShells ? 6 : 0);
  const colsSegs = 30;
  const positions = new Float32Array((rowsSegs + 1) * (colsSegs + 1) * 3);
  const uvs = new Float32Array((rowsSegs + 1) * (colsSegs + 1) * 2);
  const indices = [];

  for (let rv = 0; rv <= rowsSegs; rv++) {
    const vFrac = rv / Math.max(1, rowsSegs);
    for (let cv = 0; cv <= colsSegs; cv++) {
      const uFrac = cv / colsSegs;
      const az = THREE.MathUtils.lerp(-azHalf, azHalf, uFrac);
      const baseEnd = 1.65 + visStripRows * ringStep;
      let rFloat = THREE.MathUtils.lerp(1.65, baseEnd, vFrac);
      if (showShells) {
        const shellStartFrac = (visStripRows * 4) / rowsSegs;
        if (vFrac <= shellStartFrac) {
          rFloat = THREE.MathUtils.lerp(1.65, baseEnd, vFrac / Math.max(0.01, shellStartFrac));
        } else {
          const sLocal = (vFrac - shellStartFrac) / Math.max(0.01, 1 - shellStartFrac);
          const scallopArch = Math.abs(Math.sin(uFrac * shellCount * Math.PI));
          rFloat = baseEnd + sLocal * (0.25 + 1.15 * Math.pow(scallopArch, 0.72));
        }
      }
      const pad = viewMode === 'stitches' ? padBase * 0.55 : padBase + 0.55;
      const p = evalForehead(rFloat, az, pad);
      const idx = rv * (colsSegs + 1) + cv;
      positions[idx * 3] = p.x;
      positions[idx * 3 + 1] = p.y;
      positions[idx * 3 + 2] = p.z;
      uvs[idx * 2] = uFrac * 3;
      uvs[idx * 2 + 1] = vFrac * 2;
    }
  }
  for (let rv = 0; rv < rowsSegs; rv++) {
    for (let cv = 0; cv < colsSegs; cv++) {
      const a = rv * (colsSegs + 1) + cv;
      const b = a + 1;
      const c = (rv + 1) * (colsSegs + 1) + cv;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const surfGeo = new THREE.BufferGeometry();
  surfGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  surfGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  surfGeo.setIndex(indices);
  surfGeo.computeVertexNormals();

  if (viewMode === 'smooth') {
    const smoothMat = materials.getYarnMaterial(baseHex, isPartHighlighted);
    smoothMat.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(surfGeo, smoothMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
  }

  const coreMat = materials.getYarnMaterial(baseCol.clone().multiplyScalar(0.75).getStyle(), false);
  coreMat.side = THREE.DoubleSide;
  const backingMesh = new THREE.Mesh(surfGeo, coreMat);
  backingMesh.castShadow = true;
  group.add(backingMesh);

  // Yarn Stitches mode: place real sc stitch rows + fanned hdc/dc shell arches!
  const scItems = [];
  const hdcItems = [];
  const stitchBaseMat = materials.getYarnMaterial('#ffffff', false);

  const colorForRound = (rdNum) => {
    const col = baseCol.clone();
    if (isPartHighlighted && (highlightRoundNum === null || rdNum === highlightRoundNum)) {
      col.lerp(new THREE.Color('#fff5cc'), 0.42);
    } else if (highlightRoundNum !== null && isPartHighlighted && rdNum !== highlightRoundNum) {
      col.multiplyScalar(0.65);
    } else if (activeStepRoundNum !== null && rdNum === activeStepRoundNum) {
      col.lerp(new THREE.Color('#fff6cc'), 0.36);
    }
    return col;
  };

  for (let r = 0; r < visStripRows; r++) {
    const rd = rings[r].round;
    const N = rd.stitches.length;
    const rTop = 1.65 + r * ringStep;
    const rBot = 1.65 + (r + 1) * ringStep;
    const col = colorForRound(rd.roundNum);

    for (let j = 0; j < N; j++) {
      const az = THREE.MathUtils.lerp(-azHalf * 0.92, azHalf * 0.92, (j + 0.5) / N);
      const pTop = evalForehead(rTop, az, padBase);
      const pBot = evalForehead(rBot, az, padBase);
      const pLeft = evalForehead((rTop + rBot) * 0.5, az - 0.06, padBase);
      const pRight = evalForehead((rTop + rBot) * 0.5, az + 0.06, padBase);

      const yAxis = pBot.clone().sub(pTop);
      const stH = Math.max(dims.sc * 0.72, yAxis.length());
      yAxis.normalize();
      const zAxis = new THREE.Vector3(Math.sin(az) / host.sx, 0.38, Math.cos(az) / host.sz).normalize();
      zAxis.addScaledVector(yAxis, -zAxis.dot(yAxis)).normalize();
      const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
      const ringW = Math.max(dims.width * 0.88, (azHalf * 2 * 22) / N);

      const mat = new THREE.Matrix4().makeBasis(
        xAxis.multiplyScalar(ringW),
        yAxis.multiplyScalar(stH * 1.04),
        zAxis.multiplyScalar(dims.yarnRadius * 2.15)
      );
      mat.setPosition(pTop);
      scItems.push({ matrix: mat, color: col });
    }
  }

  if (showShells) {
    const rd = rings[stripRows].round;
    const col = colorForRound(rd.roundNum);
    const shellEdgeR = 1.65 + stripRows * ringStep;
    for (let s = 0; s < shellCount; s++) {
      const azCenter = THREE.MathUtils.lerp(-azHalf * 0.72, azHalf * 0.72, shellCount > 1 ? s / (shellCount - 1) : 0.5);
      const pAnchor = evalForehead(shellEdgeR, azCenter, padBase + 0.15);
      const fanAngles = [-0.15, -0.075, 0, 0.075, 0.15];
      const fanRadii = [0.95, 1.32, 1.48, 1.32, 0.95];
      for (let k = 0; k < fanAngles.length; k++) {
        const pTip = evalForehead(shellEdgeR + fanRadii[k], azCenter + fanAngles[k], padBase + 0.28);
        const yAxis = pTip.clone().sub(pAnchor);
        const stH = Math.max(dims.hdc * 0.78, yAxis.length());
        yAxis.normalize();
        const zAxis = new THREE.Vector3(Math.sin(azCenter + fanAngles[k]), 0.25, Math.cos(azCenter + fanAngles[k])).normalize();
        zAxis.addScaledVector(yAxis, -zAxis.dot(yAxis)).normalize();
        const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();

        const mat = new THREE.Matrix4().makeBasis(
          xAxis.multiplyScalar(dims.width * 0.78),
          yAxis.multiplyScalar(stH * 1.06),
          zAxis.multiplyScalar(dims.yarnRadius * 2.05)
        );
        mat.setPosition(pAnchor);
        hdcItems.push({ matrix: mat, color: col });
      }
    }
  }

  for (const [tplKey, list] of [['sc', scItems], ['hdc', hdcItems]]) {
    if (list.length === 0) continue;
    const mesh = new THREE.InstancedMesh(stitchTemplates[tplKey], stitchBaseMat, list.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    for (let i = 0; i < list.length; i++) {
      mesh.setMatrixAt(i, list[i].matrix);
      mesh.setColorAt(i, list[i].color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }

  return group;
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
    activeStepInstanceId = null,
    activeStepRoundNum = null,
    maxGlobalRound = Infinity,
    showEyes = true,
    showCatFace = true,
    showSprinkles = true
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
    const stepRoundForInst = (!highlightPartId && activeStepInstanceId === inst.instanceId)
      ? activeStepRoundNum
      : null;

    if (inst.part.isScallop) {
      partGroup.add(buildScallopTrimGroup(inst, viewMode, materials, overrideHex, isPartHighlighted || stepRoundForInst !== null));
    } else if (inst.part.role === 'hair') {
      partGroup.add(buildHairCopeteGroup(
        inst,
        partVisibleRounds,
        viewMode,
        materials,
        stitchTemplates,
        overrideHex,
        isPartHighlighted,
        highlightRoundNum,
        stepRoundForInst
      ));
    } else if (inst.profile.bilobed) {
      const bi = inst.profile.bilobed;
      const lobeVis = Math.min(bi.joinIdx, partVisibleRounds);
      const baseVis = Math.max(0, partVisibleRounds - bi.joinIdx);

      if (bi.orientation === 'bottom-up') {
        // Two mermaid tail fins at y = 0 (R1..R6), curving together and joining upward into R7..R26!
        if (lobeVis > 0) {
          for (const [sideX, lobeProf] of [
            [-bi.lobeOffsetX, bi.lobeProfileLeft || bi.lobeProfile],
            [bi.lobeOffsetX, bi.lobeProfileRight || bi.lobeProfile]
          ]) {
            const lobeGroup = new THREE.Group();
            lobeGroup.position.set(sideX, 0, 0);
            populateProfileVisuals(
              lobeGroup,
              lobeProf,
              'up',
              lobeVis,
              viewMode,
              materials,
              stitchTemplates,
              overrideHex,
              isPartHighlighted,
              highlightRoundNum,
              stepRoundForInst
            );
            partGroup.add(lobeGroup);
          }
        }

        if (baseVis > 0) {
          const baseGroup = new THREE.Group();
          baseGroup.position.set(0, Math.max(0, bi.lobeHeight - 0.8), 0);
          populateProfileVisuals(
            baseGroup,
            bi.baseProfile,
            'up',
            baseVis,
            viewMode,
            materials,
            stitchTemplates,
            overrideHex,
            isPartHighlighted,
            highlightRoundNum,
            stepRoundForInst
          );
          partGroup.add(baseGroup);
        }
      } else {
        // Two rounded wing lobes at y = baseHeight (R1..R4), joining seamlessly into R5 Union Round!
        if (lobeVis > 0) {
          for (const sideX of [-bi.lobeOffsetX, bi.lobeOffsetX]) {
            const lobeGroup = new THREE.Group();
            lobeGroup.position.set(sideX, bi.baseHeight - 0.5, 0);
            populateProfileVisuals(
              lobeGroup,
              bi.lobeProfile,
              'down',
              lobeVis,
              viewMode,
              materials,
              stitchTemplates,
              overrideHex,
              isPartHighlighted,
              highlightRoundNum,
              stepRoundForInst
            );
            partGroup.add(lobeGroup);
          }
        }

        // Joined base tapering from Union Round R5 down to flat seam R8 at local y = 0
        if (baseVis > 0) {
          populateProfileVisuals(
            partGroup,
            bi.baseProfile,
            'down',
            baseVis,
            viewMode,
            materials,
            stitchTemplates,
            overrideHex,
            isPartHighlighted,
            highlightRoundNum,
            stepRoundForInst
          );
        }
      }
    } else {
      populateProfileVisuals(
        partGroup,
        inst.profile,
        inst.direction,
        partVisibleRounds,
        viewMode,
        materials,
        stitchTemplates,
        overrideHex,
        isPartHighlighted,
        highlightRoundNum,
        stepRoundForInst
      );
    }

    root.add(partGroup);
    partControllers.push({ inst, group: partGroup });
  }

  // Add Safety Eyes, Cat Face & Sprinkles once head is mostly built (or visible in full/exploded)
  let headVisible = false;
  let headStartRound = 0;
  let headTotalRounds = 0;
  let cursor = 0;
  for (const inst of assembled.instances) {
    const rLen = inst.profile.rings.length;
    if (inst.part.role === 'head') {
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
      showSprinkles
    });
    if (exploded) {
      details.position.set(0, 22, 0);
    }
    root.add(details);
  }

  // Add crocheted flowers & stars from Assembly & Details once full model (or head/body) is built
  if (assembled.flowers && assembled.flowers.length > 0 && maxGlobalRound >= runningRoundCounter * 0.8) {
    root.add(buildFlowersGroup(assembled.flowers, materials, exploded));
  }
  if (assembled.stars && assembled.stars.length > 0 && maxGlobalRound >= runningRoundCounter * 0.8) {
    root.add(buildStarsGroup(assembled.stars, materials, exploded));
  }

  return { root, partControllers, totalRounds: runningRoundCounter };
}
