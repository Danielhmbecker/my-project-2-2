/**
 * Physics-inspired spring-relaxed 3D amigurumi solver and multi-part assembler.
 * Converts parsed crochet rounds into smooth 3D surface profiles and stitched spiral loops.
 */

export function getStitchDimensions(hookMm = 3.0) {
  const w = hookMm * 1.4; // e.g., 4.2 mm per sc width on a 3.0 mm hook
  const hSc = w * 1.00;   // tight amigurumi single crochet height (~4.2 mm)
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
 * Internal core ring solver for a contiguous list of crochet rounds.
 */
function solveRingsCore(rounds, role, hookMm, stuffing, opts = {}) {
  const dims = getStitchDimensions(hookMm);
  const M = rounds.length;
  if (M === 0) return { rings: [], dims, maxRadius: 0, height: 0, bloTurnIdx: -1, isClosedEnd: false, isOpenStart: false };

  const isCord = Boolean(opts.isCord);
  const isOpenStart = opts.isOpenStart ?? (
    !rounds[0].isMR && (opts.isUnionStart || opts.attachRef != null || rounds[0].loopMode === 'FLO' || role === 'skirt' || role === 'trim')
  );

  // Detect if there is a flat bottom disc followed by an upward BLO wall turn (like a cupcake liner / basket)
  let bloTurnIdx = -1;
  if (!isOpenStart) {
    for (let i = 2; i < M; i++) {
      if (rounds[i].loopMode === 'BLO' && rounds[i - 1].count >= 18 && rounds[i].count >= rounds[i - 1].count) {
        const strictlyGrowing = rounds.slice(1, i).every((rd, idx) => rd.count > rounds[idx].count);
        if (strictlyGrowing || role === 'base') {
          bloTurnIdx = i;
          break;
        }
      }
    }
  }

  // Ideal radius for round k from stitch circumference: C = n * w
  const idealR = rounds.map((rd) => {
    const rawR = (rd.count * dims.width) / (2 * Math.PI);
    if (isCord) return Math.max(dims.yarnRadius * 1.45, rawR * 0.88);
    return rawR;
  });
  const stepL = rounds.map((rd) => {
    if (isCord) return dims.sc * 0.82;
    return getRoundHeight(rd, dims);
  });
  const maxRoundCount = Math.max(...rounds.map((rd) => rd.count));
  const lastCount = rounds[M - 1].count;
  const hasEndDec = rounds[M - 1].stitches?.some((s) => s.includes('dec'));
  const isClosedEnd = opts.forceOpenEnd
    ? false
    : (M >= 3 && lastCount <= 10 && (lastCount < maxRoundCount || hasEndDec));

  const isTubularLimb = isCord || ((role === 'limb' || role === 'tail' || role === 'arm' || role === 'leg' || role === 'antenna') && maxRoundCount <= 14);
  const isCupcakeWall = bloTurnIdx > 0 && role === 'base';

  // Calibrate internal fiberfill pressure by part role
  const localStuffing = isCupcakeWall
    ? 0.05 * stuffing
    : isCord
      ? 0.08 * stuffing
      : (role === 'skirt' || role === 'trim')
        ? 0.06 * stuffing
        : role === 'wing'
          ? 0.24 * stuffing
          : bloTurnIdx > 0
            ? 0.65 * stuffing
            : role === 'hood'
              ? 0.75 * stuffing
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
      y[0] = isOpenStart ? 0 : stepL[0] * 0.45;
    } else if (bloTurnIdx > 0 && i >= bloTurnIdx) {
      const flare = isCupcakeWall ? (i - bloTurnIdx + 1) * dims.width * 0.08 : 0;
      r[i] = Math.max(minR, idealR[i] + flare);
      const dR = r[i] - r[i - 1];
      y[i] = y[i - 1] + Math.sqrt(Math.max(0.25 * stepL[i] * stepL[i], stepL[i] * stepL[i] - dR * dR));
    } else {
      r[i] = Math.max(minR, idealR[i]);
      y[i] = y[i - 1] + stepL[i] * 0.78;
    }
  }
  let yTop = y[M - 1] + (isClosedEnd && bloTurnIdx < 0 ? stepL[M - 1] * 0.45 : 0);

  // Single-round open ring (e.g. scalloped trim): return directly without iterative collapse
  if (M === 1 && isOpenStart) {
    return {
      rings: [{
        roundIndex: 0,
        roundNum: rounds[0].roundNum,
        r: r[0],
        y: 0,
        targetR: idealR[0],
        round: rounds[0]
      }],
      dims,
      maxRadius: r[0],
      height: stepL[0],
      bloTurnIdx: -1,
      isClosedEnd: false,
      isOpenStart: true
    };
  }

  // Iterative PBD + Stuffing Pressure solver
  const iterations = 260;
  for (let iter = 0; iter < iterations; iter++) {
    // 1. Outward internal fiberfill stuffing pressure along local surface normal
    const pressure = localStuffing * 0.085 * dims.width;
    for (let i = 0; i < M; i++) {
      if (bloTurnIdx > 0 && i <= bloTurnIdx) continue;
      if (isPinch[i]) continue;

      const prevR = i === 0 ? (isOpenStart ? r[0] : 0) : r[i - 1];
      const prevY = i === 0 ? (isOpenStart ? y[0] - stepL[0] : yBot) : y[i - 1];
      const nextR = i === M - 1 ? (isClosedEnd ? 0 : r[i]) : r[i + 1];
      const nextY = i === M - 1 ? (isClosedEnd ? yTop : y[i] + stepL[i]) : y[i + 1];

      const tR = nextR - prevR;
      const tY = nextY - prevY;
      const tLen = Math.hypot(tR, tY) || 1e-4;
      r[i] += (tY / tLen) * pressure;
      y[i] += (-tR / tLen) * pressure * 0.55;
    }
    if (bloTurnIdx < 0 && !isTubularLimb && !isOpenStart) {
      yBot -= pressure * 0.08;
      if (isClosedEnd) yTop += pressure * 0.08;
    }

    // 2. Nonlinear yarn hoop tension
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

    // 3. Meridian stitch height projection with multi-pass convergence
    const capSlack = role === 'hood' ? (1 + 0.12 * localStuffing) : (1 + 0.06 * localStuffing);
    for (let pass = 0; pass < 4; pass++) {
      if (!(bloTurnIdx > 0) && !isOpenStart) {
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
    if (bloTurnIdx < 0 && !isOpenStart && y[0] < yBot + 0.15) y[0] = yBot + 0.15;
    if (isClosedEnd && bloTurnIdx < 0 && yTop < y[M - 1] + 0.15) yTop = y[M - 1] + 0.15;
  }

  // Shift y so canonical bottom rests cleanly at y=0
  const shiftY = (bloTurnIdx > 0 || isOpenStart) ? -y[0] : -yBot;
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
    isClosedEnd,
    isOpenStart
  };
}

/**
 * Solve cylindrical (or bilobed/flattened) profile rings for one part in canonical local coordinates.
 */
export function solvePartProfile(part, hookMm = 3.0, stuffing = 0.85) {
  const rounds = part.rounds;
  const M = rounds.length;
  if (M === 0) return { rings: [], dims: getStitchDimensions(hookMm), maxRadius: 0, height: 0 };

  // Bilobed wing (two identical rounded lobes R1..joinIdx joined into a flattened union base R(joinIdx+1)..end)
  if (part.bilobedJoinIndex && part.bilobedJoinIndex > 0 && part.bilobedJoinIndex < M) {
    const joinIdx = part.bilobedJoinIndex;
    const lobeRounds = rounds.slice(0, joinIdx);
    const baseRounds = rounds.slice(joinIdx);

    const lobeProfile = solveRingsCore(lobeRounds, part.role, hookMm, stuffing, {
      isOpenStart: false,
      forceOpenEnd: true
    });
    const baseProfile = solveRingsCore(baseRounds, part.role, hookMm, stuffing, {
      isOpenStart: true,
      forceOpenEnd: true
    });

    const crossScale = { x: 1.44, z: 0.36 };
    const rUnion = baseProfile.rings[0].r;
    const rxUnion = rUnion * crossScale.x;
    const rzUnion = rUnion * crossScale.z;

    const lobeBaseR = lobeProfile.rings[lobeProfile.rings.length - 1].r || 1;
    lobeProfile.crossScale = {
      x: (rxUnion * 0.50) / lobeBaseR,
      z: rzUnion / lobeBaseR
    };
    baseProfile.crossScale = crossScale;

    const lobeOffsetX = rxUnion * 0.49;
    const totalHeight = baseProfile.height + lobeProfile.height;

    // Combined rings list for scrubber/timeline metadata (lobe rounds then base rounds)
    const combinedRings = [
      ...lobeProfile.rings.map((rg, idx) => ({ ...rg, roundIndex: idx })),
      ...baseProfile.rings.map((rg, idx) => ({ ...rg, roundIndex: joinIdx + idx, y: lobeProfile.height + rg.y }))
    ];

    return {
      rings: combinedRings,
      dims: baseProfile.dims,
      maxRadius: rxUnion,
      height: totalHeight,
      bloTurnIdx: -1,
      isClosedEnd: false,
      isOpenStart: false,
      crossScale,
      bilobed: {
        joinIdx,
        lobeProfile,
        baseProfile,
        lobeOffsetX,
        baseHeight: baseProfile.height,
        lobeHeight: lobeProfile.height,
        totalHeight
      }
    };
  }

  const profile = solveRingsCore(rounds, part.role, hookMm, stuffing, {
    isCord: part.isCord,
    isUnionStart: part.isUnionStart,
    attachRef: part.attachRef
  });

  if (part.role === 'wing') {
    profile.crossScale = { x: 1.44, z: 0.36 };
    profile.maxRadius = profile.maxRadius * 1.44;
  }

  return profile;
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
  const hoodEntry = solvedParts.find((e) => e.part.role === 'hood');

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

  const headCenterY = headEntry ? headMinY + headEntry.profile.height * 0.5 : baseTopY + 25;
  const hoodTiltX = Math.PI * 0.47; // tilts canonical +Y (open face rim) toward +Z (front)
  let hoodWorldPos = [0, 0, 0];

  // Fit Hood cleanly around Head so back hemisphere encloses the head without poke-through
  if (hoodEntry && headEntry) {
    const hProf = headEntry.profile;
    const headRy = hProf.height * 0.50;
    const headRx = hProf.maxRadius;
    const gap = hProf.dims.yarnRadius * 1.85;
    const hoodProf = hoodEntry.profile;
    const rings = hoodProf.rings;

    // Stretch/seat Hood so R1 back cap clears the head back pole (z = -(headRx + gap))
    // while R14 front opening sits neatly around the front face (~z = +13..15mm)
    const desiredBackZ = -(headRx + gap);
    const desiredFrontZ = headRx * 0.54;
    const targetDepth = desiredFrontZ - desiredBackZ;
    if (hoodProf.height > 0 && hoodProf.height < targetDepth) {
      const yScale = targetDepth / hoodProf.height;
      for (const ring of rings) {
        ring.y *= yScale;
      }
      hoodProf.height = targetDepth;
    }

    const hoodPivotY = hoodProf.height * 0.56;
    const sinX = Math.sin(hoodTiltX);
    const cosX = Math.cos(hoodTiltX);
    hoodWorldPos = [
      0,
      headCenterY + 0.8 - hoodPivotY * cosX,
      desiredBackZ
    ];

    // Ensure every Hood ring clears the Head ellipsoid along the hood sleeve (skipping final face rim pinch)
    let newMaxR = hoodProf.maxRadius;
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      const wy = hoodWorldPos[1] + ring.y * cosX;
      const wz = hoodWorldPos[2] + ring.y * sinX;
      // Head ellipsoid radial cross-section at world z `wz`
      const normZ = wz / (headRx + gap);
      if (Math.abs(normZ) < 0.995) {
        const reqR = (headRx + gap) * Math.sqrt(Math.max(0, 1 - normZ * normZ));
        const dyOffset = Math.abs(wy - headCenterY);
        const targetEnv = reqR + dyOffset * 0.35;
        // On front opening rim (last 2 rounds), allow hood to hug closer to the face surface
        const rimBlend = i >= rings.length - 2 ? 0.92 : 1.0;
        if (ring.r < targetEnv * rimBlend) {
          ring.r = targetEnv * rimBlend;
        }
      }
      if (ring.r > newMaxR) newMaxR = ring.r;
    }
    hoodProf.maxRadius = newMaxR;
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

    if (entry === hoodEntry) {
      instances.push({
        instanceId: `${part.id}_0`,
        displayName: part.name,
        part,
        profile,
        direction: 'up', // R1 closed cap at back (-Z), last round open rim facing front (+Z)
        side: 'center',
        position: hoodWorldPos,
        rotation: [hoodTiltX, 0, 0],
        explodedOffset: [0, 26, -34]
      });
      continue;
    }

    // Symmetrical paired parts (Ears, Arms, Legs, Limbs) or single parts (Tail, generic).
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
        partDir = 'down'; // open base (last round) at local y=0, tip (R1) at local y=+height pointing up!
        if (hoodEntry) {
          const hoodR = hoodEntry.profile.maxRadius;
          const earAngle = 0.70; // ~40 degrees from top center onto hood crown
          const attachR = hoodR - 1.6;
          position = [
            sideSign * Math.sin(earAngle) * attachR,
            headCenterY + 0.8 + Math.cos(earAngle) * attachR,
            1.5
          ];
          rotation = eulerFromUpToDir(sideSign * Math.sin(earAngle), Math.cos(earAngle), 0.08);
          explodedOffset = [sideSign * 24, 42, -22];
        } else {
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
        }
      } else if (part.role === 'arm') {
        partDir = 'down'; // open cuff at local y=0 anchored to shoulder, closed tip (R1) at +height extending outward!
        const seamY = baseEntry ? baseTopY - 1.5 : headMinY + 4;
        const anchorR = (baseEntry ? baseTopR : 18) - 2.2;
        position = [sideSign * anchorR, seamY, 4.0];
        rotation = eulerFromUpToDir(sideSign * 0.88, -0.44, 0.18);
        explodedOffset = [sideSign * 30, 6, 4];
      } else if (part.role === 'leg') {
        partDir = 'down'; // open base at local y=0 anchored to base, closed toe (R1) pointing forward!
        const rBase = baseEntry ? (baseEntry.profile.rings[Math.min(5, baseEntry.profile.rings.length - 1)]?.r || 20) : 18;
        const legRadius = profile.maxRadius;
        position = [sideSign * (rBase * 0.56), legRadius + 0.6, rBase * 0.72];
        rotation = eulerFromUpToDir(sideSign * 0.34, 0.04, 0.94);
        explodedOffset = [sideSign * 22, -10, 26];
      } else if (part.role === 'limb') {
        partDir = 'down'; // open seam at local y=0 anchored to lower body, striped tentacle extending radially out!
        const rBase = baseEntry ? (baseEntry.profile.rings[Math.min(5, baseEntry.profile.rings.length - 1)]?.r || 20) : 18;
        const limbRadius = profile.maxRadius;
        const angles = count === 4
          ? [-1.08, -0.37, 0.37, 1.08]
          : count === 2
            ? [-0.62, 0.62]
            : Array.from({ length: count }, (_, idx) => -1.1 + (2.2 * idx) / Math.max(1, count - 1));
        const theta = angles[i] ?? 0;
        const anchorR = rBase * 0.84;
        const sx = Math.sin(theta);
        const cz = Math.cos(theta);
        position = [sx * anchorR, limbRadius + 1.4, cz * anchorR];
        // Tilt gently downward toward table so tips rest naturally near y = limbRadius
        rotation = eulerFromUpToDir(sx, -0.05, cz);
        explodedOffset = [sx * 26, -6, cz * 26];
      } else if (part.role === 'tail') {
        partDir = 'down'; // open seam at local y=0 anchored at lower back (-Z), striped tail curving up!
        const rBase = baseEntry ? (baseEntry.profile.rings[Math.min(5, baseEntry.profile.rings.length - 1)]?.r || 20) : 18;
        const tailRadius = profile.maxRadius;
        position = [0, tailRadius + 4.0, -(rBase * 0.82)];
        rotation = eulerFromUpToDir(0, 0.52, -0.85);
        explodedOffset = [0, 12, -32];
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
      noseColor: parsed.noseColor || '#ee789c',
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

  // Compute overall physical model dimensions (in mm) across rotated part axes
  let maxTopY = 0;
  let maxHalfW = 0;
  for (const inst of instances) {
    const [rx, ry, rz] = inst.rotation;
    // Rotate local +Y axis (0,1,0) by XYZ Euler
    const sy = Math.sin(ry);
    const cy = Math.cos(ry);
    const sx = Math.sin(rx);
    const cx = Math.cos(rx);
    const sz = Math.sin(rz);
    const cz = Math.cos(rz);
    const axisX = -cy * sz;
    const axisY = cx * cz - sx * sy * sz;
    const axisZ = sx * cz + cx * sy * sz;

    const h = inst.profile.height;
    const rMax = inst.profile.maxRadius;
    const topY = Math.max(inst.position[1], inst.position[1] + axisY * h) + rMax * Math.hypot(axisX, axisZ);
    if (topY > maxTopY) maxTopY = topY;

    const spanX = Math.max(Math.abs(inst.position[0]), Math.abs(inst.position[0] + axisX * h)) + rMax;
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

/**
 * Convert a target direction for local +Y into Three.js 'XYZ' Euler angles [rx, ry, rz].
 */
function eulerFromUpToDir(dx, dy, dz) {
  const len = Math.hypot(dx, dy, dz) || 1;
  const vx = dx / len;
  const vy = dy / len;
  const vz = dz / len;

  let qx, qy, qz, qw;
  if (vy < -0.9999) {
    qx = 1; qy = 0; qz = 0; qw = 0;
  } else {
    qw = 1 + vy;
    qx = vz;
    qy = 0;
    qz = -vx;
    const qLen = Math.hypot(qx, qy, qz, qw) || 1;
    qx /= qLen; qy /= qLen; qz /= qLen; qw /= qLen;
  }

  const m13 = 2 * (qx * qz + qy * qw);
  const m23 = 2 * (qy * qz - qx * qw);
  const m33 = 1 - 2 * (qx * qx + qy * qy);
  const m12 = 2 * (qx * qy - qz * qw);
  const m11 = 1 - 2 * (qy * qy + qz * qz);

  const ry = Math.asin(Math.max(-1, Math.min(1, m13)));
  let rx, rz;
  if (Math.abs(m13) < 0.99999) {
    rx = Math.atan2(-m23, m33);
    rz = Math.atan2(-m12, m11);
  } else {
    rx = Math.atan2(2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qz * qz));
    rz = 0;
  }
  return [rx, ry, rz];
}
