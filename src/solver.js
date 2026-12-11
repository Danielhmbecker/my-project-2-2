/**
 * Physics-inspired spring-relaxed 3D amigurumi solver and multi-part assembler.
 * Converts parsed crochet rounds into smooth 3D surface profiles and stitched spiral loops.
 */

export function getStitchDimensions(hookMm = 3.0) {
  const w = hookMm * 1.4; // e.g., 4.2 mm per sc width on a 3.0 mm hook
  const hSc = w * 0.90;   // tight amigurumi single crochet height (~3.78 mm)
  return {
    width: w,
    sc: hSc,
    inc: hSc,
    dec: hSc,
    hdc: hSc * 1.38,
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
    // Top-down head starts from small MR (e.g. 6) and ends open (e.g. 30) to attach onto base/body
    if (hasBase && firstCount <= 8 && lastCount >= 18) return 'down';
    return 'up';
  }
  // Limbs & ears solve canonically tip-up (R1=tip at y=0, last round=opening)
  return 'up';
}

/**
 * Solve cylindrical profile rings [{ r, y, targetR, round }] for one part in canonical local coordinates
 * (R1 magic ring starts near y=0 and progresses along +Y).
 * Uses Position-Based Dynamics (PBD) meridian stitch projection + internal fiberfill stuffing pressure.
 */
export function solvePartProfile(part, hookMm = 3.0, stuffing = 0.85) {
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
  const maxRoundCount = Math.max(...rounds.map((rd) => rd.count));
  const lastCount = rounds[M - 1].count;
  const hasEndDec = rounds[M - 1].stitches?.some((s) => s.includes('dec'));
  const isClosedEnd = M >= 3 && lastCount <= 10 && (lastCount < maxRoundCount || hasEndDec);

  const isTubularLimb = (part.role === 'limb' || part.role === 'tail' || part.role === 'arm' || part.role === 'leg') && maxRoundCount <= 14;
  const isCupcakeWall = bloTurnIdx > 0 && part.role === 'base';

  // Calibrate internal fiberfill pressure by part role
  const localStuffing = isCupcakeWall
    ? 0.05 * stuffing
    : bloTurnIdx > 0
      ? 0.65 * stuffing
      : part.role === 'hood'
        ? 0.50 * stuffing
        : (M <= 4 && !isClosedEnd)
          ? 0.12 * stuffing
          : isTubularLimb
            ? 0.32 * stuffing
            : stuffing;

  // Detect intentional waist/pinch rounds (e.g. R6=16 between 24 and 24)
  const isPinch = rounds.map((rd, i) =>
    i > 0 && i < M - 1 && rd.count < rounds[i - 1].count * 0.82 && rd.count < rounds[i + 1].count * 0.82
  );

  const r = new Float64Array(M);
  const y = new Float64Array(M);
  const minR = dims.width * 0.28;

  let yBot = 0;
  for (let i = 0; i < M; i++) {
    if (bloTurnIdx > 0 && i < bloTurnIdx) {
      r[i] = Math.max(minR, idealR[i]);
      y[i] = i * 0.16;
    } else if (i === 0) {
      r[0] = Math.max(minR, idealR[0]);
      y[0] = stepL[0] * 0.45;
    } else if (bloTurnIdx > 0 && i >= bloTurnIdx) {
      const flare = isCupcakeWall ? (i - bloTurnIdx + 1) * dims.width * 0.08 : 0;
      r[i] = Math.max(minR, idealR[i] + flare);
      const dR = r[i] - r[i - 1];
      y[i] = y[i - 1] + Math.sqrt(Math.max(0.25 * stepL[i] * stepL[i], stepL[i] * stepL[i] - dR * dR));
    } else {
      r[i] = Math.max(minR, idealR[i]);
      y[i] = y[i - 1] + stepL[i] * 0.72;
    }
  }
  let yTop = y[M - 1] + (isClosedEnd && bloTurnIdx < 0 ? stepL[M - 1] * 0.45 : 0);

  // Iterative PBD + Stuffing Pressure solver
  const iterations = 260;
  for (let iter = 0; iter < iterations; iter++) {
    // 1. Outward internal fiberfill stuffing pressure along local surface normal
    const pressure = localStuffing * 0.085 * dims.width;
    for (let i = 0; i < M; i++) {
      if (bloTurnIdx > 0 && i <= bloTurnIdx) continue;
      if (isPinch[i]) continue;

      const prevR = i === 0 ? 0 : r[i - 1];
      const prevY = i === 0 ? yBot : y[i - 1];
      const nextR = i === M - 1 ? (isClosedEnd ? 0 : r[i]) : r[i + 1];
      const nextY = i === M - 1 ? (isClosedEnd ? yTop : y[i] + stepL[i]) : y[i + 1];

      const tR = nextR - prevR;
      const tY = nextY - prevY;
      const tLen = Math.hypot(tR, tY) || 1e-4;
      r[i] += (tY / tLen) * pressure;
      y[i] += (-tR / tLen) * pressure * 0.55;
    }
    if (bloTurnIdx < 0 && !isTubularLimb) {
      yBot -= pressure * 0.08;
      if (isClosedEnd) yTop += pressure * 0.08;
    }

    // 2. Nonlinear yarn hoop tension (yields gently up to +13% radial stretch when stuffed, locks tight beyond)
    for (let i = 0; i < M; i++) {
      if (bloTurnIdx > 0 && i < bloTurnIdx) continue;
      let target = idealR[i];
      if (bloTurnIdx > 0 && i >= bloTurnIdx && isCupcakeWall) {
        target += (i - bloTurnIdx + 1) * dims.width * 0.08;
      }
      const maxStretch = target * (isPinch[i] ? 1.02 : (1 + 0.13 * localStuffing));
      if (r[i] > maxStretch) {
        r[i] = r[i] * 0.35 + maxStretch * 0.65;
      } else if (r[i] < target) {
        r[i] = r[i] * 0.65 + target * 0.35;
      } else {
        const holdK = isPinch[i] ? 0.50 : (0.16 - 0.09 * localStuffing);
        r[i] = r[i] * (1 - holdK) + target * holdK;
      }
      r[i] = Math.max(minR, r[i]);
    }

    // 3. Meridian stitch height projection with multi-pass convergence (preserving true row heights L_k)
    const capSlack = 1 + 0.06 * localStuffing;
    for (let pass = 0; pass < 4; pass++) {
      if (!(bloTurnIdx > 0)) {
        const dR = r[0];
        const dY = y[0] - yBot;
        const dist = Math.hypot(dR, dY) || 1e-4;
        const goal = Math.max(stepL[0] * 0.85, Math.min(stepL[0] * capSlack, dist));
        const diff = (dist - goal) / dist;
        r[0] -= dR * diff * 0.45;
        y[0] -= dY * diff * 0.45;
        yBot += dY * diff * 0.45;
      }
      for (let i = 1; i < M; i++) {
        if (bloTurnIdx > 0 && i < bloTurnIdx) continue;
        const dR = r[i] - r[i - 1];
        const dY = y[i] - y[i - 1];
        const dist = Math.hypot(dR, dY) || 1e-4;
        const goal = Math.max(stepL[i] * 0.85, Math.min(stepL[i] * capSlack, dist));
        const diff = (dist - goal) / dist;
        if (!(bloTurnIdx > 0 && i === bloTurnIdx)) {
          r[i - 1] += dR * diff * 0.45;
          y[i - 1] += dY * diff * 0.45;
        }
        r[i] -= dR * diff * 0.45;
        y[i] -= dY * diff * 0.45;
      }
      if (isClosedEnd && bloTurnIdx < 0) {
        const dR = -r[M - 1];
        const dY = yTop - y[M - 1];
        const dist = Math.hypot(dR, dY) || 1e-4;
        const goal = Math.max(stepL[M - 1] * 0.85, Math.min(stepL[M - 1] * capSlack, dist));
        const diff = (dist - goal) / dist;
        r[M - 1] += dR * diff * 0.45;
        y[M - 1] += dY * diff * 0.45;
        yTop -= dY * diff * 0.45;
      }
    }

    // 4. Smooth bending energy (disabled across BLO turns and intentional pinches)
    for (let i = 1; i < M - 1; i++) {
      if (bloTurnIdx > 0 && i <= bloTurnIdx) continue;
      if (rounds[i].loopMode !== 'both' || rounds[i + 1].loopMode !== 'both') continue;
      const kBend = isPinch[i] ? 0.02 : (0.06 + 0.09 * localStuffing);
      r[i] = r[i] * (1 - kBend) + 0.5 * (r[i - 1] + r[i + 1]) * kBend;
      y[i] = y[i] * (1 - kBend) + 0.5 * (y[i - 1] + y[i + 1]) * kBend;
    }

    // Enforce non-inversion along build axis
    for (let i = 0; i < M; i++) {
      if (bloTurnIdx > 0 && i < bloTurnIdx) continue;
      r[i] = Math.max(minR, r[i]);
      if (i > 0) {
        const minStepY = (bloTurnIdx > 0 && i === bloTurnIdx) ? stepL[i] * 0.65 : stepL[i] * 0.14;
        if (y[i] < y[i - 1] + minStepY) {
          y[i] = y[i - 1] + minStepY;
        }
      }
    }
    if (bloTurnIdx < 0 && y[0] < yBot + 0.15) y[0] = yBot + 0.15;
    if (isClosedEnd && bloTurnIdx < 0 && yTop < y[M - 1] + 0.15) yTop = y[M - 1] + 0.15;
  }

  // Shift y so canonical bottom rests cleanly at y=0
  const shiftY = bloTurnIdx > 0 ? -y[0] : -yBot;
  let maxRadius = 0;
  const rings = [];
  for (let i = 0; i < M; i++) {
    const yy = y[i] + shiftY;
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

  const height = (isClosedEnd && bloTurnIdx < 0 ? yTop : y[M - 1]) + shiftY;
  return {
    rings,
    dims,
    maxRadius,
    height,
    bloTurnIdx,
    isClosedEnd
  };
}

/**
 * Compute world placement transforms (position + Euler rotation in radians) for all instances of parsed parts,
 * plus exact 3D eye, face, and sprinkle anchor positions.
 */
export function assemblePattern(parsed, stuffing = 0.85) {
  const hookMm = parsed.hookMm || 3.0;
  const eyeMm = parsed.eyeMm || 8.0;
  const solvedParts = parsed.parts.map((part) => {
    const profile = solvePartProfile(part, hookMm, stuffing);
    const direction = resolvePartDirection(part, parsed.parts);
    return { part, profile, direction };
  });

  const baseEntry = solvedParts.find((e) => e.part.role === 'base' || e.part.role === 'body');
  const headEntry = solvedParts.find((e) => e.part.role === 'head') || (!baseEntry ? solvedParts[0] : null);

  // Determine vertical anchor coordinates
  const baseTopY = baseEntry ? baseEntry.profile.height : 0;
  const baseTopR = baseEntry ? baseEntry.profile.rings[baseEntry.profile.rings.length - 1].r : 18;

  let headMinY = 0;
  let headMaxY = 0;
  let headWidestRing = null;
  let headCrownY = 0;

  if (headEntry) {
    const seamEmbed = baseEntry ? Math.min(2.2, headEntry.profile.dims.sc * 0.45) : 0;
    headMinY = Math.max(0, baseTopY - seamEmbed);
    headMaxY = headMinY + headEntry.profile.height;

    // Locate widest ring on main head (skipping top frosting puff if there is a pinch below it!)
    const rings = headEntry.profile.rings;
    let searchStart = 0;
    for (let i = 2; i < rings.length - 3; i++) {
      if (rings[i].r < rings[i - 1].r * 0.85 && rings[i].r < rings[i + 1].r * 0.85) {
        searchStart = i + 1; // start after top frosting pinch!
        break;
      }
    }
    let bestRing = rings[Math.floor(rings.length * 0.65)];
    for (let i = searchStart; i < rings.length; i++) {
      if (!bestRing || rings[i].r >= bestRing.r) bestRing = rings[i];
    }
    headWidestRing = bestRing;
    headCrownY = headEntry.direction === 'down'
      ? headMinY + (headEntry.profile.height - (rings[searchStart] ? rings[searchStart].y : rings[2].y))
      : headMinY + (rings[Math.floor(rings.length * 0.78)]?.y || headEntry.profile.height * 0.8);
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
        const refRing = headEntry?.profile.rings[7] || headWidestRing;
        const attachR = (refRing ? refRing.r : 20) * 0.84;
        const attachY = headEntry
          ? (headEntry.direction === 'down'
            ? headMinY + (headEntry.profile.height - (headEntry.profile.rings[7]?.y || headEntry.profile.height * 0.48))
            : headMaxY - 8)
          : baseTopY + 35;

        position = [sideSign * attachR, attachY + 0.5, 1.2];
        rotation = [0.08, 0, -sideSign * 0.44];
        explodedOffset = [sideSign * 22, 34, 0];
      } else if (part.role === 'arm') {
        partDir = 'down'; // open cuff (R5) at local y=0 anchored to shoulder, closed tip (R1) at +height extending outward!
        const seamY = baseEntry ? baseTopY - 1.5 : headMinY + 4;
        const anchorR = (baseEntry ? baseTopR : 18) - 2.2;
        position = [sideSign * anchorR, seamY, 4.0];
        rotation = [0.22, 0, -sideSign * 2.05];
        explodedOffset = [sideSign * 30, 6, 4];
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

  // Compute Safety Eye & Face placements on the head
  let face = null;
  if (headEntry) {
    const rings = headEntry.profile.rings;
    // Find start of main head dome (skip top frosting swirl if pinched)
    let mainStartIdx = 0;
    for (let i = 2; i < rings.length - 3; i++) {
      if (rings[i].r < rings[i - 1].r * 0.85 && rings[i].r < rings[i + 1].r * 0.85) {
        mainStartIdx = i + 1;
        break;
      }
    }
    const eyeRingIdx = Math.min(rings.length - 2, Math.max(mainStartIdx + 3, Math.floor((mainStartIdx + rings.length - 1) * 0.52)));
    const eyeRing = rings[eyeRingIdx] || headWidestRing || rings[Math.floor(rings.length * 0.7)];
    const eyeWorldY = headEntry.direction === 'down'
      ? headMinY + (headEntry.profile.height - eyeRing.y)
      : headMinY + eyeRing.y;
    const eyeRingR = eyeRing.r;
    const eyeAngle = 0.37; // ~21 degrees each side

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

    // Nose/mouth comfortably below eyes
    const mouthY = eyeWorldY - 4.4;
    const mouthRing = rings.reduce((best, cur) => {
      const curY = headEntry.direction === 'down' ? headMinY + (headEntry.profile.height - cur.y) : headMinY + cur.y;
      const bestY = headEntry.direction === 'down' ? headMinY + (headEntry.profile.height - best.y) : headMinY + best.y;
      return Math.abs(curY - mouthY) < Math.abs(bestY - mouthY) ? cur : best;
    }, eyeRing);

    face = {
      eyeMm,
      eyeL,
      eyeR,
      eyeAngle,
      nosePos: [0, mouthY + 1.4, mouthRing.r + dimsRadiusHint(hookMm) * 1.15],
      mouthPos: [0, mouthY - 0.8, mouthRing.r + dimsRadiusHint(hookMm) * 1.15],
      cheekL: [-Math.sin(eyeAngle + 0.20) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.90), mouthY - 0.4, Math.cos(eyeAngle + 0.20) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.90)],
      cheekR: [Math.sin(eyeAngle + 0.20) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.90), mouthY - 0.4, Math.cos(eyeAngle + 0.20) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.90)],
      headBounds: {
        minY: headMinY,
        maxY: headMaxY,
        crownY: headCrownY,
        rings,
        direction: headEntry.direction,
        height: headEntry.profile.height,
        maxR: headWidestRing ? headWidestRing.r : eyeRingR
      }
    };
  }

  // Compute overall physical model dimensions (in mm)
  let maxTopY = 0;
  let maxHalfW = 0;
  for (const inst of instances) {
    const h = inst.position[1] + (inst.part.role === 'ear' ? inst.profile.height * 0.95 : inst.part.role === 'head' ? inst.profile.height : inst.profile.height * 0.5);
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
