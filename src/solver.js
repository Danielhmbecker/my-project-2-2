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
    const hasOvalStart = (part.rounds[0]?.ovalChainLen || 0) > 0;
    const hasBase = allParts.some((p) => p.role === 'base' || p.role === 'body');
    // Top-down head starts from small MR (or oval chain start) and ends open (e.g. 18..30) to attach onto base/body
    if (hasBase && (firstCount <= 8 || (hasOvalStart && firstCount <= 14)) && lastCount >= 18) return 'down';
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

  if (part.role === 'hair') {
    const dims = getStitchDimensions(hookMm);
    const rings = rounds.map((rd, idx) => ({
      roundIndex: idx,
      roundNum: rd.roundNum,
      r: 12,
      y: idx * dims.sc * 0.9,
      targetR: 12,
      round: rd
    }));
    return {
      rings,
      dims,
      maxRadius: 14,
      height: rings.length * dims.sc,
      bloTurnIdx: -1,
      isClosedEnd: false,
      isOpenStart: false,
      isHairCopete: true
    };
  }

  // Bilobed Mermaid Tail/Fins + Body (two bottom fins R1..joinIdx joining upward into tail + corset + torso)
  if (part.isMermaidBody && part.bilobedJoinIndex && part.bilobedJoinIndex > 0 && part.bilobedJoinIndex < M) {
    const joinIdx = part.bilobedJoinIndex;
    const lobeRounds = rounds.slice(0, joinIdx);
    const baseRounds = rounds.slice(joinIdx);

    const lobeProfile = solveRingsCore(lobeRounds, 'tail', hookMm, stuffing, {
      isOpenStart: false,
      forceOpenEnd: true
    });
    const baseProfile = solveRingsCore(baseRounds, 'body', hookMm, stuffing, {
      isOpenStart: true,
      forceOpenEnd: true
    });

    const finCross = { x: 1.24, z: 0.56 };
    const rUnion = baseProfile.rings[0].r;
    const lobeBaseR = lobeProfile.rings[lobeProfile.rings.length - 1].r || 1;
    lobeProfile.crossScale = {
      x: Math.max(1.12, (rUnion * 0.50 * 1.12) / lobeBaseR),
      z: finCross.z
    };

    const lobeOffsetX = rUnion * 0.48;
    const finSplay = Math.max(6.5, lobeProfile.dims.sc * 1.9);
    const lobeProfileLeft = cloneProfileWithCurve(lobeProfile, (t) => ({
      dx: -Math.pow(1 - t, 1.35) * finSplay,
      dz: 0
    }));
    const lobeProfileRight = cloneProfileWithCurve(lobeProfile, (t) => ({
      dx: Math.pow(1 - t, 1.35) * finSplay,
      dz: 0
    }));

    // Subtle mermaid tail S-curve across lower tail rounds + corset peak metadata
    for (let idx = 0; idx < baseProfile.rings.length; idx++) {
      const rg = baseProfile.rings[idx];
      if (idx < 7) {
        const u = idx / 7;
        rg.offsetZ = -2.4 * Math.sin(u * Math.PI);
      }
      if (rg.round.isCorset) {
        rg.corsetBoost = baseProfile.dims.dc - baseProfile.dims.sc;
      }
    }

    const totalHeight = lobeProfile.height + baseProfile.height;
    const combinedRings = [
      ...lobeProfile.rings.map((rg, idx) => ({ ...rg, roundIndex: idx })),
      ...baseProfile.rings.map((rg, idx) => ({ ...rg, roundIndex: joinIdx + idx, y: lobeProfile.height + rg.y }))
    ];

    return {
      rings: combinedRings,
      dims: baseProfile.dims,
      maxRadius: Math.max(baseProfile.maxRadius, lobeOffsetX + finSplay + lobeProfile.maxRadius * lobeProfile.crossScale.x),
      height: totalHeight,
      bloTurnIdx: -1,
      isClosedEnd: false,
      isOpenStart: false,
      bilobed: {
        orientation: 'bottom-up',
        joinIdx,
        lobeProfile,
        lobeProfileLeft,
        lobeProfileRight,
        baseProfile,
        lobeOffsetX,
        baseHeight: baseProfile.height,
        lobeHeight: lobeProfile.height,
        totalHeight
      }
    };
  }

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
  } else if (part.role === 'head' && (part.rounds[0]?.ovalChainLen || 0) > 0) {
    profile.crossScale = { x: 1.11, z: 0.91 };
    profile.maxRadius = profile.maxRadius * 1.11;
  }

  return profile;
}

function getRingWorldY(entry, entryMinY, ring) {
  return entry.direction === 'down'
    ? entryMinY + (entry.profile.height - ring.y)
    : entryMinY + ring.y;
}

function getPartRoundPose(entry, entryMinY, targetRoundNum, fallbackFraction = 0.5) {
  const rings = entry.profile.rings;
  if (!rings || rings.length === 0) return { worldY: entryMinY, r: 12, ring: null };
  let ring = targetRoundNum != null
    ? rings.find((rg) => rg.roundNum === targetRoundNum)
    : null;
  if (!ring) {
    const idx = Math.min(rings.length - 1, Math.max(0, Math.floor(rings.length * fallbackFraction)));
    ring = rings[idx];
  }
  return {
    worldY: getRingWorldY(entry, entryMinY, ring),
    r: ring.r,
    ring
  };
}

/**
 * Clone a profile with per-instance spine offsets (for curved cords like antennae & tails).
 */
function cloneProfileWithCurve(profile, curveFn) {
  const rings = profile.rings.map((rg, idx) => {
    const t = profile.rings.length > 1 ? idx / (profile.rings.length - 1) : 0;
    const { dx = 0, dz = 0 } = curveFn(t, rg.y, profile.height);
    return { ...rg, offsetX: dx, offsetZ: dz };
  });
  return { ...profile, rings };
}

/**
 * Compute world placement transforms (position + Euler rotation in radians) for all instances of parsed parts,
 * plus exact 3D eye, face, flower, and sprinkle anchor positions.
 */
export function assemblePattern(parsed, stuffing = 0.85) {
  const hookMm = parsed.hookMm || 3.0;
  const eyeMm = parsed.eyeMm || 8.0;
  const assembly = parsed.assembly || {};
  const solvedParts = parsed.parts.map((part) => {
    const profile = solvePartProfile(part, hookMm, stuffing);
    const direction = resolvePartDirection(part, parsed.parts);
    return { part, profile, direction };
  });

  const baseEntry = solvedParts.find((e) => e.part.role === 'base' || e.part.role === 'body');
  const headEntry = solvedParts.find((e) => e.part.role === 'head') || (!baseEntry ? solvedParts[0] : null);
  const hoodEntry = solvedParts.find((e) => e.part.role === 'hood');
  const legEntry = solvedParts.find((e) => e.part.role === 'leg' && (e.part.multiplier || 1) >= 2);

  // Detect standing union legs (e.g., Legs R1-R4 joined into Body starting at R5 Union Round)
  const hasStandingUnionLegs = Boolean(
    baseEntry && legEntry && (
      baseEntry.part.isUnionStart ||
      (baseEntry.part.rounds[0]?.roundNum || 1) > 1
    )
  );

  const legSeamEmbed = hasStandingUnionLegs
    ? Math.min(2.2, legEntry.profile.dims.sc * 0.48)
    : 0;
  const bodyMinY = hasStandingUnionLegs
    ? Math.max(0, legEntry.profile.height - legSeamEmbed)
    : 0;

  // Determine vertical anchor coordinates
  const baseTopY = baseEntry ? bodyMinY + baseEntry.profile.height : 0;
  const baseTopR = baseEntry ? baseEntry.profile.rings[baseEntry.profile.rings.length - 1].r : 18;
  const baseBottomR = baseEntry ? baseEntry.profile.rings[0].r : 18;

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
    const headRx = hProf.maxRadius;
    const gap = hProf.dims.yarnRadius * 1.85;
    const hoodProf = hoodEntry.profile;
    const rings = hoodProf.rings;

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

    let newMaxR = hoodProf.maxRadius;
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      const wy = hoodWorldPos[1] + ring.y * cosX;
      const wz = hoodWorldPos[2] + ring.y * sinX;
      const normZ = wz / (headRx + gap);
      if (Math.abs(normZ) < 0.995) {
        const reqR = (headRx + gap) * Math.sqrt(Math.max(0, 1 - normZ * normZ));
        const dyOffset = Math.abs(wy - headCenterY);
        const targetEnv = reqR + dyOffset * 0.35;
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
  let tailTipWorld = null;
  const pendingTailTips = [];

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
        position: [0, bodyMinY, 0],
        rotation: [0, 0, 0],
        explodedOffset: [0, hasStandingUnionLegs ? -8 : -18, 0]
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
        direction: 'up',
        side: 'center',
        position: hoodWorldPos,
        rotation: [hoodTiltX, 0, 0],
        explodedOffset: [0, 26, -34]
      });
      continue;
    }

    if (part.role === 'hair') {
      const hSx = headEntry?.profile.crossScale?.x ?? 1;
      const hSz = headEntry?.profile.crossScale?.z ?? 1;
      const headRings = headEntry?.profile.rings || [];
      const hairProfile = {
        ...profile,
        hairHost: headEntry ? {
          minY: headMinY,
          maxY: headMaxY,
          height: headEntry.profile.height,
          direction: headEntry.direction,
          rings: headRings,
          sx: hSx,
          sz: hSz,
          eyeRowNum: assembly.eyes?.rowA || null
        } : null
      };
      instances.push({
        instanceId: `${part.id}_0`,
        displayName: part.name,
        part,
        profile: hairProfile,
        direction: 'down',
        side: 'center',
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        explodedOffset: [0, 28, 18]
      });
      continue;
    }

    if (part.role === 'skirt') {
      const attach = baseEntry
        ? getPartRoundPose(baseEntry, bodyMinY, part.attachRef?.roundNum, 0.38)
        : { worldY: 20, r: 12 };
      const yarnR = profile.dims.yarnRadius;
      const skirtRings = profile.rings;
      if (skirtRings.length > 0) {
        const waistR = attach.r + yarnR * 0.55;
        const hemR = Math.max(waistR + 4.8, skirtRings[skirtRings.length - 1].targetR * 0.96);
        let maxSkirtR = waistR;
        for (let k = 0; k < skirtRings.length; k++) {
          const t = skirtRings.length > 1 ? k / (skirtRings.length - 1) : 1;
          // Smooth bell-flare from waist (R1) outward to ruffled hem (last round)
          skirtRings[k].r = waistR + (hemR - waistR) * Math.pow(t, 0.82);
          if (skirtRings[k].r > maxSkirtR) maxSkirtR = skirtRings[k].r;
        }
        profile.maxRadius = maxSkirtR;
        profile.skirtWave = 0.75; // subtle organic ruffle wave at hem
      }
      // direction 'down' places R1 at local y = height (waist) and last round at local y = 0 (hem)
      instances.push({
        instanceId: `${part.id}_0`,
        displayName: part.name,
        part,
        profile,
        direction: 'down',
        side: 'center',
        position: [0, attach.worldY - profile.height, 0],
        rotation: [0, 0, 0],
        explodedOffset: [0, -10, 22]
      });
      continue;
    }

    if (part.role === 'trim') {
      const attach = baseEntry
        ? getPartRoundPose(baseEntry, bodyMinY, part.attachRef?.roundNum, 0.5)
        : { worldY: 24, r: 12 };
      const yarnR = profile.dims.yarnRadius;
      const ringR = attach.r + yarnR * 0.85;
      if (profile.rings.length > 0) {
        profile.rings[0].r = ringR;
        profile.maxRadius = ringR + 2.8;
      }
      instances.push({
        instanceId: `${part.id}_0`,
        displayName: part.name,
        part,
        profile,
        direction: 'down',
        side: 'center',
        position: [0, attach.worldY, 0],
        rotation: [0, 0, 0],
        explodedOffset: [0, 4, 24]
      });
      continue;
    }

    if (part.role === 'tail_tip') {
      pendingTailTips.push(entry);
      continue;
    }

    // Symmetrical paired parts (Ears, Arms, Legs, Limbs, Antennae, Wings) or single parts (Tail, generic).
    for (let i = 0; i < count; i++) {
      const sideSign = count === 2 ? (i === 0 ? -1 : 1) : (i % 2 === 0 ? -1 : 1);
      const sideLabel = count === 2 ? (i === 0 ? 'Left' : 'Right') : `#${i + 1}`;
      const instanceName = count > 1 ? `${part.name} (${sideLabel})` : part.name;

      let partDir = direction;
      let instProfile = profile;
      let position = [0, 0, 0];
      let rotation = [0, 0, 0];
      let explodedOffset = [sideSign * 26, 0, 0];

      if (part.role === 'ear') {
        partDir = 'down'; // open base (last round) at local y=0, tip (R1) at local y=+height pointing up!
        if (hoodEntry) {
          const hoodR = hoodEntry.profile.maxRadius;
          const earAngle = 0.70;
          const attachR = hoodR - 1.6;
          position = [
            sideSign * Math.sin(earAngle) * attachR,
            headCenterY + 0.8 + Math.cos(earAngle) * attachR,
            1.5
          ];
          rotation = eulerFromUpToDir(sideSign * Math.sin(earAngle), Math.cos(earAngle), 0.08);
          explodedOffset = [sideSign * 24, 42, -22];
        } else if (assembly.ears?.fromMRRow && headEntry && headEntry.direction === 'down') {
          // Place ears near the specified row from the magic ring on the top crown of the head
          const rowIdx = Math.min(headEntry.profile.rings.length - 2, Math.max(1, assembly.ears.fromMRRow));
          const earRing = headEntry.profile.rings[rowIdx] || headEntry.profile.rings[2];
          const attachR = Math.max(earRing.r * 0.88, headWidestRing ? headWidestRing.r * 0.56 : 11);
          const attachY = getRingWorldY(headEntry, headMinY, earRing) - 1.4;
          position = [sideSign * attachR, attachY, 0.8];
          rotation = [0.06, 0, -sideSign * 0.46];
          explodedOffset = [sideSign * 20, 34, 0];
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
      } else if (part.role === 'antenna') {
        partDir = 'up'; // base at local y=0 on head crown, curving gracefully up & outward!
        const crownRing = headEntry?.profile.rings[1] || headEntry?.profile.rings[0];
        const crownR = crownRing ? Math.max(4.4, crownRing.r * 0.72) : 5.0;
        const attachY = headEntry ? headMaxY - 2.6 : baseTopY + 42;
        position = [sideSign * crownR, attachY, 1.8];
        rotation = eulerFromUpToDir(sideSign * 0.24, 0.94, 0.14);
        instProfile = cloneProfileWithCurve(profile, (t) => ({
          dx: sideSign * Math.pow(t, 1.7) * 5.2,
          dz: Math.pow(t, 1.6) * 2.6
        }));
        explodedOffset = [sideSign * 14, 42, 4];
      } else if (part.role === 'arm') {
        partDir = 'down';
        const seamY = baseEntry ? baseTopY - (hasStandingUnionLegs ? 2.4 : 1.5) : headMinY + 4;
        const anchorR = (baseEntry ? baseTopR : 18) - (hasStandingUnionLegs ? 1.5 : 2.2);
        const armZ = hasStandingUnionLegs ? Math.min(2.2, baseTopR * 0.20) : 4.0;
        position = [sideSign * anchorR, seamY, armZ];
        rotation = hasStandingUnionLegs
          ? eulerFromUpToDir(sideSign * 0.76, -0.62, 0.18)
          : eulerFromUpToDir(sideSign * 0.88, -0.44, 0.18);
        explodedOffset = [sideSign * 28, 6, 4];
      } else if (part.role === 'leg') {
        if (hasStandingUnionLegs) {
          // Standing legs joined directly into Body R5 (Union Round)!
          partDir = 'up'; // R1 closed foot rests on floor y=0, top opening meets Body R5!
          const legOffsetX = Math.min(profile.maxRadius * 1.06, baseBottomR * 0.52);
          position = [sideSign * legOffsetX, 0, 0];
          rotation = [0, 0, 0];
          explodedOffset = [sideSign * 14, -22, 0];
        } else {
          // Seated amigurumi legs sewn to front of closed base (e.g. Pastelillo)
          partDir = 'down';
          const rBase = baseEntry ? (baseEntry.profile.rings[Math.min(5, baseEntry.profile.rings.length - 1)]?.r || 20) : 18;
          const legRadius = profile.maxRadius;
          position = [sideSign * (rBase * 0.56), legRadius + 0.6, rBase * 0.72];
          rotation = eulerFromUpToDir(sideSign * 0.34, 0.04, 0.94);
          explodedOffset = [sideSign * 22, -10, 26];
        }
      } else if (part.role === 'wing') {
        partDir = 'down'; // flat closure seam at local y=0 on back of body, rounded lobes along +Y!
        const bodyH = baseEntry ? baseEntry.profile.height : 28;
        const midPose = baseEntry
          ? getPartRoundPose(baseEntry, bodyMinY, null, 0.62)
          : { worldY: bodyMinY + bodyH * 0.62, r: 11 };
        position = [
          sideSign * Math.max(2.6, midPose.r * 0.24),
          bodyMinY + bodyH * 0.64,
          -(midPose.r * 0.74)
        ];
        // Build orthonormal basis: local +Y = wing span outward/backward, local +X = vertical lobe axis
        const yAxis = normalize3([sideSign * 0.76, 0.18, -0.62]);
        const worldUp = [0, 1, 0];
        const dotUY = worldUp[0] * yAxis[0] + worldUp[1] * yAxis[1] + worldUp[2] * yAxis[2];
        const xAxis = normalize3([
          worldUp[0] - dotUY * yAxis[0],
          worldUp[1] - dotUY * yAxis[1],
          worldUp[2] - dotUY * yAxis[2]
        ]);
        const zAxis = cross3(xAxis, yAxis);
        rotation = eulerFromBasis(xAxis, yAxis, zAxis);
        explodedOffset = [sideSign * 24, 10, -28];
      } else if (part.role === 'limb') {
        partDir = 'down';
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
        rotation = eulerFromUpToDir(sx, -0.05, cz);
        explodedOffset = [sx * 26, -6, cz * 26];
      } else if (part.role === 'tail') {
        if (part.isCord || hasStandingUnionLegs) {
          // Slender curved cord tail attached to the back bottom of the body, curving gracefully backward & upward
          partDir = 'up';
          const attachY = bodyMinY + Math.min(5.2, (baseEntry?.profile.height || 24) * 0.20);
          const attachZ = -(baseBottomR * 0.78);
          position = [0, attachY, attachZ];
          // Base tangent exits backward (-Z) and slightly up to clear the skirt hem
          rotation = eulerFromUpToDir(0, 0.24, -0.97);
          // Local +Z maps to world +Y, so positive dz curls the tail gracefully upward into a fairy cat curve!
          instProfile = cloneProfileWithCurve(profile, (t) => ({
            dx: 0,
            dz: Math.pow(t, 1.75) * (profile.height * 0.44)
          }));
          explodedOffset = [0, 8, -32];

          // Compute exact world tip position and tangent for any attached Capullo Tail Tip!
          const rings = instProfile.rings;
          const lastRg = rings[rings.length - 1];
          const prevRg = rings[Math.max(0, rings.length - 2)];
          const localTip = [lastRg.offsetX || 0, lastRg.y, lastRg.offsetZ || 0];
          const localTan = normalize3([
            (lastRg.offsetX || 0) - (prevRg.offsetX || 0),
            Math.max(0.5, lastRg.y - prevRg.y),
            (lastRg.offsetZ || 0) - (prevRg.offsetZ || 0)
          ]);
          const worldTipOff = rotateVecByEuler(localTip, rotation);
          const worldTipPos = [
            position[0] + worldTipOff[0],
            position[1] + worldTipOff[1],
            position[2] + worldTipOff[2]
          ];
          const worldTipDir = normalize3(rotateVecByEuler(localTan, rotation));
          tailTipWorld = { position: worldTipPos, direction: worldTipDir, explodedOffset };
        } else {
          partDir = 'down';
          const rBase = baseEntry ? (baseEntry.profile.rings[Math.min(5, baseEntry.profile.rings.length - 1)]?.r || 20) : 18;
          const tailRadius = profile.maxRadius;
          position = [0, tailRadius + 4.0, -(rBase * 0.82)];
          rotation = eulerFromUpToDir(0, 0.52, -0.85);
          explodedOffset = [0, 12, -32];
        }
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
        profile: instProfile,
        direction: partDir,
        side: sideLabel.toLowerCase(),
        position,
        rotation,
        explodedOffset
      });
    }
  }

  // Place Capullo Tail Tip(s) directly onto the tip of the Tail Cord (or back of body if no cord)
  for (const entry of pendingTailTips) {
    const { part, profile } = entry;
    let position;
    let rotation;
    let explodedOffset;
    if (tailTipWorld) {
      const [dx, dy, dz] = tailTipWorld.direction;
      // Embed 1.8mm into the cord end so it joins seamlessly
      position = [
        tailTipWorld.position[0] - dx * 1.8,
        tailTipWorld.position[1] - dy * 1.8,
        tailTipWorld.position[2] - dz * 1.8
      ];
      rotation = eulerFromUpToDir(dx, dy, dz);
      explodedOffset = [0, 16, -44];
    } else {
      const attachZ = -(baseBottomR * 0.85);
      position = [0, bodyMinY + 6.0, attachZ];
      rotation = eulerFromUpToDir(0, 0.55, -0.83);
      explodedOffset = [0, 14, -36];
    }
    instances.push({
      instanceId: `${part.id}_0`,
      displayName: part.name,
      part,
      profile,
      direction: 'up',
      side: 'center',
      position,
      rotation,
      explodedOffset
    });
  }

  // Compute Safety Eye & Face placements on the head
  let face = null;
  if (headEntry) {
    const rings = headEntry.profile.rings;
    let mainStartIdx = 0;
    for (let i = 2; i < rings.length - 3; i++) {
      if (rings[i].r < rings[i - 1].r * 0.85 && rings[i].r < rings[i + 1].r * 0.85) {
        mainStartIdx = i + 1;
        break;
      }
    }

    let eyeRing = null;
    let eyeWorldY = 0;
    let eyeRingR = 20;

    if (assembly.eyes?.rowA != null) {
      const rA = rings.find((rg) => rg.roundNum === assembly.eyes.rowA) || rings[Math.min(rings.length - 2, assembly.eyes.rowA - 1)];
      const rB = assembly.eyes.rowB != null
        ? (rings.find((rg) => rg.roundNum === assembly.eyes.rowB) || rA)
        : rA;
      if (rA && rB) {
        eyeRing = rA;
        eyeWorldY = 0.5 * (getRingWorldY(headEntry, headMinY, rA) + getRingWorldY(headEntry, headMinY, rB));
        eyeRingR = 0.5 * (rA.r + rB.r);
      }
    }
    if (!eyeRing) {
      const eyeRingIdx = Math.min(rings.length - 2, Math.max(mainStartIdx + 3, Math.floor((mainStartIdx + rings.length - 1) * 0.52)));
      eyeRing = rings[eyeRingIdx] || headWidestRing || rings[Math.floor(rings.length * 0.7)];
      eyeWorldY = getRingWorldY(headEntry, headMinY, eyeRing);
      eyeRingR = eyeRing.r;
    }

    let eyeAngle = 0.37; // ~21 degrees each side default
    if (assembly.eyes?.separationStitches && eyeRing.round?.count > 0) {
      eyeAngle = Math.max(0.32, Math.min(0.50, (assembly.eyes.separationStitches / eyeRing.round.count) * Math.PI));
    }

    const hSx = headEntry.profile.crossScale?.x ?? 1;
    const hSz = headEntry.profile.crossScale?.z ?? 1;
    const surfaceR = eyeRingR + dimsRadiusHint(hookMm) * 0.65;
    const eyeL = [
      -Math.sin(eyeAngle) * surfaceR * hSx,
      eyeWorldY,
      Math.cos(eyeAngle) * surfaceR * hSz
    ];
    const eyeR = [
      Math.sin(eyeAngle) * surfaceR * hSx,
      eyeWorldY,
      Math.cos(eyeAngle) * surfaceR * hSz
    ];

    // Nose/mouth comfortably below eyes (respecting "one row below eyes" when given)
    const noseDrop = assembly.nose?.rowsBelowEyes
      ? assembly.nose.rowsBelowEyes * headEntry.profile.dims.sc * 1.05
      : (assembly.nose?.shape === 'heart' ? 3.5 : 3.0);
    const noseY = eyeWorldY - noseDrop;
    const mouthY = noseY - (assembly.nose?.shape === 'heart' ? 2.0 : 1.5);
    const mouthRing = rings.reduce((best, cur) => {
      const curY = getRingWorldY(headEntry, headMinY, cur);
      const bestY = getRingWorldY(headEntry, headMinY, best);
      return Math.abs(curY - noseY) < Math.abs(bestY - noseY) ? cur : best;
    }, eyeRing);

    face = {
      eyeMm,
      noseColor: parsed.noseColor || '#ee789c',
      noseShape: assembly.nose?.shape || 'oval',
      kawaiiEyes: Boolean(assembly.eyes?.kawaii),
      hasConjunctiva: Boolean(assembly.eyes?.hasConjunctiva),
      hasEyelashes: Boolean(assembly.eyes?.hasEyelashes),
      eyeL,
      eyeR,
      eyeAngle,
      nosePos: [0, noseY, (mouthRing.r * hSz) + dimsRadiusHint(hookMm) * 1.15],
      mouthPos: [0, mouthY - 0.7, (mouthRing.r * hSz) + dimsRadiusHint(hookMm) * 1.15],
      cheekL: [-Math.sin(eyeAngle + 0.20) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.90) * hSx, mouthY - 0.3, Math.cos(eyeAngle + 0.20) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.90) * hSz],
      cheekR: [Math.sin(eyeAngle + 0.20) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.90) * hSx, mouthY - 0.3, Math.cos(eyeAngle + 0.20) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.90) * hSz],
      headBounds: {
        minY: headMinY,
        maxY: headMaxY,
        crownY: headCrownY,
        rings,
        direction: headEntry.direction,
        height: headEntry.profile.height,
        maxR: headWidestRing ? headWidestRing.r : eyeRingR,
        sx: hSx,
        sz: hSz
      }
    };
  }

  // Compute 3D crocheted Flower accessory placements from Assembly & Details
  const flowers = [];
  if (Array.isArray(assembly.flowers) && assembly.flowers.length > 0) {
    const headFlowers = assembly.flowers.filter((f) => f.location === 'head');
    const chestFlowers = assembly.flowers.filter((f) => f.location === 'chest');

    // Arrange head flowers symmetrically (put distinct accent flower like White in center!)
    if (headFlowers.length > 0 && headEntry) {
      const ordered = [...headFlowers];
      if (ordered.length === 3) {
        // Put the unique color (e.g. White among 2 Yellows) in index 1 (center)
        const whiteIdx = ordered.findIndex((f) => f.color.name.toLowerCase() === 'white');
        if (whiteIdx >= 0 && whiteIdx !== 1) {
          const [w] = ordered.splice(whiteIdx, 1);
          ordered.splice(1, 0, w);
        }
      }
      const crownRing = headEntry.direction === 'down'
        ? (headEntry.profile.rings[3] || headEntry.profile.rings[2])
        : (headEntry.profile.rings[Math.max(0, headEntry.profile.rings.length - 4)] || headWidestRing);
      const baseCrownY = crownRing ? getRingWorldY(headEntry, headMinY, crownRing) : headMaxY - 7;
      const crownR = (crownRing ? crownRing.r : 13) + dimsRadiusHint(hookMm) * 0.85;

      for (let i = 0; i < ordered.length; i++) {
        const frac = ordered.length === 1 ? 0 : (i - (ordered.length - 1) / 2);
        const az = frac * 0.54; // spread gracefully across front crown
        const liftY = (1 - Math.abs(frac) * 0.35) * 1.4;
        const px = Math.sin(az) * crownR;
        const py = baseCrownY + liftY;
        const pz = Math.cos(az) * crownR;
        const norm = normalize3([Math.sin(az) * 0.65, 0.72, Math.cos(az) * 0.65]);
        flowers.push({
          location: 'head',
          color: ordered[i].color,
          position: [px, py, pz],
          normal: norm,
          scale: Math.max(0.85, hookMm / 2.5),
          explodedOffset: [0, 22, 0]
        });
      }
    }

    if (chestFlowers.length > 0 && baseEntry) {
      const chestPose = getPartRoundPose(baseEntry, bodyMinY, null, 0.72);
      const chestR = chestPose.r + dimsRadiusHint(hookMm) * 0.95;
      for (let i = 0; i < chestFlowers.length; i++) {
        const frac = chestFlowers.length === 1 ? 0 : (i - (chestFlowers.length - 1) / 2);
        const az = frac * 0.42;
        flowers.push({
          location: 'chest',
          color: chestFlowers[i].color,
          position: [Math.sin(az) * chestR, chestPose.worldY, Math.cos(az) * chestR],
          normal: normalize3([Math.sin(az), 0.08, Math.cos(az)]),
          scale: Math.max(0.82, (hookMm / 2.5) * 0.92),
          explodedOffset: [0, hasStandingUnionLegs ? -8 : -18, 0]
        });
      }
    }
  }

  // Compute 3D crocheted Star / Starfish accessory placements from Assembly & Details
  const stars = [];
  if (Array.isArray(assembly.stars) && assembly.stars.length > 0 && headEntry) {
    const hSx = headEntry.profile.crossScale?.x ?? 1;
    const hSz = headEntry.profile.crossScale?.z ?? 1;
    const hasHair = solvedParts.some((e) => e.part.role === 'hair');
    const starRing = headEntry.direction === 'down'
      ? (headEntry.profile.rings[3] || headEntry.profile.rings[2])
      : (headEntry.profile.rings[Math.max(0, headEntry.profile.rings.length - 4)] || headWidestRing);
    const starBaseY = starRing ? getRingWorldY(headEntry, headMinY, starRing) : headMaxY - 8;
    const starR = (starRing ? starRing.r : 16) + dimsRadiusHint(hookMm) * (hasHair ? 1.85 : 1.05);

    for (let i = 0; i < assembly.stars.length; i++) {
      const st = assembly.stars[i];
      if (st.location === 'chest' && baseEntry) {
        const chestPose = getPartRoundPose(baseEntry, bodyMinY, null, 0.72);
        const chestR = chestPose.r + dimsRadiusHint(hookMm) * 0.95;
        stars.push({
          location: 'chest',
          color: st.color,
          position: [0, chestPose.worldY, chestR],
          normal: [0, 0.08, 1],
          scale: Math.max(0.85, (hookMm / 3.0) * 0.95),
          explodedOffset: [0, -10, 18]
        });
      } else {
        const az = i === 0 ? -0.50 : 0.50;
        const px = Math.sin(az) * starR * hSx;
        const py = starBaseY + 1.2;
        const pz = Math.cos(az) * starR * hSz;
        const norm = normalize3([Math.sin(az) * 0.68, 0.65, Math.cos(az) * 0.68]);
        stars.push({
          location: 'head',
          color: st.color,
          position: [px, py, pz],
          normal: norm,
          scale: Math.max(0.92, hookMm / 3.0),
          explodedOffset: [Math.sin(az) * 14, 28, 16]
        });
      }
    }
  }

  // Compute overall physical model dimensions (in mm) across rotated part axes
  let maxTopY = 0;
  let maxHalfW = 0;
  for (const inst of instances) {
    if (inst.part.role === 'hair') continue;
    const h = inst.profile.height;
    const rMax = inst.profile.maxRadius;
    const axis = rotateVecByEuler([0, 1, 0], inst.rotation);
    const topY = Math.max(inst.position[1], inst.position[1] + axis[1] * h) + rMax * Math.hypot(axis[0], axis[2]);
    if (topY > maxTopY) maxTopY = topY;

    const spanX = Math.max(Math.abs(inst.position[0]), Math.abs(inst.position[0] + axis[0] * h)) + rMax;
    if (spanX > maxHalfW) maxHalfW = spanX;
  }

  return {
    hookMm,
    eyeMm,
    instances,
    face,
    flowers,
    stars,
    dimensionsMm: {
      height: Math.round(maxTopY * 10) / 10,
      width: Math.round(maxHalfW * 20) / 10
    }
  };
}

function dimsRadiusHint(hookMm) {
  return Math.max(0.65, hookMm * 0.31);
}

function normalize3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

/**
 * Rotate a 3D vector by Three.js 'XYZ' Euler angles [rx, ry, rz].
 */
function rotateVecByEuler([vx, vy, vz], [rx, ry, rz]) {
  // Apply Rz, then Ry, then Rx (Three.js intrinsic XYZ = Rx * Ry * Rz)
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const x1 = vx * cz - vy * sz;
  const y1 = vx * sz + vy * cz;
  const z1 = vz;

  const cy = Math.cos(ry), sy = Math.sin(ry);
  const x2 = x1 * cy + z1 * sy;
  const y2 = y1;
  const z2 = -x1 * sy + z1 * cy;

  const cx = Math.cos(rx), sx = Math.sin(rx);
  return [
    x2,
    y2 * cx - z2 * sx,
    y2 * sx + z2 * cx
  ];
}

/**
 * Convert an orthonormal basis (columns xAxis, yAxis, zAxis) to Three.js 'XYZ' Euler angles [rx, ry, rz].
 */
function eulerFromBasis(xAxis, yAxis, zAxis) {
  const m11 = xAxis[0], m12 = yAxis[0], m13 = zAxis[0];
  const m21 = xAxis[1], m22 = yAxis[1], m23 = zAxis[1];
  const m33 = zAxis[2];

  const ry = Math.asin(Math.max(-1, Math.min(1, m13)));
  let rx, rz;
  if (Math.abs(m13) < 0.99999) {
    rx = Math.atan2(-m23, m33);
    rz = Math.atan2(-m12, m11);
  } else {
    rx = Math.atan2(m21, m22);
    rz = 0;
  }
  return [rx, ry, rz];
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
