import { findNearestYarnColor } from './colors.js';
import { formatStitchList } from './parser.js';

/**
 * Compute median RGB of an array of [r, g, b] tuples (robust against specular highlights & eye pixels).
 */
function medianRGB(samples) {
  if (samples.length === 0) return [240, 232, 220];
  const rs = samples.map((s) => s[0]).sort((a, b) => a - b);
  const gs = samples.map((s) => s[1]).sort((a, b) => a - b);
  const bs = samples.map((s) => s[2]).sort((a, b) => a - b);
  const mid = Math.floor(samples.length / 2);
  return [rs[mid], gs[mid], bs[mid]];
}

/**
 * Estimate uniform background color from border pixels of the image.
 */
function estimateBackgroundRGB(data, width, height) {
  const samples = [];
  const step = Math.max(1, Math.floor(Math.min(width, height) / 40));
  for (let x = 0; x < width; x += step) {
    for (const y of [2, 6, Math.floor(height * 0.12)]) {
      const idx = (y * width + x) * 4;
      samples.push([data[idx], data[idx + 1], data[idx + 2]]);
    }
  }
  for (let y = 0; y < Math.floor(height * 0.55); y += step) {
    for (const x of [2, width - 3]) {
      const idx = (y * width + x) * 4;
      samples.push([data[idx], data[idx + 1], data[idx + 2]]);
    }
  }
  return medianRGB(samples);
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

/**
 * Build a clean foreground mask inside [cropTopPct, cropBottomPct] separating the plush from background.
 */
export function segmentCrochetForeground(imageData, options = {}) {
  const { width, height, data } = imageData;
  const bgTol = options.bgTolerance ?? 36;
  const cropTop = Math.max(0, Math.min(0.85, options.cropTopPct ?? 0.22));
  const cropBottom = Math.max(cropTop + 0.1, Math.min(1.0, options.cropBottomPct ?? 0.74));
  const cropLeft = Math.max(0, Math.min(0.45, options.cropLeftPct ?? 0.14));
  const cropRight = Math.max(cropLeft + 0.2, Math.min(1.0, options.cropRightPct ?? 0.86));

  const yStart = Math.floor(cropTop * height);
  const yEnd = Math.floor(cropBottom * height);
  const xStart = Math.floor(cropLeft * width);
  const xEnd = Math.floor(cropRight * width);

  const bg = estimateBackgroundRGB(data, width, height);
  const mask = new Uint8Array(width * height);

  // Foreground mask inside crop window
  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const dBg = colorDist(r, g, b, bg[0], bg[1], bg[2]);
      if (dBg > bgTol) {
        mask[y * width + x] = 1;
      }
    }
  }

  // Find tight foreground row bounds (removing stray edge noise)
  const rowBounds = [];
  let minFgY = yEnd;
  let maxFgY = yStart;
  let maxRowWidth = 0;

  for (let y = yStart; y < yEnd; y++) {
    // Find longest horizontal foreground run in center area (ignores stray side finger pixels)
    let bestRunLen = 0;
    let bestL = xEnd;
    let bestR = xStart;
    let curL = -1;
    let gap = 0;

    for (let x = xStart; x < xEnd; x++) {
      if (mask[y * width + x]) {
        if (curL === -1) curL = x;
        gap = 0;
        const len = x - curL + 1;
        if (len > bestRunLen) {
          bestRunLen = len;
          bestL = curL;
          bestR = x;
        }
      } else {
        gap++;
        if (gap > 3) curL = -1;
      }
    }

    if (bestRunLen >= Math.max(6, (xEnd - xStart) * 0.08)) {
      rowBounds[y] = { left: bestL, right: bestR, width: bestRunLen };
      if (y < minFgY) minFgY = y;
      if (y > maxFgY) maxFgY = y;
      if (bestRunLen > maxRowWidth) maxRowWidth = bestRunLen;
    }
  }

  return {
    bg,
    mask,
    rowBounds,
    bounds: { minY: minFgY, maxY: maxFgY, maxWidthPx: maxRowWidth, cropBox: { xStart, xEnd, yStart, yEnd } }
  };
}

/**
 * Generate a rounded-multiple crochet stitch sequence transitioning smoothly from `prevCount` -> `targetCount`.
 */
function transitionNotation(prevCount, targetCount, isFirst) {
  if (isFirst || prevCount <= 0) {
    return `MR, ${targetCount} sc`;
  }
  if (targetCount === prevCount) {
    return `${targetCount} sc`;
  }
  const diff = targetCount - prevCount;
  const stitches = [];
  if (diff > 0) {
    let rem = diff;
    for (let i = 0; i < prevCount; i++) {
      const want = Math.round(((i + 1) * diff) / prevCount);
      if (want > diff - rem) {
        stitches.push('inc');
        rem--;
      } else {
        stitches.push('sc');
      }
    }
  } else {
    const decs = Math.min(-diff, Math.floor(prevCount / 2));
    const ops = decs + Math.max(0, prevCount - decs * 2);
    let placed = 0;
    for (let i = 0; i < ops; i++) {
      const want = Math.round(((i + 1) * decs) / ops);
      if (want > placed) {
        stitches.push('dec');
        placed++;
      } else {
        stitches.push('sc');
      }
    }
  }
  return formatStitchList(stitches);
}

/**
 * Analyze a crocheted plush photo (RGBA ImageData) and synthesize an editable 3D crochet pattern!
 */
export function analyzeCrochetPhoto(imageData, options = {}) {
  const { width, height, data } = imageData;
  const hookMm = options.hookMm ?? 5.0;
  const targetHeightCm = options.targetHeightCm ?? 6.5;

  const seg = segmentCrochetForeground(imageData, options);
  const { minY, maxY, maxWidthPx } = seg.bounds;
  const fgHeightPx = Math.max(12, maxY - minY + 1);

  // Stitch dimensions from hook size (chunky chenille/amigurumi gauge)
  const stitchW = hookMm * 1.4;
  const stitchH = stitchW * 0.86; // slight vertical compression on stuffed plush
  const targetHeightMm = targetHeightCm * 10;
  const mmPerPx = targetHeightMm / fgHeightPx;

  const numRounds = Math.max(7, Math.min(22, Math.round(targetHeightMm / stitchH)));
  const estimatedWidthCm = Math.round(((maxWidthPx * mmPerPx) / 10) * 10) / 10;

  // Sample round widths & colors slice-by-slice from top to bottom
  const rawRounds = [];
  for (let k = 0; k < numRounds; k++) {
    const t0 = k / numRounds;
    const t1 = (k + 1) / numRounds;
    const sliceY0 = Math.floor(minY + t0 * fgHeightPx);
    const sliceY1 = Math.max(sliceY0 + 1, Math.floor(minY + t1 * fgHeightPx));
    const midY = Math.floor((sliceY0 + sliceY1) * 0.5);

    // Average width across slice scanlines
    let wSum = 0;
    let wCount = 0;
    let avgL = 0;
    let avgR = 0;
    for (let y = sliceY0; y < sliceY1; y++) {
      const rb = seg.rowBounds[y];
      if (rb) {
        wSum += rb.width;
        avgL += rb.left;
        avgR += rb.right;
        wCount++;
      }
    }
    const sliceWidthPx = wCount > 0 ? wSum / wCount : maxWidthPx * 0.4;
    const leftX = wCount > 0 ? Math.round(avgL / wCount) : Math.round(width * 0.4);
    const rightX = wCount > 0 ? Math.round(avgR / wCount) : Math.round(width * 0.6);

    // Convert silhouette width to circumference stitch count
    const diamMm = sliceWidthPx * mmPerPx;
    const circMm = Math.PI * diamMm;
    let estCount = Math.round(circMm / stitchW);

    // Sample Left, Center, Right yarn colors inside this slice (ignoring dark glossy safety-eye pixels)
    const leftSamples = [];
    const centerSamples = [];
    const rightSamples = [];
    const span = Math.max(4, rightX - leftX);

    for (let y = sliceY0; y < sliceY1; y++) {
      const rb = seg.rowBounds[y];
      if (!rb) continue;
      for (let x = rb.left; x <= rb.right; x++) {
        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < 36) continue; // skip glossy black eyes & deep crevices

        const u = (x - rb.left) / Math.max(1, rb.width);
        if (u < 0.22) leftSamples.push([r, g, b]);
        else if (u > 0.78) rightSamples.push([r, g, b]);
        else if (u > 0.30 && u < 0.70) centerSamples.push([r, g, b]);
      }
    }

    const colL = findNearestYarnColor(...medianRGB(leftSamples.length ? leftSamples : centerSamples));
    const colC = findNearestYarnColor(...medianRGB(centerSamples.length ? centerSamples : leftSamples));
    const colR = findNearestYarnColor(...medianRGB(rightSamples.length ? rightSamples : centerSamples));

    // Measure horizontal fraction of center color when flanks share a distinct hood/side color
    let hasFaceWindow = false;
    let centerFraction = 0.35;
    if (colL.name === colR.name && colC.name !== colL.name && centerSamples.length > 6) {
      const midRowRgb = medianRGB(centerSamples);
      const flankRgb = medianRGB([...leftSamples, ...rightSamples]);
      let matchCenter = 0;
      let totalMid = 0;
      for (let y = sliceY0; y < sliceY1; y++) {
        const rb = seg.rowBounds[y];
        if (!rb) continue;
        for (let x = rb.left; x <= rb.right; x++) {
          const idx = (y * width + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          if (0.299 * r + 0.587 * g + 0.114 * b < 36) continue;
          totalMid++;
          const dc = colorDist(r, g, b, midRowRgb[0], midRowRgb[1], midRowRgb[2]);
          const df = colorDist(r, g, b, flankRgb[0], flankRgb[1], flankRgb[2]);
          if (dc < df) matchCenter++;
        }
      }
      if (totalMid > 0) {
        const linearFrac = Math.min(0.92, Math.max(0.20, matchCenter / totalMid));
        // Orthographic projection: visible projected chord fraction ≈ sin(theta_half)
        const halfAngle = Math.asin(linearFrac);
        centerFraction = Math.min(0.55, Math.max(0.22, halfAngle / Math.PI));
        hasFaceWindow = true;
      }
    }

    rawRounds.push({
      roundNum: k + 1,
      midY,
      sliceWidthPx,
      estCount,
      colL,
      colC,
      colR,
      hasFaceWindow,
      centerFraction
    });
  }

  // Smooth & snap stitch counts to clean amigurumi shaping increments (6, 12, 18, 24, 30, 36, 42...)
  const snap6 = (n) => Math.max(6, Math.min(48, Math.round(n / 6) * 6));
  const counts = rawRounds.map((r) => snap6(r.estCount));
  counts[0] = 6;
  if (counts.length >= 2) counts[1] = 12;
  if (counts.length >= 3 && counts[2] > 18) counts[2] = 18;
  // Close bottom smoothly if bottom round tapered below half max width
  const maxSt = Math.max(...counts);
  if (rawRounds[rawRounds.length - 1].sliceWidthPx < maxWidthPx * 0.65) {
    counts[counts.length - 1] = 6;
    if (counts.length >= 3) counts[counts.length - 2] = Math.min(counts[counts.length - 2], 12);
  }

  // Enforce max +/-6 jump per round so crochet transitions remain physically valid
  for (let i = 1; i < counts.length; i++) {
    const delta = counts[i] - counts[i - 1];
    if (delta > 6) counts[i] = counts[i - 1] + 6;
    if (delta < -6) counts[i] = Math.max(6, counts[i - 1] - 6);
  }

  // Detect dark glossy safety eyes in upper-mid region
  let eyeCount = 0;
  let eyeMinX = width;
  let eyeMaxX = 0;
  let eyeYSum = 0;
  for (let y = Math.floor(minY + fgHeightPx * 0.22); y < Math.floor(minY + fgHeightPx * 0.68); y++) {
    const rb = seg.rowBounds[y];
    if (!rb) continue;
    for (let x = Math.floor(rb.left + rb.width * 0.18); x <= Math.floor(rb.right - rb.width * 0.18); x++) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum < 34) {
        eyeCount++;
        eyeYSum += y;
        if (x < eyeMinX) eyeMinX = x;
        if (x > eyeMaxX) eyeMaxX = x;
      }
    }
  }
  const hasDetectedEyes = eyeCount >= 12;
  const eyeMm = hasDetectedEyes ? (hookMm >= 4.5 ? 8 : 8) : 8;

  // Format into clean Crochet3D Studio pattern text
  const lines = [
    `Scanned Crochet Plush (${hookMm}mm hook, ${eyeMm}mm eyes)`,
    '',
    `Body (top-down):`
  ];

  for (let i = 0; i < rawRounds.length; i++) {
    const r = rawRounds[i];
    const target = counts[i];
    const prev = i === 0 ? 0 : counts[i - 1];

    if (r.hasFaceWindow && target >= 18 && prev === target) {
      const frontSt = Math.max(4, Math.min(target - 6, Math.round(target * r.centerFraction)));
      const rem = target - frontSt;
      const leftSt = Math.floor(rem / 2);
      const rightSt = rem - leftSt;
      lines.push(`R${r.roundNum}: ${leftSt} sc [${r.colL.name}], ${frontSt} sc [${r.colC.name}], ${rightSt} sc [${r.colL.name}] (${target})`);
    } else if (r.hasFaceWindow && target >= 24 && i > 0) {
      // Expansion round with face window: preserve exact inc transitions while coloring center
      const notation = transitionNotation(prev, target, false);
      const frontSt = Math.max(4, Math.min(target - 6, Math.round(target * r.centerFraction)));
      const rem = target - frontSt;
      const leftSt = Math.floor(rem / 2);
      const rightSt = rem - leftSt;
      if (target - prev === 6 && target === 30) {
        lines.push(`R${r.roundNum}: (3 sc, 1 inc) x2 [${r.colL.name}], (3 sc, 1 inc) x2 [${r.colC.name}], (3 sc, 1 inc) x2 [${r.colL.name}] (30)`);
      } else {
        lines.push(`R${r.roundNum}: ${notation} (${target}) [${r.colC.name}]`);
      }
    } else {
      const notation = transitionNotation(prev, target, i === 0);
      lines.push(`R${r.roundNum}: ${notation} (${target}) [${r.colC.name}]`);
    }
  }

  return {
    pattern: lines.join('\n'),
    segmentation: seg,
    rounds: rawRounds.map((r, i) => ({ ...r, snappedCount: counts[i] })),
    metrics: {
      numRounds,
      maxStitches: maxSt,
      estimatedWidthCm,
      hasDetectedEyes,
      eyeRoundApprox: hasDetectedEyes
        ? Math.max(1, Math.min(numRounds, Math.round((((eyeYSum / eyeCount) - minY) / fgHeightPx) * numRounds)))
        : null
    }
  };
}
