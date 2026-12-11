import { extractColorList, resolveColor } from './colors.js';

const DEFAULT_PART_COLOR = { name: 'Cream', hex: '#f4ead8' };

/**
 * Strip bullet markers and video timestamps like (0:57) or (2:41-8:30).
 */
function cleanLine(raw) {
  return raw
    .replace(/^\s*[•◦▪▫●○\-*]+\s*/, '')
    .replace(/\(\s*\d{1,2}:\d{2}(?:\s*[-–—]\s*\d{1,2}:\d{2})?\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Determine semantic part role from part title for default orientation & assembly.
 */
function inferPartRole(name) {
  const s = name
    .toLowerCase()
    .replace(/\b(top[- ]?down|bottom[- ]?up)\b/g, '')
    .trim();
  if (/\b(base|liner|cup|capacillo|pot|trunk)\b/.test(s)) return 'base';
  if (/\b(head|cabeza|frosting|cap|dome)\b/.test(s)) return 'head';
  if (/\b(body|torso)\b/.test(s)) return 'body';
  if (/\b(ear|oreja|ears|orejas)\b/.test(s)) return 'ear';
  if (/\b(arm|brazo|arms|brazos|hand|wing)\b/.test(s)) return 'arm';
  if (/\b(leg|pierna|legs|piernas|foot|feet|patita)\b/.test(s)) return 'leg';
  if (/\b(snout|muzzle|nose|hocico|tail|cola)\b/.test(s)) return 'snout';
  return 'generic';
}

/**
 * Build an evenly distributed list of stitches going from `prevCount` to `targetCount`.
 * Example: 12 -> 18 produces [(1 sc, 1 inc) x6].
 */
function synthesizeTransitionStitches(prevCount, targetCount, stitchType = 'sc') {
  const baseType = stitchType === 'hdc' || stitchType === 'dc' ? stitchType : 'sc';
  const incType = baseType === 'hdc' ? 'hdc_inc' : baseType === 'dc' ? 'dc_inc' : 'inc';
  const decType = baseType === 'hdc' ? 'hdc_dec' : baseType === 'dc' ? 'dc_dec' : 'dec';

  if (prevCount <= 0 || targetCount === prevCount) {
    return Array(Math.max(1, targetCount)).fill(baseType);
  }

  const diff = targetCount - prevCount;
  if (diff > 0) {
    // Distribute `diff` increases across `prevCount` source stitches
    // Note: if targetCount > 2 * prevCount, repeat increases cleanly
    const stitches = [];
    let remainingInc = diff;
    for (let i = 0; i < prevCount; i++) {
      const targetSoFar = Math.round(((i + 1) * diff) / prevCount);
      const addedHere = targetSoFar - (diff - remainingInc);
      if (addedHere >= 1) {
        stitches.push(incType);
        remainingInc--;
        for (let extra = 1; extra < addedHere; extra++) {
          stitches.push(incType);
          remainingInc--;
        }
      } else {
        stitches.push(baseType);
      }
    }
    return stitches;
  }

  // Decreases: diff < 0 -> `decCount` decreases consume 2 source stitches each
  const decCount = Math.min(-diff, Math.floor(prevCount / 2));
  const plainCount = Math.max(0, prevCount - decCount * 2);
  const totalOps = decCount + plainCount;
  const stitches = [];
  let decPlaced = 0;
  for (let i = 0; i < totalOps; i++) {
    const targetDecSoFar = Math.round(((i + 1) * decCount) / totalOps);
    if (targetDecSoFar > decPlaced) {
      stitches.push(decType);
      decPlaced++;
    } else {
      stitches.push(baseType);
    }
  }
  return stitches;
}

/**
 * Format a stitch array into concise crochet notation like "(2 sc, 1 inc) x6".
 */
export function formatStitchList(stitches) {
  if (!stitches || stitches.length === 0) return '—';
  // Group identical stitches run-length first
  const runs = [];
  for (const st of stitches) {
    const label = st.replace('_inc', ' inc').replace('_dec', ' dec').replace('slst', 'sl st');
    if (runs.length && runs[runs.length - 1].label === label) {
      runs[runs.length - 1].count++;
    } else {
      runs.push({ label, count: 1 });
    }
  }
  if (runs.length === 1) {
    return `${runs[0].count} ${runs[0].label}`;
  }
  // Try detecting periodic pattern of length 2..6
  for (let period = 2; period <= Math.min(6, Math.floor(stitches.length / 2)); period++) {
    if (stitches.length % period !== 0) continue;
    const reps = stitches.length / period;
    if (reps < 2) continue;
    let periodic = true;
    for (let i = period; i < stitches.length; i++) {
      if (stitches[i] !== stitches[i % period]) {
        periodic = false;
        break;
      }
    }
    if (periodic) {
      const subRuns = [];
      for (let i = 0; i < period; i++) {
        const label = stitches[i].replace('_inc', ' inc').replace('_dec', ' dec').replace('slst', 'sl st');
        if (subRuns.length && subRuns[subRuns.length - 1].label === label) {
          subRuns[subRuns.length - 1].count++;
        } else {
          subRuns.push({ label, count: 1 });
        }
      }
      const inner = subRuns.map((r) => `${r.count} ${r.label}`).join(', ');
      return `(${inner}) x${reps}`;
    }
  }
  return runs.map((r) => `${r.count} ${r.label}`).join(', ');
}

function stitchStats(st) {
  switch (st) {
    case 'inc':
    case 'hdc_inc':
    case 'dc_inc':
      return { consumed: 1, produced: 2 };
    case 'dec':
    case 'hdc_dec':
    case 'dc_dec':
      return { consumed: 2, produced: 1 };
    case 'ch':
      return { consumed: 0, produced: 1 };
    default:
      return { consumed: 1, produced: 1 };
  }
}

/**
 * Parse a flat sequence of stitch tokens like "2 sc, 1 inc" or "6 inc" or "36 sc".
 * Also supports color shorthand like "10 Purple" (parsed as 10 sc).
 */
function parseSimpleTokenList(expr) {
  const stitches = [];
  const clean = expr
    .replace(/\b(MR|Magic Ring|AM)\b/gi, '')
    .replace(/\b(BLO|FLO|Back loops? only|Front loops? only)\b/gi, '')
    .replace(/\b(sl\s*st|slst)\b/gi, 'slst')
    .replace(/\bhdc\s*inc\b/gi, 'hdc_inc')
    .replace(/\bhdc\s*dec\b/gi, 'hdc_dec')
    .replace(/\bdc\s*inc\b/gi, 'dc_inc')
    .replace(/\bdc\s*dec\b/gi, 'dc_dec')
    .replace(/\b(sc2tog|inv\s*dec)\b/gi, 'dec')
    .replace(/\bhdc2tog\b/gi, 'hdc_dec')
    .replace(/\bdc2tog\b/gi, 'dc_dec');

  const parts = clean.split(/[,+]+/).map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    // Match optional count + stitch type, e.g., "3 sc", "inc", "6 inc", "1 dec"
    const m = part.match(/^(\d+)?\s*(sc|inc|dec|hdc_inc|hdc_dec|hdc|dc_inc|dc_dec|dc|tr|slst|ch)\b/i);
    if (m) {
      const count = m[1] ? parseInt(m[1], 10) : 1;
      const type = m[2].toLowerCase();
      for (let i = 0; i < count; i++) stitches.push(type);
      continue;
    }
    // Match stitch type followed by xN, e.g., "inc x6" or "sc x 30"
    const mRev = part.match(/^(sc|inc|dec|hdc_inc|hdc_dec|hdc|dc_inc|dc_dec|dc|tr|slst|ch)\s*[x*×]\s*(\d+)\b/i);
    if (mRev) {
      const type = mRev[1].toLowerCase();
      const count = parseInt(mRev[2], 10);
      for (let i = 0; i < count; i++) stitches.push(type);
      continue;
    }
    // Match "10 Purple" -> 10 sc
    const mColorCount = part.match(/^(\d+)\s+([a-zA-Z]+)$/);
    if (mColorCount && resolveColor(mColorCount[2])) {
      const count = parseInt(mColorCount[1], 10);
      for (let i = 0; i < count; i++) stitches.push('sc');
    }
  }
  return stitches;
}

/**
 * Parse a full single-round crochet expression with multiplier groups like "(2 sc, 1 inc) x6" or "6x (sc, inc)".
 */
function parseRoundExpression(expr) {
  let working = expr.trim();
  const stitches = [];

  // Prefix multiplier: 6x (2 sc, 1 inc)
  working = working.replace(/(\d+)\s*[x*×]\s*[([]([^)\]]+)[)\]]/gi, (_, repStr, inner) => {
    const reps = parseInt(repStr, 10);
    const groupSt = parseSimpleTokenList(inner);
    const expanded = [];
    for (let i = 0; i < reps; i++) expanded.push(...groupSt);
    return expanded.map((s) => `1 ${s}`).join(', ');
  });

  // Suffix multiplier: (2 sc, 1 inc) x6  or [sc, inc]*6
  working = working.replace(/[([]([^)\]]+)[)\]]\s*[x*×]?\s*(\d+)\b/gi, (full, inner, repStr) => {
    // Guard against parenthesized declared stitch counts like "(12)" at end of line
    if (/^\d+$/.test(inner.trim())) return full;
    const reps = parseInt(repStr, 10);
    const groupSt = parseSimpleTokenList(inner);
    if (groupSt.length === 0) return full;
    const expanded = [];
    for (let i = 0; i < reps; i++) expanded.push(...groupSt);
    return expanded.map((s) => `1 ${s}`).join(', ');
  });

  // Also support "(2 sc, 1 inc) 6x"
  working = working.replace(/[([]([^)\]]+)[)\]]\s*(\d+)\s*[x*×]\b/gi, (full, inner, repStr) => {
    if (/^\d+$/.test(inner.trim())) return full;
    const reps = parseInt(repStr, 10);
    const groupSt = parseSimpleTokenList(inner);
    if (groupSt.length === 0) return full;
    const expanded = [];
    for (let i = 0; i < reps; i++) expanded.push(...groupSt);
    return expanded.map((s) => `1 ${s}`).join(', ');
  });

  stitches.push(...parseSimpleTokenList(working));
  return stitches;
}

/**
 * Extract declared total count like "(18)" at the end of a round expression.
 */
function extractDeclaredCount(expr) {
  // Look for trailing (N) not preceded by R or x
  const m = expr.match(/\(\s*(\d+)\s*(?:sts?|stitches?)?\s*\)\s*\.?$/i);
  if (m) return parseInt(m[1], 10);
  return null;
}

/**
 * Extract loop mode ('BLO' | 'FLO' | 'both') and primary stitch family ('sc' | 'hdc' | 'dc' | 'tr').
 */
function detectModifiers(text) {
  let loopMode = 'both';
  if (/\b(BLO|Back loops?\s*only)\b/i.test(text)) loopMode = 'BLO';
  else if (/\b(FLO|Front loops?\s*only)\b/i.test(text)) loopMode = 'FLO';

  let primaryStitch = 'sc';
  if (/\bhdc\b/i.test(text)) primaryStitch = 'hdc';
  else if (/\bdc\b/i.test(text)) primaryStitch = 'dc';
  else if (/\btr\b/i.test(text)) primaryStitch = 'tr';

  const isMR = /\b(MR|Magic\s*Ring|AM)\b/i.test(text);
  return { loopMode, primaryStitch, isMR };
}

/**
 * Extract color change information from a line, returning single color or ordered list.
 */
function detectLineColors(text) {
  // Explicit bracket/tag color like [Turquoise], @Cream, (color: Lilac)
  const changeListMatch = text.match(/(?:change\s*colors?|colors?)\s*:\s*([^)]+)/i);
  if (changeListMatch) {
    const list = extractColorList(changeListMatch[1]);
    if (list.length) return list;
  }
  const bracketMatches = [...text.matchAll(/\[([^\]]+)\]/g)];
  for (const bm of bracketMatches) {
    const list = extractColorList(bm[1]);
    if (list.length) return list;
  }
  const atMatches = [...text.matchAll(/@([a-zA-Z0-9#_-]+)/g)];
  for (const am of atMatches) {
    const col = resolveColor(am[1]);
    if (col) return [col];
  }
  const parenColor = text.match(/\(([^)]*(?:yarn|color|turquoise|lilac|fuchsia|cream|aqua|pink|yellow|coral|blue|green|brown|white|black|purple|lime|peach|red|turquesa|lila|fiusha|crudo)[^)]*)\)/i);
  if (parenColor) {
    const list = extractColorList(parenColor[1]);
    if (list.length) return list;
  }
  const single = resolveColor(text);
  return single ? [single] : [];
}

function splitOutsideParens(str) {
  const out = [];
  let cur = '';
  let depth = 0;
  for (const ch of str) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/**
 * Parse a single round expression with multiple in-round color segments,
 * e.g. "10 sc [Purple], 10 sc [Peach], 10 sc [Purple]" or "[Purple] 10 sc, [Peach] 10 sc".
 */
function parseMultiColorRound(rawExpr, defaultColor) {
  const tokens = splitOutsideParens(rawExpr);
  const seenColors = new Set();
  for (const tok of tokens) {
    const c = detectLineColors(tok);
    if (c.length > 0) seenColors.add(c[0].name);
  }
  if (seenColors.size < 2) return null;

  const allStitches = [];
  const stitchColors = [];
  let runningColor = defaultColor;

  for (const tok of tokens) {
    const segColors = detectLineColors(tok);
    if (segColors.length > 0) runningColor = segColors[0];

    const cleanTok = tok
      .replace(/\[[^\]]+\]/g, '')
      .replace(/@[a-zA-Z0-9#_-]+/g, '')
      .trim();

    if (!cleanTok) continue;
    const segStitches = parseRoundExpression(cleanTok);
    for (const st of segStitches) {
      allStitches.push(st);
      stitchColors.push(runningColor);
    }
  }

  return allStitches.length > 0 ? { stitches: allStitches, stitchColors } : null;
}

/**
 * Expand a single instruction line into one or more validated round objects.
 */
function expandLineToRounds(line, prevCount, nextRoundIndex, currentColor) {
  const rounds = [];
  let text = line.trim();

  // Check round label prefix: "R1:", "R1-5:", "R6-end:", "Rnd 3:", "Row 2-4:"
  let startRound = nextRoundIndex;
  let endRound = null;
  let isOpenEnd = false;

  const prefixMatch = text.match(/^(?:R(?:nd|ow|ound)?\.?\s*)(\d+)(?:\s*[-–—to]+\s*(\d+|end))?\s*[:.]\s*(.*)$/i);
  if (prefixMatch) {
    startRound = parseInt(prefixMatch[1], 10);
    if (prefixMatch[2]) {
      if (prefixMatch[2].toLowerCase() === 'end') isOpenEnd = true;
      else endRound = parseInt(prefixMatch[2], 10);
    }
    text = prefixMatch[3].trim();
  }

  const { loopMode, primaryStitch, isMR } = detectModifiers(text);
  const lineColors = detectLineColors(text);
  const activeColor = lineColors[0] || currentColor || DEFAULT_PART_COLOR;

  // Strip color annotations before parsing single-color stitch tokens
  let stitchText = text
    .replace(/\[[^\]]+\]/g, '')
    .replace(/@[a-zA-Z0-9#_-]+/g, '')
    .replace(/\((?:[^)]*(?:change\s*colors?|color|yarn|turquoise|lilac|fuchsia|cream|aqua|pink|yellow|coral|blue|green|brown|white|black|purple|lime|peach|red|turquesa|lila|fiusha|crudo)[^)]*)\)/gi, '')
    .trim();

  // Check for single-line mid-round tapestry colorwork
  if (!isOpenEnd && !endRound && !text.includes('->')) {
    const declaredMulti = extractDeclaredCount(text);
    const strippedText = declaredMulti !== null
      ? text.replace(/\(\s*\d+\s*(?:sts?|stitches?)?\s*\)\s*\.?$/i, '').trim()
      : text;
    const multi = parseMultiColorRound(strippedText, activeColor);
    if (multi) {
      rounds.push(buildRoundRecord({
        roundNum: startRound,
        stitches: multi.stitches,
        stitchColors: multi.stitchColors,
        prevCount,
        isMR,
        loopMode,
        color: multi.stitchColors[0] || activeColor,
        raw: line,
        declared: declaredMulti
      }));
      return rounds;
    }
  }

  // Case A: "R6-end: Back loops only, hdc (change colors: Turquoise, Lilac, Fuchsia)"
  // or "R6-11: BLO, hdc [Turquoise, Lilac, Fuchsia]" or "R6-11: BLO, 30 hdc [...]"
  const hasExplicitCount = /\d/.test(stitchText.replace(/\b2\s*tog\b/gi, ''));
  const parsedDirectCheck = hasExplicitCount ? parseRoundExpression(stitchText) : [];
  if ((isOpenEnd || (endRound && endRound > startRound)) && (stitchText.includes('->') === false)) {
    const totalColors = Math.max(1, lineColors.length);
    const totalRounds = isOpenEnd
      ? (lineColors.length > 1 ? lineColors.length * 2 : 4)
      : (endRound - startRound + 1);

    const perRoundCount = parsedDirectCheck.length > 1
      ? parsedDirectCheck.reduce((acc, s) => acc + stitchStats(s).produced, 0)
      : (prevCount || 30);

    for (let i = 0; i < totalRounds; i++) {
      const colorIdx = Math.min(totalColors - 1, Math.floor((i * totalColors) / totalRounds));
      const roundColor = lineColors.length > 0 ? lineColors[colorIdx] : activeColor;
      const stitches = parsedDirectCheck.length > 1
        ? [...parsedDirectCheck]
        : Array(perRoundCount).fill(primaryStitch);

      const roundLoop = i === 0 ? loopMode : 'both';
      const roundNum = startRound + i;
      rounds.push(buildRoundRecord({
        roundNum,
        stitches,
        prevCount: i === 0 ? prevCount : rounds[i - 1].count,
        isMR: i === 0 && isMR,
        loopMode: roundLoop,
        color: roundColor,
        raw: line,
        declared: null
      }));
    }
    return rounds;
  }

  // Case B: Arrow chains & "more rows of N" shorthand!
  // Examples:
  // "MR, 6 sc -> 12 -> 18 -> 24 -> 24 sc"
  // "MR, 4 sc -> 6 (R2) -> 9 (R3)"
  // "MR, 7 sc, 4 more rows of 7 sc"
  // "MR, 5 sc -> 10 (R2) -> 2 rows of 10 sc"
  if (/->|\bmore\s+rows?\s+of\b|\brows?\s+of\b/i.test(stitchText)) {
    const segments = stitchText.split(/\s*->\s*/);
    let runningPrev = prevCount;
    let rNum = startRound;

    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      let seg = segments[sIdx].trim();

      // Handle "MR, 7 sc, 4 more rows of 7 sc"
      const moreMatch = seg.match(/^(.*?)[,;]\s*(\d+)\s+(?:more\s+)?(?:rows?|rounds?|rnds?)\s+(?:of\s+)?(.+)$/i);
      if (moreMatch) {
        const firstPart = moreMatch[1].trim();
        const extraRows = parseInt(moreMatch[2], 10);
        const repeatPart = moreMatch[3].trim();

        const firstSt = parseRoundExpression(firstPart);
        const firstCount = firstSt.reduce((acc, st) => acc + stitchStats(st).produced, 0) || runningPrev || 6;
        const firstFinalSt = firstSt.length > 0 ? firstSt : synthesizeTransitionStitches(runningPrev, firstCount, primaryStitch);
        rounds.push(buildRoundRecord({
          roundNum: rNum++,
          stitches: firstFinalSt,
          prevCount: runningPrev,
          isMR: sIdx === 0 && isMR,
          loopMode: sIdx === 0 ? loopMode : 'both',
          color: activeColor,
          raw: line,
          declared: null
        }));
        runningPrev = rounds[rounds.length - 1].count;

        const repSt = parseRoundExpression(repeatPart);
        const repCount = repSt.reduce((acc, st) => acc + stitchStats(st).produced, 0) || runningPrev;
        for (let k = 0; k < extraRows; k++) {
          const stList = repSt.length > 0 ? [...repSt] : synthesizeTransitionStitches(runningPrev, repCount, primaryStitch);
          rounds.push(buildRoundRecord({
            roundNum: rNum++,
            stitches: stList,
            prevCount: runningPrev,
            isMR: false,
            loopMode: 'both',
            color: activeColor,
            raw: line,
            declared: null
          }));
          runningPrev = rounds[rounds.length - 1].count;
        }
        continue;
      }

      // Handle "2 rows of 10 sc" as its own arrow segment
      const rowsOfMatch = seg.match(/^(\d+)\s+(?:more\s+)?(?:rows?|rounds?|rnds?)\s+(?:of\s+)?(.+)$/i);
      if (rowsOfMatch) {
        const extraRows = parseInt(rowsOfMatch[1], 10);
        const repeatPart = rowsOfMatch[2].trim();
        const repSt = parseRoundExpression(repeatPart);
        const repCount = repSt.reduce((acc, st) => acc + stitchStats(st).produced, 0) || runningPrev;
        for (let k = 0; k < extraRows; k++) {
          const stList = repSt.length > 0 ? [...repSt] : synthesizeTransitionStitches(runningPrev, repCount, primaryStitch);
          rounds.push(buildRoundRecord({
            roundNum: rNum++,
            stitches: stList,
            prevCount: runningPrev,
            isMR: false,
            loopMode: 'both',
            color: activeColor,
            raw: line,
            declared: null
          }));
          runningPrev = rounds[rounds.length - 1].count;
        }
        continue;
      }

      // Remove round marker "(R2)", "(R3)" inside arrow segment
      seg = seg.replace(/\(\s*R\d+\s*\)/gi, '').trim();

      // Either full stitch expression ("MR, 6 sc") or plain target number ("12", "24 sc")
      const numOnly = seg.match(/^(\d+)\s*(sc|hdc|dc|tr)?$/i);
      let stitches;
      if (numOnly) {
        const target = parseInt(numOnly[1], 10);
        const stType = (numOnly[2] || primaryStitch).toLowerCase();
        stitches = synthesizeTransitionStitches(runningPrev, target, stType);
      } else {
        stitches = parseRoundExpression(seg);
        if (stitches.length === 0) {
          const fallbackNum = seg.match(/(\d+)/);
          const target = fallbackNum ? parseInt(fallbackNum[1], 10) : (runningPrev || 6);
          stitches = synthesizeTransitionStitches(runningPrev, target, primaryStitch);
        }
      }

      rounds.push(buildRoundRecord({
        roundNum: rNum++,
        stitches,
        prevCount: runningPrev,
        isMR: sIdx === 0 && isMR,
        loopMode: sIdx === 0 ? loopMode : 'both',
        color: activeColor,
        raw: line,
        declared: null
      }));
      runningPrev = rounds[rounds.length - 1].count;
    }
    return rounds;
  }

  // Case C: Single round expression (e.g., "R3: (1 sc, 1 inc) x6 (18)" or "R10: 36 sc")
  const declared = extractDeclaredCount(stitchText);
  const exprWithoutDeclared = declared !== null
    ? stitchText.replace(/\(\s*\d+\s*(?:sts?|stitches?)?\s*\)\s*\.?$/i, '').trim()
    : stitchText;

  const singleHasCount = /\d/.test(exprWithoutDeclared.replace(/\b2\s*tog\b/gi, '')) || /\binc\b|\bdec\b/i.test(exprWithoutDeclared);
  let stitches = singleHasCount ? parseRoundExpression(exprWithoutDeclared) : [];
  if (stitches.length === 0 && declared !== null) {
    stitches = synthesizeTransitionStitches(prevCount, declared, primaryStitch);
  }
  if (stitches.length === 0 && prevCount > 0 && /\b(sc|hdc|dc|tr|slst)\b/i.test(exprWithoutDeclared)) {
    stitches = Array(prevCount).fill(primaryStitch);
  }

  if (stitches.length > 0) {
    rounds.push(buildRoundRecord({
      roundNum: startRound,
      stitches,
      prevCount,
      isMR,
      loopMode,
      color: activeColor,
      raw: line,
      declared
    }));
  }

  return rounds;
}

function buildRoundRecord({ roundNum, stitches, stitchColors = null, prevCount, isMR, loopMode, color, raw, declared }) {
  let consumed = 0;
  let produced = 0;
  for (const st of stitches) {
    const stat = stitchStats(st);
    consumed += stat.consumed;
    produced += stat.produced;
  }

  let status = 'ok';
  let validationMsg = `${produced} sts`;
  if (!isMR && prevCount > 0 && consumed !== prevCount) {
    status = 'warn';
    validationMsg = `Consumes ${consumed} of ${prevCount} sts → ${produced}`;
  } else if (declared !== null && declared !== produced) {
    status = 'error';
    validationMsg = `Count mismatch: got ${produced}, expected (${declared})`;
  }

  // Expand per-stitch colors if round has inc/dec, or keep uniform color
  let expandedColors = null;
  if (stitchColors && stitchColors.length === stitches.length) {
    expandedColors = stitchColors;
  }

  return {
    roundNum,
    stitches,
    stitchColors: expandedColors,
    count: produced,
    consumed,
    isMR,
    loopMode,
    primaryStitch: stitches.some((s) => s.startsWith('hdc'))
      ? 'hdc'
      : stitches.some((s) => s.startsWith('dc'))
        ? 'dc'
        : 'sc',
    color,
    notation: (isMR ? 'MR, ' : '') + (loopMode !== 'both' ? `${loopMode}, ` : '') + formatStitchList(stitches),
    raw,
    status,
    validationMsg
  };
}

/**
 * Parse a complete crochet pattern document into structured parts, metadata, and diagnostics.
 */
export function parseCrochetPattern(sourceText) {
  const lines = sourceText.split(/\r?\n/);

  let title = 'Custom Crochet Pattern';
  let hookMm = 3.0;
  let eyeMm = 8.0;
  let enableSprinkles = false;
  let enableCatFace = false;
  let enableButtons = false;

  // Scan top/global text for hook size, eye size, and title
  for (const raw of lines) {
    const clean = raw.trim();
    if (!clean) continue;

    const hookMatch = clean.match(/(\d+(?:\.\d+)?)\s*mm\s*(?:crochet\s*)?hook|hook\s*[:=]\s*(\d+(?:\.\d+)?)\s*mm/i);
    if (hookMatch) hookMm = parseFloat(hookMatch[1] || hookMatch[2]);

    const eyeMatch = clean.match(/(\d+(?:\.\d+)?)\s*mm\s*(?:safety\s*)?eyes?|eyes?\s*[:=]\s*(\d+(?:\.\d+)?)\s*mm/i);
    if (eyeMatch) eyeMm = parseFloat(eyeMatch[1] || eyeMatch[2]);

    if (/pastelillo|cakey|sprinkles/i.test(clean)) {
      enableSprinkles = true;
      enableCatFace = true;
    }
    if (/buzz|buttons/i.test(clean)) {
      enableButtons = true;
    }
    if (/@sprinkles/i.test(clean)) enableSprinkles = true;
    if (/@catface|@face/i.test(clean)) enableCatFace = true;
    if (/@buttons/i.test(clean)) enableButtons = true;
  }

  const parts = [];
  let currentPart = null;

  const createPart = (rawHeader) => {
    const multMatch = rawHeader.match(/\(\s*[x×]\s*(\d+)\s*\)|(\d+)\s*[x×]/i);
    const multiplier = multMatch ? parseInt(multMatch[1] || multMatch[2], 10) : 1;
    const cleanedName = rawHeader
      .replace(/\(\s*[x×]\s*\d+\s*\)/gi, '')
      .replace(/[:：]\s*$/, '')
      .trim();

    const headerColors = detectLineColors(rawHeader);
    const defaultColor = headerColors[0] || DEFAULT_PART_COLOR;
    const role = inferPartRole(cleanedName);

    return {
      id: `${role}_${parts.length + 1}`,
      name: cleanedName || `Part ${parts.length + 1}`,
      role,
      multiplier,
      defaultColor,
      explicitDir: /\btop[- ]?down\b|@dir:\s*down/i.test(rawHeader)
        ? 'down'
        : /\bbottom[- ]?up\b|@dir:\s*up/i.test(rawHeader)
          ? 'up'
          : null,
      rounds: []
    };
  };

  for (let idx = 0; idx < lines.length; idx++) {
    const cleaned = cleanLine(lines[idx]);
    if (!cleaned) continue;

    // Skip standalone metadata lines
    if (/^(hook|eyes?|title|notes?|materials)\s*[:=]/i.test(cleaned)) {
      if (/^title\s*[:=]\s*(.+)$/i.test(cleaned)) {
        title = cleaned.replace(/^title\s*[:=]\s*/i, '').trim();
      }
      continue;
    }

    // Detect if the very first descriptive line is a pattern title
    const looksLikeRound = /^(?:R(?:nd|ow|ound)?\.?\s*\d+|MR\b|\d+\s*(?:sc|inc|dec|hdc|dc))/i.test(cleaned);
    const colonIdx = cleaned.indexOf(':');
    const hasHeaderBeforeColon = colonIdx > 0 && !/^(?:R(?:nd|ow|ound)?\.?\s*\d+(?:\s*[-–—]\s*(?:\d+|end))?)$/i.test(cleaned.slice(0, colonIdx).trim());

    if (idx === 0 && !hasHeaderBeforeColon && !looksLikeRound) {
      title = cleaned.replace(/\s*\([^)]*mm[^)]*\)/gi, '').trim() || cleaned;
      continue;
    }

    if (hasHeaderBeforeColon) {
      const headerPart = cleaned.slice(0, colonIdx).trim();
      const remainder = cleaned.slice(colonIdx + 1).trim();

      // Ignore empty group headers like "Parts:" once next header starts, or create new part
      if (currentPart && currentPart.rounds.length === 0 && /^parts?$/i.test(currentPart.name)) {
        parts.pop();
      }

      currentPart = createPart(headerPart);
      parts.push(currentPart);

      if (remainder) {
        const lastRound = currentPart.rounds[currentPart.rounds.length - 1];
        const prevCount = lastRound ? lastRound.count : 0;
        const nextIdx = lastRound ? lastRound.roundNum + 1 : 1;
        const curColor = lastRound ? lastRound.color : currentPart.defaultColor;
        const added = expandLineToRounds(remainder, prevCount, nextIdx, curColor);
        currentPart.rounds.push(...added);
      }
      continue;
    }

    // Round line inside active part (or create default part if pattern had no header)
    if (!currentPart || /^parts?$/i.test(currentPart.name)) {
      if (currentPart && currentPart.rounds.length === 0) parts.pop();
      currentPart = createPart('Main Piece');
      parts.push(currentPart);
    }

    const lastRound = currentPart.rounds[currentPart.rounds.length - 1];
    const prevCount = lastRound ? lastRound.count : 0;
    const nextIdx = lastRound ? lastRound.roundNum + 1 : 1;
    const curColor = lastRound ? lastRound.color : currentPart.defaultColor;

    const added = expandLineToRounds(cleaned, prevCount, nextIdx, curColor);
    currentPart.rounds.push(...added);
  }

  // Clean out empty group headers like "Parts:"
  const validParts = parts.filter((p) => p.rounds.length > 0);

  // Post-process Base / Cupcake liner bottom color:
  // If R1-R5 had default Cream only because colors weren't listed until R6 BLO ("change colors: Turquoise, Lilac, Fuchsia"),
  // harmonize the bottom R1-R5 to match the first liner color (Turquoise) for an authentic cupcake liner!
  for (const part of validParts) {
    if (part.role === 'base' && part.rounds.length > 5) {
      const firstColoredAfter = part.rounds.find((r, i) => i >= 5 && r.color.name !== DEFAULT_PART_COLOR.name);
      const allBottomDefault = part.rounds.slice(0, 5).every((r) => r.color.name === DEFAULT_PART_COLOR.name);
      if (firstColoredAfter && allBottomDefault) {
        for (let i = 0; i < 5; i++) {
          part.rounds[i].color = { ...firstColoredAfter.color };
        }
      }
    }
  }

  // Compute totals
  let totalStitches = 0;
  let totalRounds = 0;
  let warnings = 0;
  let errors = 0;
  for (const p of validParts) {
    for (const r of p.rounds) {
      totalStitches += r.count * p.multiplier;
      totalRounds += 1;
      if (r.status === 'warn') warnings++;
      if (r.status === 'error') errors++;
    }
  }

  return {
    title,
    hookMm,
    eyeMm,
    enableSprinkles,
    enableCatFace,
    enableButtons,
    parts: validParts,
    stats: {
      partCount: validParts.reduce((a, p) => a + p.multiplier, 0),
      totalRounds,
      totalStitches,
      warnings,
      errors
    }
  };
}
