/**
 * Physics-inspired spring-relaxed 3D amigurumi solver and multi-part assembler.
 * Converts parsed crochet rounds into smooth 3D surface profiles and stitched spiral loops.
 */

export function getStitchDimensions(hookMm = 3.0) {
  const w = hookMm * 1.4; // e.g., 4.2 mm per sc width on a 3.0 mm hook
  const hSc = w * 1.12;   // stuffed amigurumi single crochet height (~4.7 mm)
  return {
    width: w,
    sc: hSc,
    inc: hSc,
    dec: hSc,
    hdc: hSc * 1.38,      // ~5.8 mm
    hdc_inc: hSc * 1.38,
    hdc_dec: hSc * 1.38,
    dc: hSc * 1.90,
    dc_inc: hSc * 1.90,
    dc_dec: hSc * 1.90,
    tr: hSc * 2.45,
    slst: hSc * 0.45,
    ch: hSc * 0.70,
    yarnRadius: Math.max(0.65, hookMm * 0.31) // yarn strand radius (~0.93 mm)
  };
}

function getRoundHeight(round, dims) {
  switch (round.primaryStitch) {
    case 'hdc': return dims.hdc;
    case 'dc': return dims.dc;
    case 'tr': return dims.tr;
    default: return dims.sc;
  }
}

/**
 * Determine whether a part is built bottom-up ('up') or top-down ('down').
 */
export function resolvePartDirection(part, allParts) {
  if (part.explicitDir) return part.explicitDir;
  if (part.role === 'base' || part.role === 'body') return 'up';
  if (part.role === 'head') {
    const firstCount = part.rounds[0]?.count || 6;
    const lastCount = part.rounds[part.rounds.length - 1]?.count || 6;
    const hasBase = allParts.some((p) => p.role === 'base' || p.role === 'body');
    // Built-in neck pinch near start (e.g. R1-5 body inside cupcake liner -> R6 neck -> R7+ head) -> bottom-up!
    const hasNeckPinch = part.rounds.length >= 8 && part.rounds.slice(2, 7).some((r, idx) => {
      const absIdx = idx + 2;
      return r.count <= 18 && part.rounds[absIdx - 1].count > r.count && (part.rounds[absIdx + 1]?.count || 0) > r.count;
    });
    if (hasNeckPinch) return 'up';
    // Pure top-down head starting at MR (6) and ending open (e.g. 18-30) to sew onto body/base
    if (hasBase && firstCount <= 8 && lastCount >= 18) return 'down';
    return 'up';
  }
  // Limbs & ears solve canonically tip-up (R1=tip at y=0, last round=opening)
  return 'up';
}

/**
 * Solve cylindrical profile rings [{ r, y, targetR, round }] for one part in canonical local coordinates
 * (R1 magic ring starts near y=0 and progresses along +Y).
 */
export function solvePartProfile(part, hookMm = 3.0) {
  const dims = getStitchDimensions(hookMm);
  const rounds = part.rounds;
  const M = rounds.length;
  if (M === 0) return { rings: [], dims, maxRadius: 0, height: 0 };

  // Detect if there is a flat bottom disc followed by an upward BLO wall turn (like a cupcake liner / basket)
  let bloTurnIdx = -1;
  for (let i = 2; i < M; i++) {
    if (rounds[i].loopMode === 'BLO' && rounds[i - 1].count >= 18 && rounds[i].count >= rounds[i - 1].count) {
      const strictlyGrowing = rounds.slice(1, i).every((rd, idx) => rd.count > rounds[idx].count);
      if (strictlyGrowing || part.role === 'base') {
        bloTurnIdx = i;
        break;
      }
    }
  }

  // Ideal radius for round k from stitch circumference: C = n * w
  const idealR = rounds.map((r) => (r.count * dims.width) / (2 * Math.PI));
  const stepL = rounds.map((r) => getRoundHeight(r, dims));

  const r = new Float64Array(M);
  const y = new Float64Array(M);
  const minR = dims.width * 0.28;

  // Initial geometric placement
  for (let i = 0; i < M; i++) {
    if (bloTurnIdx > 0 && i < bloTurnIdx) {
      // Flat bottom disc (subtle pillowing <= 0.8 mm)
      r[i] = Math.max(minR, idealR[i]);
      y[i] = i * 0.18;
      continue;
    }

    if (i === 0) {
      r[0] = Math.max(minR, idealR[0]);
      // Magic ring cone tip rise if R1 has fewer than ~6 stitches (e.g. ears R1=4)
      const tipSlack = Math.max(0.18 * stepL[0], Math.sqrt(Math.max(0.04, stepL[0] * stepL[0] - r[0] * r[0] * 0.45)));
      y[0] = tipSlack;
      continue;
    }

    const prevR = r[i - 1];
    const prevY = y[i - 1];
    const dR = idealR[i] - prevR;
    const L = stepL[i];

    if (bloTurnIdx > 0 && i >= bloTurnIdx) {
      // Cupcake wall turns 90 deg upward and flares outward like a pleated cupcake liner
      const flareStep = part.role === 'base' ? 0.14 : 0.08;
      const flare = (i - bloTurnIdx + 1) * dims.width * flareStep;
      r[i] = Math.max(minR, idealR[i] + flare);
      const actualDR = r[i] - prevR;
      y[i] = prevY + Math.sqrt(Math.max(0.25 * L * L, L * L - actualDR * actualDR));
    } else if (Math.abs(dR) < L * 0.92) {
      r[i] = Math.max(minR, idealR[i]);
      y[i] = prevY + Math.sqrt(Math.max(0.12 * L * L, L * L - dR * dR));
    } else {
      const sign = dR >= 0 ? 1 : -1;
      r[i] = Math.max(minR, prevR + sign * L * 0.86);
      y[i] = prevY + L * 0.50;
    }
  }

  // Iterative damped spring relaxation (meridian stitch length + circumference tension + plush bending)
  const iterations = 260;
  const dr = new Float64Array(M);
  const dy = new Float64Array(M);

  for (let iter = 0; iter < iterations; iter++) {
    dr.fill(0);
    dy.fill(0);

    // 1. Circumferential yarn tension pulling r[i] toward idealR[i]
    for (let i = 0; i < M; i++) {
      if (bloTurnIdx > 0 && i < bloTurnIdx) continue;
      let target = idealR[i];
      if (bloTurnIdx > 0 && i >= bloTurnIdx) {
        const flareStep = part.role === 'base' ? 0.13 : 0.07;
        target += (i - bloTurnIdx + 1) * dims.width * flareStep;
      }
      const kCirc = (i === M - 1 || i === 0) ? 0.38 : 0.30;
      dr[i] += (target - r[i]) * kCirc;
    }

    // 2. Meridian stitch-height spring connecting round i-1 and i
    for (let i = 1; i < M; i++) {
      if (bloTurnIdx > 0 && i < bloTurnIdx) continue;
      const dxR = r[i] - r[i - 1];
      const dxY = y[i] - y[i - 1];
      const dist = Math.hypot(dxR, dxY) || 1e-4;
      const targetL = stepL[i];
      const force = ((dist - targetL) / dist) * 0.42;

      if (!(bloTurnIdx > 0 && i === bloTurnIdx)) {
        dr[i - 1] += dxR * force * 0.5;
        dy[i - 1] += dxY * force * 0.5;
      }
      dr[i] -= dxR * force * 0.5;
      dy[i] -= dxY * force * 0.5;
    }

    // 3. Magic-ring tip spring from (0, 0) to ring 0
    if (!(bloTurnIdx > 0)) {
      const dist0 = Math.hypot(r[0], y[0]) || 1e-4;
      const f0 = ((dist0 - stepL[0]) / dist0) * 0.25;
      dr[0] -= r[0] * f0;
      dy[0] -= y[0] * f0;
    }

    // 4. Plush stuffing curvature / smoothing (disabled across BLO/FLO corners and strong pinches)
    for (let i = 1; i < M - 1; i++) {
      if (bloTurnIdx > 0 && i <= bloTurnIdx) continue;
      if (rounds[i].loopMode !== 'both' || rounds[i + 1].loopMode !== 'both') continue;

      // Detect strong intentional waist/pinch (like R6: 24 -> 16 -> 24) and keep bending gentle there
      const isPinch = (idealR[i] < idealR[i - 1] * 0.82 && idealR[i] < idealR[i + 1] * 0.82);
      const kBend = isPinch ? 0.03 : 0.14;

      const midR = 0.5 * (r[i - 1] + r[i + 1]);
      const midY = 0.5 * (y[i - 1] + y[i + 1]);
      dr[i] += (midR - r[i]) * kBend;
      dy[i] += (midY - y[i]) * kBend;

      // Slight outward plush fullness when counts stay round
      if (!isPinch && idealR[i] >= idealR[i - 1] && idealR[i] >= idealR[i + 1]) {
        dr[i] += dims.width * 0.018;
      }
    }

    // Integrate & enforce non-inversion
    for (let i = 0; i < M; i++) {
      if (bloTurnIdx > 0 && i < bloTurnIdx) continue;
      r[i] = Math.max(minR, r[i] + dr[i] * 0.35);
      y[i] = Math.max(0.1, y[i] + dy[i] * 0.35);

      if (i > 0) {
        const minStepY = (bloTurnIdx > 0 && i === bloTurnIdx) ? stepL[i] * 0.65 : stepL[i] * 0.18;
        if (y[i] < y[i - 1] + minStepY) {
          y[i] = y[i - 1] + minStepY;
        }
      }
    }
  }

  // Shift y so bottom of canonical part rests at y=0
  const yOffset = bloTurnIdx > 0 ? y[0] : 0;
  let maxRadius = 0;
  const rings = [];
  for (let i = 0; i < M; i++) {
    const yy = y[i] - yOffset;
    if (r[i] > maxRadius) maxRadius = r[i];
    rings.push({
      roundIndex: i,
      roundNum: rounds[i].roundNum,
      r: r[i],
      y: yy,
      targetR: idealR[i],
      round: rounds[i]
    });
  }

  const height = rings[M - 1].y;
  return {
    rings,
    dims,
    maxRadius,
    height,
    bloTurnIdx,
    isClosedEnd: rounds[M - 1].count <= 10
  };
}

/**
 * Compute world placement transforms (position + Euler rotation in radians) for all instances of parsed parts,
 * plus exact 3D eye, face, and sprinkle anchor positions.
 */
export function assemblePattern(parsed) {
  const hookMm = parsed.hookMm || 3.0;
  const eyeMm = parsed.eyeMm || 8.0;
  const solvedParts = parsed.parts.map((part) => {
    const profile = solvePartProfile(part, hookMm);
    const direction = resolvePartDirection(part, parsed.parts);
    return { part, profile, direction };
  });

  const baseEntry = solvedParts.find((e) => e.part.role === 'base' || e.part.role === 'body');
  const headEntry = solvedParts.find((e) => e.part.role === 'head') || (!baseEntry ? solvedParts[0] : null);
  const faceTarget = headEntry || baseEntry;

  // Determine vertical anchor coordinates
  const baseTopY = baseEntry ? baseEntry.profile.height : 0;
  const baseTopR = baseEntry ? baseEntry.profile.rings[baseEntry.profile.rings.length - 1].r : 18;
  const baseMaxR = baseEntry ? baseEntry.profile.maxRadius : 18;

  let headMinY = 0;
  let headMaxY = 0;
  let headWidestRing = null;
  let headCrownY = 0;
  let headNeckIdx = -1;

  if (faceTarget) {
    const rings = faceTarget.profile.rings;
    for (let i = 2; i < rings.length - 3; i++) {
      if (rings[i].r < rings[i - 1].r * 0.85 && rings[i].r < rings[i + 1].r * 0.85) {
        headNeckIdx = i;
        break;
      }
    }

    if (faceTarget === baseEntry) {
      headMinY = 0;
    } else if (faceTarget.direction === 'up' && headNeckIdx >= 0 && baseEntry) {
      // Bottom-up head with lower body core (R1-5) nestled inside cupcake liner & neck (R6) at rim!
      const neckY = rings[headNeckIdx].y;
      headMinY = Math.max(2.0, baseTopY - neckY - 1.2);
    } else {
      const seamEmbed = baseEntry ? Math.min(2.2, faceTarget.profile.dims.sc * 0.45) : 0;
      headMinY = Math.max(0, baseTopY - seamEmbed);
    }
    headMaxY = headMinY + faceTarget.profile.height;

    const searchStart = headNeckIdx >= 0 ? headNeckIdx + 1 : 0;
    let bestRing = rings[Math.floor((searchStart + rings.length - 1) * 0.5)];
    for (let i = searchStart; i < rings.length; i++) {
      if (!bestRing || rings[i].r >= bestRing.r) bestRing = rings[i];
    }
    headWidestRing = bestRing;
    headCrownY = faceTarget.direction === 'down'
      ? headMinY + (faceTarget.profile.height - (rings[searchStart] ? rings[searchStart].y : rings[2].y))
      : headMinY + (rings[Math.max(searchStart, rings.length - 4)]?.y || faceTarget.profile.height * 0.85);
  }

  const instances = [];

  for (const entry of solvedParts) {
    const { part, profile, direction } = entry;
    const count = part.multiplier || 1;

    if (entry === baseEntry) {
      instances.push({
        instanceId: `${part.id}_0`,
        displayName: part.name,
        part,
        profile,
        direction,
        side: 'center',
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        explodedOffset: [0, -18, 0]
      });
      continue;
    }

    if (entry === headEntry) {
      instances.push({
        instanceId: `${part.id}_0`,
        displayName: part.name,
        part,
        profile,
        direction,
        side: 'center',
        position: [0, headMinY, 0],
        rotation: [0, 0, 0],
        explodedOffset: [0, 22, 0]
      });
      continue;
    }

    // Symmetrical paired parts (Ears, Arms, Legs) or single generic parts.
    // Note: in `direction: 'down'`, local y=0 is the OPEN end (last round) and local y=height is R1 (tip)!
    // That makes attaching limbs/ears by their open seam effortless.
    for (let i = 0; i < count; i++) {
      const sideSign = count === 2 ? (i === 0 ? -1 : 1) : (i % 2 === 0 ? -1 : 1);
      const sideLabel = count === 2 ? (i === 0 ? 'Left' : 'Right') : `#${i + 1}`;
      const instanceName = count > 1 ? `${part.name} (${sideLabel})` : part.name;

      let partDir = direction;
      let position = [0, 0, 0];
      let rotation = [0, 0, 0];
      let explodedOffset = [sideSign * 26, 0, 0];

      if (part.role === 'ear') {
        partDir = 'down'; // open base (R3) at local y=0, tip (R1) at local y=+height pointing up!
        let attachR = 15.0;
        let attachY = headMaxY - 6.0;
        if (headEntry) {
          const hRings = headEntry.profile.rings;
          if (headEntry.direction === 'up') {
            const crownIdx = Math.max(0, hRings.length - 4);
            const crownRing = hRings[crownIdx];
            attachR = Math.max(12.5, crownRing.r * 0.94);
            attachY = headMinY + crownRing.y - 0.5;
          } else {
            const crownIdx = Math.min(hRings.length - 1, 3);
            const crownRing = hRings[crownIdx];
            attachR = Math.max(12.5, crownRing.r * 0.92);
            attachY = headMinY + (headEntry.profile.height - crownRing.y) - 0.5;
          }
        }
        position = [sideSign * attachR, attachY, 1.5];
        rotation = [0.06, 0, -sideSign * 0.42];
        explodedOffset = [sideSign * 22, 34, 0];
      } else if (part.role === 'arm') {
        partDir = 'down'; // open cuff at local y=0 anchored to body, closed tip at +height!
        const singleMain = (!headEntry && baseEntry) ? baseEntry : (!baseEntry && headEntry) ? headEntry : null;
        if (singleMain) {
          // Single-body chubby plush (like Buzz egg): stubby forward-angled chest arms
          const mainH = singleMain.profile.height;
          const chestY = mainH * 0.34;
          const chestRing = singleMain.profile.rings.reduce((best, cur) => {
            const cy = singleMain.direction === 'down' ? mainH - cur.y : cur.y;
            const by = singleMain.direction === 'down' ? mainH - best.y : best.y;
            return Math.abs(cy - chestY) < Math.abs(by - chestY) ? cur : best;
          }, singleMain.profile.rings[0]);
          const rChest = chestRing.r;
          const armAngle = 0.56;
          position = [sideSign * Math.sin(armAngle) * (rChest - 1.2), chestY, Math.cos(armAngle) * (rChest - 1.2)];
          rotation = [Math.PI / 2 - 0.12, sideSign * 0.45, 0];
          explodedOffset = [sideSign * 24, 0, 18];
        } else {
          const seamY = baseEntry ? baseTopY - 2.5 : headMinY + 4;
          const anchorR = (baseEntry ? baseTopR : 18) - 1.2;
          position = [sideSign * anchorR, seamY, 4.5];
          rotation = [0.22, 0, -sideSign * 2.05];
          explodedOffset = [sideSign * 30, 6, 4];
        }
      } else if (part.role === 'leg') {
        partDir = 'down'; // open base (R4) at local y=0 anchored to cupcake base, closed toe (R1) at +height pointing forward!
        const rBase = baseEntry ? (baseEntry.profile.rings[Math.min(5, baseEntry.profile.rings.length - 1)]?.r || 20) : 18;
        const legRadius = profile.maxRadius;
        position = [sideSign * (rBase * 0.56), legRadius + 0.6, rBase * 0.72];
        rotation = [Math.PI / 2 - 0.05, sideSign * 0.35, 0];
        explodedOffset = [sideSign * 22, -10, 26];
      } else {
        const spreadIdx = instances.length;
        position = [sideSign * (28 + spreadIdx * 8), 0, 0];
        rotation = [0, 0, 0];
        explodedOffset = [sideSign * 32, 0, 0];
      }

      instances.push({
        instanceId: `${part.id}_${i}`,
        displayName: instanceName,
        part,
        profile,
        direction: partDir,
        side: sideLabel.toLowerCase(),
        position,
        rotation,
        explodedOffset
      });
    }
  }

  // Compute Safety Eye & Face placements on the head (or single-body plush)
  let face = null;
  if (faceTarget) {
    const rings = faceTarget.profile.rings;
    const mainStartIdx = headNeckIdx >= 0 ? headNeckIdx + 1 : 0;

    // If the body/head has an explicit front colorwork face window (e.g. Purple hood + Peach face), center eyes inside it!
    const colorWindowIndices = [];
    for (let i = 0; i < rings.length; i++) {
      if (rings[i].round.stitchColors && new Set(rings[i].round.stitchColors.map((c) => c.name)).size >= 2) {
        colorWindowIndices.push(i);
      }
    }

    let eyeRing = headWidestRing || rings[Math.min(rings.length - 2, Math.floor((mainStartIdx + rings.length - 1) * 0.52))];
    if (colorWindowIndices.length > 0) {
      const midIdx = colorWindowIndices[Math.floor(colorWindowIndices.length * 0.42)];
      eyeRing = rings[midIdx] || eyeRing;
    }

    const eyeWorldY = faceTarget.direction === 'down'
      ? headMinY + (faceTarget.profile.height - eyeRing.y)
      : headMinY + eyeRing.y;
    const eyeRingR = eyeRing.r;
    const eyeAngle = colorWindowIndices.length > 0 ? 0.34 : 0.36;

    const surfaceR = eyeRingR + dimsRadiusHint(hookMm) * 0.65;
    const eyeL = [
      -Math.sin(eyeAngle) * surfaceR,
      eyeWorldY,
      Math.cos(eyeAngle) * surfaceR
    ];
    const eyeR = [
      Math.sin(eyeAngle) * surfaceR,
      eyeWorldY,
      Math.cos(eyeAngle) * surfaceR
    ];

    const mouthY = eyeWorldY - 4.2;
    const mouthRing = rings.reduce((best, cur) => {
      const curY = faceTarget.direction === 'down' ? headMinY + (faceTarget.profile.height - cur.y) : headMinY + cur.y;
      const bestY = faceTarget.direction === 'down' ? headMinY + (faceTarget.profile.height - best.y) : headMinY + best.y;
      return Math.abs(curY - mouthY) < Math.abs(bestY - mouthY) ? cur : best;
    }, eyeRing);

    const chestY = headMinY + faceTarget.profile.height * 0.32;
    const chestRing = rings.reduce((best, cur) => {
      const curY = faceTarget.direction === 'down' ? headMinY + (faceTarget.profile.height - cur.y) : headMinY + cur.y;
      const bestY = faceTarget.direction === 'down' ? headMinY + (faceTarget.profile.height - best.y) : headMinY + best.y;
      return Math.abs(curY - chestY) < Math.abs(bestY - chestY) ? cur : best;
    }, eyeRing);

    face = {
      eyeMm,
      eyeL,
      eyeR,
      eyeAngle,
      eyeWorldY,
      eyeRingR,
      nosePos: [0, mouthY + 1.5, mouthRing.r + dimsRadiusHint(hookMm) * 1.15],
      mouthPos: [0, mouthY - 0.7, mouthRing.r + dimsRadiusHint(hookMm) * 1.15],
      cheekL: [-Math.sin(eyeAngle + 0.22) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.92), mouthY - 0.2, Math.cos(eyeAngle + 0.22) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.92)],
      cheekR: [Math.sin(eyeAngle + 0.22) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.92), mouthY - 0.2, Math.cos(eyeAngle + 0.22) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.92)],
      chestButtons: {
        left: [-4.8, chestY, chestRing.r + dimsRadiusHint(hookMm) * 1.15],
        right: [4.8, chestY, chestRing.r + dimsRadiusHint(hookMm) * 1.15]
      },
      headBounds: {
        minY: headMinY,
        maxY: headMaxY,
        crownY: headCrownY,
        neckIdx: headNeckIdx,
        rings,
        direction: faceTarget.direction,
        height: faceTarget.profile.height,
        maxR: headWidestRing ? headWidestRing.r : eyeRingR,
        targetPartId: faceTarget.part.id,
        targetRole: faceTarget.part.role
      }
    };
  }

  // Compute overall physical model dimensions (in mm)
  let maxTopY = 0;
  let maxHalfW = 0;
  for (const inst of instances) {
    const isMainStack = inst.part.role === 'base' || inst.part.role === 'body' || inst.part.role === 'head';
    const h = inst.position[1] + (isMainStack ? inst.profile.height : inst.part.role === 'ear' ? inst.profile.height * 0.95 : inst.profile.maxRadius);
    if (h > maxTopY) maxTopY = h;
    const spanX = Math.abs(inst.position[0]) + (inst.part.role === 'arm' ? inst.profile.height : inst.profile.maxRadius);
    if (spanX > maxHalfW) maxHalfW = spanX;
  }

  return {
    hookMm,
    eyeMm,
    instances,
    face,
    dimensionsMm: {
      height: Math.round(maxTopY * 10) / 10,
      width: Math.round(maxHalfW * 20) / 10
    }
  };
}

function dimsRadiusHint(hookMm) {
  return Math.max(0.65, hookMm * 0.31);
}
