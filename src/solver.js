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
 */
export function solvePartProfile(part, hookMm = 3.0) {
  const dims = getStitchDimensions(hookMm);
  const rounds = part.rounds;
  const M = rounds.length;
  if (M === 0) return { rings: [], dims, maxRadius: 0, height: 0 };

  // Detect if there is a flat bottom disc followed by a BLO turn (like a cupcake liner / basket)
  let bloTurnIdx = -1;
  for (let i = 1; i < M; i++) {
    if (rounds[i].loopMode === 'BLO' && rounds[i - 1].count >= 18) {
      bloTurnIdx = i;
      break;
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
      // Cupcake wall turns 90 deg upward and flares very slightly with hdc
      const flare = (i - bloTurnIdx + 1) * dims.width * 0.08;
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
        target += (i - bloTurnIdx + 1) * dims.width * 0.07;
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
    const dims = profile.dims;

    if (part === baseEntry) {
      instances.push({
        instanceId: `${part.id}_0`,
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

    if (part === headEntry) {
      const yBase = direction === 'down' ? headMaxY : headMinY;
      // If direction is 'down', local mesh starts at y=0 (R1 top) and builds downward (-Y) when flipped via scale/transform
      instances.push({
        instanceId: `${part.id}_0`,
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

    // Symmetrical paired parts (Ears, Arms, Legs) or single generic parts
    for (let i = 0; i < count; i++) {
      const sideSign = count === 2 ? (i === 0 ? -1 : 1) : (i % 2 === 0 ? -1 : 1);
      const sideLabel = count === 2 ? (i === 0 ? 'Left' : 'Right') : `#${i + 1}`;
      const instanceName = count > 1 ? `${part.name} (${sideLabel})` : part.name;

      let position = [0, 0, 0];
      let rotation = [0, 0, 0];
      let explodedOffset = [sideSign * 26, 0, 0];

      if (part.role === 'ear') {
        // Attach on upper left & right of head flanking the frosting tuft (pointing up/outward)
        const refR = headWidestRing ? headWidestRing.r * 0.62 : 16;
        const attachY = headEntry
          ? (headEntry.direction === 'down'
            ? headMinY + (headEntry.profile.height - (headEntry.profile.rings[6]?.y || headEntry.profile.height * 0.38))
            : headMaxY - 4)
          : baseTopY + 35;

        position = [sideSign * (refR * 0.88), attachY + 1.5, 2.0];
        // Canonical ear tip points +Y; tilt outward slightly (+/- 24 deg)
        rotation = [0.10, 0, -sideSign * 0.42];
        explodedOffset = [sideSign * 22, 34, 0];
      } else if (part.role === 'arm') {
        // Attach at shoulder / seam between cupcake liner & head, pointing outward & slightly forward
        const seamY = baseEntry ? baseTopY + 1.0 : headMinY + 6;
        const anchorR = (baseEntry ? baseTopR : 18) + profile.height * 0.82;
        position = [sideSign * anchorR, seamY - 5.5, 4.5];
        // Canonical tip is y=0 (R1), open end is y=height. Rotate so open end points inward toward body!
        rotation = [0.22, 0, -sideSign * 2.08];
        explodedOffset = [sideSign * 30, 6, 4];
      } else if (part.role === 'leg') {
        // Attach at lower front-left & front-right of cupcake liner, resting on ground y=0!
        const rBase = baseEntry ? (baseEntry.profile.rings[Math.min(4, baseEntry.profile.rings.length - 1)]?.r || 19) : 18;
        const legRadius = profile.maxRadius;
        position = [sideSign * (rBase * 0.64), legRadius + 0.5, rBase * 0.84 + profile.height * 0.55];
        // Canonical tip y=0 points forward (+Z) & slightly outward!
        rotation = [-Math.PI / 2 + 0.08, sideSign * 0.38, 0];
        explodedOffset = [sideSign * 22, -10, 26];
      } else {
        // Generic / custom extra parts arranged neatly beside main model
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
        direction,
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
    // Choose widest ring (e.g. R12-R13 on Pastelillo head)
    const eyeRing = headWidestRing || rings[Math.floor(rings.length * 0.7)];
    const eyeWorldY = headEntry.direction === 'down'
      ? headMinY + (headEntry.profile.height - eyeRing.y)
      : headMinY + eyeRing.y;
    const eyeRingR = eyeRing.r;
    const eyeAngle = 0.38; // ~21.8 degrees each side (~5-6 stitches apart on a 42-st ring!)

    // Surface embed slightly inside yarn loops
    const surfaceR = eyeRingR + dimsRadiusHint(hookMm) * 0.62;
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

    // Nose/mouth slightly below eye line
    const mouthY = eyeWorldY - 3.6;
    // Find nearest ring radius at mouthY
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
      nosePos: [0, mouthY + 1.2, mouthRing.r + dimsRadiusHint(hookMm) * 0.95],
      mouthPos: [0, mouthY - 1.2, mouthRing.r + dimsRadiusHint(hookMm) * 0.95],
      cheekL: [-Math.sin(eyeAngle + 0.18) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.78), mouthY - 0.5, Math.cos(eyeAngle + 0.18) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.78)],
      cheekR: [Math.sin(eyeAngle + 0.18) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.78), mouthY - 0.5, Math.cos(eyeAngle + 0.18) * (mouthRing.r + dimsRadiusHint(hookMm) * 0.78)],
      headBounds: {
        minY: headMinY,
        maxY: headMaxY,
        crownY: headCrownY,
        rings,
        direction: headEntry.direction,
        height: headEntry.profile.height,
        maxR: eyeRingR
      }
    };
  }

  // Compute overall physical model dimensions (in mm)
  let totalHeightMm = 0;
  let maxWidthMm = 0;
  for (const inst of instances) {
    const h = inst.position[1] + inst.profile.height;
    if (h > totalHeightMm) totalHeightMm = h;
    const w = (Math.abs(inst.position[0]) + inst.profile.maxRadius) * 2;
    if (w > maxWidthMm) maxWidthMm = w;
  }

  return {
    hookMm,
    eyeMm,
    instances,
    face,
    dimensionsMm: {
      height: Math.round(totalHeightMm * 10) / 10,
      width: Math.round(maxWidthMm * 10) / 10
    }
  };
}

function dimsRadiusHint(hookMm) {
  return Math.max(0.65, hookMm * 0.31);
}
