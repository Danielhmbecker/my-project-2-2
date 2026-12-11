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
  const s = name.toLowerCase();
  if (/\b(capullo|tail\s*tip|bud|pompon|pom-?pom)\b/.test(s)) return 'tail_tip';
  if (/\b(antenna|antennae|antena|antenas|feeler|feelers|tendril|tendrils)\b/.test(s)) return 'antenna';
  if (/\b(wing|wings|ala|alas)\b/.test(s)) return 'wing';
  if (/\b(skirt|falda|tutu|peplum|petticoat)\b/.test(s)) return 'skirt';
  if (/\b(dress\s*details?|ruffle|ruffles|scallop|frill|collar|trim|border|petal|petals|volante|calyx)\b/.test(s)) return 'trim';
  if (/\b(flower|flowers|flor|flores|blossom|daisy|rose)\b/.test(s)) return 'flower';
  if (/\b(hair|copete|bangs|fringe|mane|crest|tuft)\b/.test(s)) return 'hair';
  if (/\b(hood|capucha|beanie|hat|gorro|helmet)\b/.test(s)) return 'hood';
  if (/\b(base|liner|cup|capacillo|pot)\b/.test(s)) return 'base';
  if (/\b(body|torso|cuerpo|trunk)\b/.test(s)) return 'body';
  if (/\b(head|cabeza|frosting|dome|top)\b/.test(s)) return 'head';
  if (/\b(ear|oreja|ears|orejas)\b/.test(s)) return 'ear';
  if (/\b(arm|brazo|arms|brazos|hand)\b/.test(s)) return 'arm';
  if (/\b(leg|pierna|legs|piernas|foot|feet|patita)\b/.test(s)) return 'leg';
  if (/\b(limb|limbs|tentacle|tentacles|extremidad|extremidades|pata|patas)\b/.test(s)) return 'limb';
  if (/\b(tail|cola)\b/.test(s)) return 'tail';
  if (/\b(snout|muzzle|nose|hocico)\b/.test(s)) return 'snout';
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
    case 'skip':
      return { consumed: 1, produced: 0 };
    default:
      return { consumed: 1, produced: 1 };
  }
}

/**
 * Parse a flat sequence of stitch tokens like "2 sc, 1 inc" or "6 inc" or "36 sc" or "ch 3, skip 1, sl st".
 */
function parseSimpleTokenList(expr) {
  const stitches = [];
  const clean = expr
    .replace(/\b(MR|Magic Ring|AM)\b/gi, '')
    .replace(/\b(BLO|FLO|(?:remaining\s+)?Back loops?(?:\s*only)?|(?:remaining\s+)?Front loops?(?:\s*only)?)\b/gi, '')
    .replace(/\bhalf\s+double(?:\s+crochet)?s?\b/gi, 'hdc')
    .replace(/\bdouble(?:\s+crochet)?s?\b/gi, 'dc')
    .replace(/\bsingle(?:\s+crochet)?s?\b/gi, 'sc')
    .replace(/\btreble(?:\s+crochet)?s?\b/gi, 'tr')
    .replace(/\b(?:slip\s+stitch(?:es)?|sl\s*st|slst)\b/gi, 'slst')
    .replace(/\bchains?\b/gi, 'ch')
    .replace(/\bhdc\s*inc\b/gi, 'hdc_inc')
    .replace(/\bhdc\s*dec\b/gi, 'hdc_dec')
    .replace(/\bdc\s*inc\b/gi, 'dc_inc')
    .replace(/\bdc\s*dec\b/gi, 'dc_dec')
    .replace(/\b(sc2tog|inv\s*dec)\b/gi, 'dec')
    .replace(/\bhdc2tog\b/gi, 'hdc_dec')
    .replace(/\bdc2tog\b/gi, 'dc_dec')
    .replace(/\b(sk|skip)\b/gi, 'skip')
    .replace(/[()[\]]/g, ' ');

  const parts = clean.split(/[,+]+/).map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    // Match stitch type followed by xN first (e.g. "Inc x6", "Dec x6", "sc x 30")
    const mRev = part.match(/^(sc|inc|dec|hdc_inc|hdc_dec|hdc|dc_inc|dc_dec|dc|tr|slst|ch|skip)\s*[x*×]\s*(\d+)\b/i);
    if (mRev) {
      const type = mRev[1].toLowerCase();
      const count = parseInt(mRev[2], 10);
      for (let i = 0; i < count; i++) stitches.push(type);
      continue;
    }
    // Match "ch 3", "skip 1", "slst 2" (stitch type followed by bare count)
    const mCh = part.match(/^(ch|skip)\s+(\d+)\b/i);
    if (mCh) {
      const type = mCh[1].toLowerCase();
      const count = parseInt(mCh[2], 10);
      for (let i = 0; i < count; i++) stitches.push(type);
      continue;
    }
    // Match optional count + stitch type, e.g., "3 sc", "inc", "6 inc", "1 dec"
    const m = part.match(/^(\d+)?\s*(sc|inc|dec|hdc_inc|hdc_dec|hdc|dc_inc|dc_dec|dc|tr|slst|ch|skip)\b/i);
    if (m) {
      const count = m[1] ? parseInt(m[1], 10) : 1;
      const type = m[2].toLowerCase();
      for (let i = 0; i < count; i++) stitches.push(type);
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
  const hasBackLoops = /\b(BLO|(?:remaining\s+)?back\s+loops?(?:\s*only)?)\b/i.test(text);
  const hasFrontLoops = /\b(FLO|(?:remaining\s+)?front\s+loops?(?:\s*only)?)\b/i.test(text);
  if (hasBackLoops && !hasFrontLoops) loopMode = 'BLO';
  else if (hasFrontLoops && !hasBackLoops) loopMode = 'FLO';

  let primaryStitch = 'sc';
  if (/\bhdc\b/i.test(text)) primaryStitch = 'hdc';
  else if (/\bdc\b/i.test(text)) primaryStitch = 'dc';
  else if (/\btr\b/i.test(text)) primaryStitch = 'tr';

  const isMR = /\b(MR|Magic\s*Ring|AM)\b/i.test(text);
  return { loopMode, primaryStitch, isMR };
}

/**
 * Extract an attachment round reference like "(from R8 of body)" or "remaining front loops from R9 of body".
 */
function extractAttachRef(text) {
  const m = text.match(/\b(?:from|in|into|on)\s+(?:the\s+)?(?:remaining\s+)?(?:front|back)?\s*(?:loops?\s+(?:of|from)\s+)?R(?:nd|ow|ound)?\.?\s*(\d+)(?:\s+of\s+(?:the\s+)?([a-zA-Z]+))?/i)
    || text.match(/\bR(?:nd|ow|ound)?\.?\s*(\d+)\s+of\s+(?:the\s+)?([a-zA-Z]+)\b/i);
  if (!m) return null;
  const roundNum = parseInt(m[1], 10);
  const targetRole = m[2] ? inferPartRole(m[2]) : 'body';
  return { roundNum, targetRole: targetRole === 'generic' ? 'body' : targetRole };
}

const ROUND_PREFIX_RE = /^(?:(?:R(?:nd|ow|ound)?\.?\s*)(\d+)(?:\s*(?:[-–—]|to)\s*(?:R(?:nd|ow|ound)?\.?\s*)?(\d+|end))?(?:\s*\(([^)]*)\))?|((?:Union|Join(?:ing)?)\s+Round)(?:\s*(\d+))?)\s*[:.]\s*(.*)$/i;
const ROUND_HEADER_ONLY_RE = /^(?:R(?:nd|ow|ound)?\.?\s*\d+(?:\s*(?:[-–—]|to)\s*(?:R(?:nd|ow|ound)?\.?\s*)?(?:\d+|end))?(?:\s*\([^)]*\))?|(?:Union|Join(?:ing)?)\s+Round(?:\s*\d+)?)$/i;

const DEFAULT_COLOR_CHANGE_CYCLE = [
  { name: 'Yellow', hex: '#f5cb5c' },
  { name: 'Aqua', hex: '#63d2cb' },
  { name: 'Blue', hex: '#5d9be0' },
  { name: 'Fuchsia', hex: '#db3c89' }
];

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
  // Scan parenthesized clauses that carry color words (ignoring stitch count/repeat parens)
  const parenMatches = [...text.matchAll(/\(([^)]+)\)/g)];
  for (const pm of parenMatches) {
    if (/\b(?:sc|inc|dec|hdc|dc|tr|slst|rounds?|rows?)\b/i.test(pm[1])) continue;
    const list = extractColorList(pm[1]);
    if (list.length) return list;
  }
  const single = resolveColor(text);
  if (single) return [single];
  if (/\bwith\s+color\s+changes?\b|\bcolor\s+changes?\b/i.test(text)) {
    return DEFAULT_COLOR_CHANGE_CYCLE.map((c) => ({ ...c }));
  }
  return [];
}

/**
 * Distribute smooth stitch-count transitions across a multi-round shaping range (e.g., 24 -> 18 over 6 rounds).
 */
function buildShapedRangeCounts(prevCount, targetCount, totalRounds) {
  const counts = [];
  if (totalRounds <= 1) return [targetCount];
  if (totalRounds === 2) {
    const mid = Math.round((prevCount + targetCount) / 2);
    return [mid, targetCount];
  }

  const diff = targetCount - prevCount;
  const absDiff = Math.abs(diff);
  const holdStart = totalRounds >= 6 && absDiff <= 8 ? 2 : totalRounds >= 4 ? 1 : 0;
  const holdEnd = totalRounds >= 5 && absDiff <= 8 ? 1 : 0;
  const activeSteps = Math.max(1, totalRounds - holdStart - holdEnd);

  for (let i = 0; i < totalRounds; i++) {
    if (i < holdStart) {
      counts.push(prevCount);
    } else if (i >= holdStart + activeSteps) {
      counts.push(targetCount);
    } else {
      const stepIdx = i - holdStart + 1;
      let val = prevCount + (diff * stepIdx) / activeSteps;
      // Prefer clean even steps when total delta is even and activeSteps divides evenly
      val = diff % 2 === 0 && absDiff >= activeSteps * 2
        ? Math.round(val / 2) * 2
        : Math.round(val);
      counts.push(val);
    }
  }
  counts[totalRounds - 1] = targetCount;
  return counts;
}

/**
 * Expand a single instruction line into one or more validated round objects.
 */
function expandLineToRounds(line, prevCount, nextRoundIndex, currentColor, context = {}) {
  const rounds = [];
  let text = line.trim();

  // Check round label prefix: "R1:", "R5 (Union Round):", "Union Round:", "R7–R12:", "R6-end:", "Rnd 3:"
  let startRound = nextRoundIndex;
  let endRound = null;
  let isOpenEnd = false;
  let isUnionRound = false;

  const prefixMatch = text.match(ROUND_PREFIX_RE);
  if (prefixMatch) {
    if (prefixMatch[1]) {
      startRound = parseInt(prefixMatch[1], 10);
      if (prefixMatch[2]) {
        if (prefixMatch[2].toLowerCase() === 'end') isOpenEnd = true;
        else endRound = parseInt(prefixMatch[2], 10);
      }
      if (prefixMatch[3] && /\b(union|join)/i.test(prefixMatch[3])) {
        isUnionRound = true;
      }
    } else if (prefixMatch[4]) {
      isUnionRound = true;
      if (prefixMatch[5]) startRound = parseInt(prefixMatch[5], 10);
    }
    text = (prefixMatch[6] || '').trim();
  }

  // Detect deferred yarn change ("... then switch to Aqua yarn for body")
  let nextColor = null;
  let colorScopeText = text;
  const deferredSwitchMatch = text.match(/\bthen\s+(?:switch|change)\s+to\b(.*)$/i);
  if (deferredSwitchMatch) {
    const tailList = extractColorList(deferredSwitchMatch[1]);
    nextColor = tailList[0] || resolveColor(deferredSwitchMatch[1]) || null;
    colorScopeText = text.slice(0, deferredSwitchMatch.index).trim();
  }

  // Detect "(6 rounds)" / "(5 rows)" note in text
  const parenRoundsMatch = text.match(/\(\s*(\d+)\s*(?:rounds?|rows?|rnds?)\s*\)/i);
  const explicitParenRounds = parenRoundsMatch ? parseInt(parenRoundsMatch[1], 10) : null;

  const { loopMode, primaryStitch, isMR } = detectModifiers(colorScopeText);
  const attachRef = extractAttachRef(colorScopeText);
  const lineColors = detectLineColors(colorScopeText);
  const activeColor = lineColors[0] || currentColor || DEFAULT_PART_COLOR;

  // Strip deferred color switch, color tags, "(N rounds)", "(from R8 of body)", and introductory "Work in ...:" annotations
  let stitchText = colorScopeText
    .replace(/\[[^\]]+\]/g, '')
    .replace(/@[a-zA-Z0-9#_-]+/g, '')
    .replace(/\(\s*\d+\s*(?:rounds?|rows?|rnds?)\s*\)/gi, '')
    .replace(/\(\s*(?:from|in|into|on)\s+[^)]*\bR(?:nd|ow|ound)?\.?\s*\d+[^)]*\)/gi, '')
    .replace(/^work\s+in\s+[^:]+:\s*/i, '')
    .replace(/\((?:[^)]*(?:change\s*colors?|color|yarn|turquoise|lilac|fuchsia|carmine|carmin|cream|aqua|pink|yellow|green|coral|turquesa|lila|fiusha|crudo)[^)]*)\)/gi, '')
    .trim();

  // Detect oval foundation chain start: "MR, ch 6, return working sc along chain: 4 sc, 3 sc in last st, ..."
  let ovalChainLen = 0;
  const ovalChainMatch = stitchText.match(/\bch(?:ain)?\s*(\d+)\b[^:]*\b(?:along|around|return|other\s+side)\b[^:]*:\s*(.+)$/i);
  if (ovalChainMatch) {
    ovalChainLen = Math.max(2, parseInt(ovalChainMatch[1], 10));
    stitchText = ovalChainMatch[2].trim();
  }

  // Detect corset panel round: "Front/Back panels: Work corset top section (middle high stitches: half double, 3 double, half double)"
  if (/\bcorset\b|\bfront\s*\/\s*back\s+panels?\b/i.test(stitchText)) {
    const motifMatch = stitchText.match(/\(\s*(?:[^:)]*:\s*)?([^)]+)\)/);
    const motifSt = motifMatch ? parseSimpleTokenList(motifMatch[1]) : ['hdc', 'dc', 'dc', 'dc', 'hdc'];
    if (motifSt.length > 0) {
      const totalTarget = prevCount > 0 ? prevCount : 24;
      const numPanels = /\bfront\s*\/\s*back\b|\bfront\s+and\s+back\b/i.test(stitchText) ? 2 : 1;
      const panelSize = Math.max(motifSt.length, Math.floor(totalTarget / numPanels));
      const padTotal = Math.max(0, panelSize - motifSt.length);
      const padBefore = Math.floor(padTotal / 2);
      const padAfter = padTotal - padBefore;

      const stitches = [];
      for (let p = 0; p < numPanels; p++) {
        for (let k = 0; k < padBefore; k++) stitches.push('sc');
        stitches.push(...motifSt);
        for (let k = 0; k < padAfter; k++) stitches.push('sc');
      }
      while (stitches.length < totalTarget) stitches.push('sc');

      rounds.push(buildRoundRecord({
        roundNum: startRound,
        stitches,
        prevCount,
        isMR: false,
        loopMode,
        color: activeColor,
        nextColor,
        raw: line,
        declared: null,
        isCorset: true
      }));
      return rounds;
    }
  }

  // If no round range prefix was given, allow trailing "(N rounds)" or "work N rounds" to set range
  if (!endRound && !isOpenEnd && explicitParenRounds && explicitParenRounds > 1 && !stitchText.includes('->')) {
    endRound = startRound + explicitParenRounds - 1;
  }

  // Case 0: Cord shorthand like "ch 6, work back with sl st, repeat in 4 rows, join into cord shape"
  const cordMatch = stitchText.match(/\bch\s+(\d+)\b.*\b(?:cord|repeat\s+in\s+(\d+)\s+rows?)/i);
  if (cordMatch && !/\baround\b/i.test(stitchText)) {
    const cordLen = Math.max(2, parseInt(cordMatch[1], 10));
    const cordCols = cordMatch[2] ? Math.max(3, Math.min(8, parseInt(cordMatch[2], 10))) : 4;
    for (let i = 0; i < cordLen; i++) {
      rounds.push(buildRoundRecord({
        roundNum: startRound + i,
        stitches: Array(cordCols).fill('sc'),
        prevCount: i === 0 ? 0 : cordCols,
        isMR: i === 0,
        loopMode: 'both',
        color: activeColor,
        raw: line,
        declared: null,
        isUnionRound: false
      }));
    }
    return rounds;
  }

  // Case A-pro: Single-part prose like "MR, 8sc. Work 7 rounds with color changes"
  const proseWorkMatch = stitchText.match(/^(.*?)(?:[.;,]\s*|\s+)\bwork\s+(\d+)\s+(?:more\s+)?(?:rounds?|rows?|rnds?)\b/i);
  if (proseWorkMatch && !endRound && !isOpenEnd && !stitchText.includes('->')) {
    const baseExpr = proseWorkMatch[1].trim();
    const totalRounds = Math.max(1, parseInt(proseWorkMatch[2], 10));
    const baseSt = parseRoundExpression(baseExpr);
    const perRoundCount = baseSt.length > 0
      ? baseSt.reduce((acc, s) => acc + stitchStats(s).produced, 0)
      : (prevCount || 6);
    const repeatSt = Array(perRoundCount).fill(primaryStitch);
    const totalColors = Math.max(1, lineColors.length);

    for (let i = 0; i < totalRounds; i++) {
      const colorIdx = Math.min(totalColors - 1, Math.floor((i * totalColors) / totalRounds));
      const roundColor = lineColors.length > 0 ? lineColors[colorIdx] : activeColor;
      rounds.push(buildRoundRecord({
        roundNum: startRound + i,
        stitches: i === 0 && baseSt.length > 0 ? [...baseSt] : [...repeatSt],
        prevCount: i === 0 ? prevCount : rounds[i - 1].count,
        isMR: i === 0 && isMR,
        loopMode: i === 0 ? loopMode : 'both',
        color: roundColor,
        raw: line,
        declared: null
      }));
    }
    return rounds;
  }

  // Case A: "R6-end: Back loops only, hdc (change colors: Turquoise, Lilac, Fuchsia)"
  // or "R6-11: BLO, hdc [Turquoise, Lilac, Fuchsia]" or "R8–R9: BLO, 22 sc [Leaf Green] (22)"
  const rangeExprClean = stitchText.replace(/\(\s*\d+\s*(?:sts?|stitches?)?\s*\)\s*\.?$/i, '').trim();
  const hasExplicitCount = /\d/.test(rangeExprClean.replace(/\b2\s*tog\b/gi, ''));
  const parsedDirectCheck = hasExplicitCount ? parseRoundExpression(rangeExprClean) : [];
  if ((isOpenEnd || (endRound && endRound > startRound)) && (stitchText.includes('->') === false)) {
    const totalColors = Math.max(1, lineColors.length);
    const totalRounds = isOpenEnd
      ? (lineColors.length > 1 ? lineColors.length * 2 : 4)
      : (endRound - startRound + 1);

    const shapedMatch = parsedDirectCheck.length === 0 && !isOpenEnd && endRound > startRound
      ? rangeExprClean.match(/\b(?:back|shaping(?:\s+back)?|taper(?:ing)?|decreas(?:e|ing)|increas(?:e|ing)|down|up)\s+to\s+(\d+)\s*(?:sc|hdc|dc|tr|sts?|stitches?)?\b/i)
      : null;

    if (shapedMatch) {
      const targetCount = Math.max(3, parseInt(shapedMatch[1], 10));
      const startCnt = prevCount > 0 ? prevCount : targetCount;
      const counts = buildShapedRangeCounts(startCnt, targetCount, totalRounds);
      let runningPrev = prevCount;
      for (let i = 0; i < totalRounds; i++) {
        const colorIdx = Math.min(totalColors - 1, Math.floor((i * totalColors) / totalRounds));
        const roundColor = lineColors.length > 0 ? lineColors[colorIdx] : activeColor;
        const roundSt = synthesizeTransitionStitches(runningPrev, counts[i], primaryStitch);
        const rec = buildRoundRecord({
          roundNum: startRound + i,
          stitches: roundSt,
          prevCount: runningPrev,
          isMR: i === 0 && isMR,
          loopMode: i === 0 ? loopMode : 'both',
          color: roundColor,
          nextColor: i === totalRounds - 1 ? nextColor : null,
          raw: line,
          declared: null
        });
        rounds.push(rec);
        runningPrev = rec.count;
      }
      return rounds;
    }

    const perRoundCount = parsedDirectCheck.length > 1
      ? parsedDirectCheck.reduce((acc, s) => acc + stitchStats(s).produced, 0)
      : (prevCount || 30);
    const hasTransitionNote = /\b(?:increase|decrease|adjust|achieve)\b/i.test(text);

    for (let i = 0; i < totalRounds; i++) {
      const colorIdx = Math.min(totalColors - 1, Math.floor((i * totalColors) / totalRounds));
      const roundColor = lineColors.length > 0 ? lineColors[colorIdx] : activeColor;
      const roundPrev = i === 0 ? prevCount : rounds[i - 1].count;
      const stitches = i === 0 && !isOpenEnd && hasTransitionNote && roundPrev > 0 && roundPrev !== perRoundCount
        ? synthesizeTransitionStitches(roundPrev, perRoundCount, primaryStitch)
        : parsedDirectCheck.length > 1
          ? [...parsedDirectCheck]
          : Array(perRoundCount).fill(primaryStitch);

      // Keep BLO/FLO across explicit short ranges like "R8-R9: BLO, 22 sc" so both rounds expose front loops
      const keepLoopAcross = !isOpenEnd && totalRounds <= 2;
      const roundLoop = (i === 0 || keepLoopAcross) ? loopMode : 'both';
      const roundNum = startRound + i;
      rounds.push(buildRoundRecord({
        roundNum,
        stitches,
        prevCount: roundPrev,
        isMR: i === 0 && isMR,
        loopMode: roundLoop,
        color: roundColor,
        nextColor: i === totalRounds - 1 ? nextColor : null,
        raw: line,
        declared: null
      }));
    }
    return rounds;
  }

  // Case B: Arrow chains & "more rows of N" shorthand!
  if (/->|\bmore\s+rows?\s+of\b|\brows?\s+of\b/i.test(stitchText)) {
    const segments = stitchText.split(/\s*->\s*/);
    let runningPrev = prevCount;
    let rNum = startRound;

    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      let seg = segments[sIdx].trim();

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

      seg = seg.replace(/\(\s*R\d+\s*\)/gi, '').trim();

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

  // Case C: Single round expression (including "(motif) repeat around", Union Round, or standard single round)
  const declared = extractDeclaredCount(stitchText);
  const exprWithoutDeclared = declared !== null
    ? stitchText.replace(/\(\s*\d+\s*(?:sts?|stitches?)?\s*\)\s*\.?$/i, '').trim()
    : stitchText;

  // Check for "(motif) [repeat] around" (e.g., "(1 sc, inc) around (33)" or "(ch 3, skip 1, sl st in next) repeat around")
  const aroundMatch = exprWithoutDeclared.match(/[([]([^)\]]+)[)\]]\s*(?:repeat\s+)?around\b/i);
  if (aroundMatch) {
    const motifRaw = aroundMatch[1].trim();
    const motifSt = parseSimpleTokenList(motifRaw);
    if (motifSt.length > 0) {
      let motifConsumed = 0;
      let motifProduced = 0;
      let chCount = 0;
      for (const s of motifSt) {
        const st = stitchStats(s);
        motifConsumed += st.consumed;
        motifProduced += st.produced;
        if (s === 'ch') chCount++;
      }

      const refCount = context.refCount || prevCount || 0;
      let reps = 6;
      if (declared !== null && motifProduced > 0) {
        reps = Math.max(1, Math.round(declared / motifProduced));
      } else if (refCount > 0 && motifConsumed > 0) {
        reps = Math.max(3, Math.round(refCount / motifConsumed));
      } else if (refCount > 0 && motifProduced > 0) {
        reps = Math.max(3, Math.round(refCount / motifProduced));
      }

      const isScallop = chCount >= 2 && motifSt.includes('slst');
      const expanded = [];
      for (let i = 0; i < reps; i++) {
        for (const s of motifSt) {
          if (s !== 'skip') expanded.push(s);
        }
      }

      rounds.push(buildRoundRecord({
        roundNum: startRound,
        stitches: expanded,
        prevCount: prevCount > 0 ? prevCount : 0,
        isMR,
        loopMode,
        color: activeColor,
        raw: line,
        declared,
        isUnionRound: false,
        attachRef,
        scallopMeta: isScallop ? { count: reps, chainLen: chCount } : null
      }));
      return rounds;
    }
  }

  const singleHasCount = /\d/.test(exprWithoutDeclared.replace(/\b2\s*tog\b/gi, '')) || /\binc\b|\bdec\b/i.test(exprWithoutDeclared);
  let stitches = singleHasCount ? parseRoundExpression(exprWithoutDeclared) : [];

  // For Union Rounds with an explicit declared count (e.g., leg union round with descriptive prose), trust declared count cleanly
  if (isUnionRound && declared !== null) {
    const producedCheck = stitches.reduce((acc, s) => acc + stitchStats(s).produced, 0);
    if (producedCheck !== declared) {
      stitches = Array(declared).fill(primaryStitch);
    }
  }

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
      nextColor,
      raw: line,
      declared,
      isUnionRound,
      attachRef,
      ovalChainLen
    }));
  }

  return rounds;
}

function buildRoundRecord({
  roundNum,
  stitches,
  prevCount,
  isMR,
  loopMode,
  color,
  nextColor = null,
  raw,
  declared,
  isUnionRound = false,
  attachRef = null,
  scallopMeta = null,
  ovalChainLen = 0,
  isCorset = false,
  isShellEdge = false,
  shellMeta = null
}) {
  let consumed = 0;
  let produced = 0;
  for (const st of stitches) {
    const stat = stitchStats(st);
    consumed += stat.consumed;
    produced += stat.produced;
  }

  let status = 'ok';
  let validationMsg = `${produced} sts`;
  const effectivePrev = isUnionRound && prevCount > 0 ? prevCount * 2 : prevCount;
  if (!isMR && !isUnionRound && !scallopMeta && !isShellEdge && effectivePrev > 0 && consumed !== effectivePrev) {
    status = 'warn';
    validationMsg = `Consumes ${consumed} of ${effectivePrev} sts → ${produced}`;
  } else if (isUnionRound && effectivePrev > 0 && consumed !== effectivePrev && prevCount > 0 && consumed !== prevCount) {
    status = 'warn';
    validationMsg = `Union consumes ${consumed} sts → ${produced}`;
  } else if (declared !== null && declared !== produced) {
    status = 'error';
    validationMsg = `Count mismatch: got ${produced}, expected (${declared})`;
  }

  return {
    roundNum,
    stitches,
    count: produced,
    consumed,
    isMR,
    isUnionRound,
    attachRef,
    scallopMeta,
    ovalChainLen,
    isCorset,
    isShellEdge,
    shellMeta,
    loopMode,
    primaryStitch: stitches.some((s) => s.startsWith('hdc'))
      ? 'hdc'
      : stitches.some((s) => s.startsWith('dc'))
        ? 'dc'
        : 'sc',
    color,
    nextColor,
    notation: (isMR ? 'MR, ' : '') + (loopMode !== 'both' ? `${loopMode}, ` : '') + formatStitchList(stitches),
    raw,
    status,
    validationMsg
  };
}

const WORD_NUMS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6
};

function parseCountToken(tok) {
  if (!tok) return 1;
  const low = tok.toLowerCase();
  if (WORD_NUMS[low]) return WORD_NUMS[low];
  const n = parseInt(low, 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/**
 * Parse a single bullet line inside an "Assembly & Details:" section into structured assembly hints.
 */
function parseAssemblyLine(line, assembly) {
  const low = line.toLowerCase();

  // Safety eyes row placement & stitch separation
  if (/\b(safety\s+eyes?|eyes?)\b/.test(low)) {
    const rowBetween = line.match(/\bbetween\s+R(?:nd|ow|ound)?\.?\s*(\d+)\s+(?:and|&|-|–)\s+R(?:nd|ow|ound)?\.?\s*(\d+)/i);
    if (rowBetween) {
      assembly.eyes.rowA = parseInt(rowBetween[1], 10);
      assembly.eyes.rowB = parseInt(rowBetween[2], 10);
    }
    const sepMatch = line.match(/(\d+)\s+(?:stitches?|sts?)\s+(?:of\s+)?(?:separation|apart)/i);
    if (sepMatch) {
      assembly.eyes.separationStitches = parseInt(sepMatch[1], 10);
    }
    if (/\b(conjunctiva|white\s+thread|white\s+detail|sclera)\b/i.test(low)) {
      assembly.eyes.hasConjunctiva = true;
    }
    if (/\b(eyelash(?:es)?|lash(?:es)?|pesta[nñ]as?)\b/i.test(low)) {
      assembly.eyes.hasEyelashes = true;
    }
  }

  // Embroidered nose color, shape & row offset
  if (/\bnose\b|\bnariz\b/.test(low)) {
    const col = resolveColor(line);
    if (col) assembly.nose.color = col.hex;
    const belowMatch = line.match(/\b(one|two|1|2)\s+rows?\s+below\s+(?:the\s+)?eyes?/i);
    if (belowMatch) {
      assembly.nose.rowsBelowEyes = parseCountToken(belowMatch[1]);
    }
    if (/\bheart\b|\bcoraz[oó]n\b/i.test(low)) {
      assembly.nose.shape = 'heart';
    }
  }

  // Ears placement on head
  if (/\bears?\b|\borejas?\b/.test(low)) {
    const mrRowMatch = line.match(/\b(?:row|r)\s*(\d+)\s+from\s+(?:the\s+)?(?:magic\s+ring|mr)\b/i);
    if (mrRowMatch) {
      assembly.ears.fromMRRow = parseInt(mrRowMatch[1], 10);
    }
    if (/\btop\s+of\s+(?:the\s+)?head\b/i.test(low)) {
      assembly.ears.onTop = true;
    }
    if (/\bparallel\s+to\s+(?:the\s+)?eyes?\b/i.test(low)) {
      assembly.ears.parallelToEyes = true;
    }
  }

  // Flowers sewn to head and/or chest
  if (/\bflowers?\b|\bflores?\b/.test(low)) {
    // Split clauses like "Three sewn to the top of the head (one white, two yellow) and one yellow flower sewn to the chest."
    const clauses = line.split(/\band\b(?=[^)]*(?:\(|$))|[;.]/i).map((c) => c.trim()).filter(Boolean);
    for (const clause of clauses) {
      const cLow = clause.toLowerCase();
      let location = null;
      if (/\b(head|top|crown|cabeza)\b/.test(cLow)) location = 'head';
      else if (/\b(chest|body|pecho|front|dress)\b/.test(cLow)) location = 'chest';
      if (!location) continue;

      const found = [];
      // Look for explicit count + color pairs like "one white, two yellow" or "one yellow flower"
      const pairRe = /\b(one|two|three|four|five|six|una|uno|dos|tres|\d+)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/gi;
      for (const m of clause.matchAll(pairRe)) {
        const cnt = parseCountToken(m[1]);
        const col = resolveColor(m[2]);
        if (col) {
          for (let k = 0; k < cnt; k++) found.push(col);
        }
      }
      if (found.length === 0) {
        const list = extractColorList(clause);
        for (const col of list) found.push(col);
      }
      for (const col of found) {
        assembly.flowers.push({ location, color: col });
      }
    }
  }

  // Star / Starfish accessory notes
  if (/\b(star|starfish|estrella|estrellita)\b/.test(low)) {
    const clauses = line.split(/[.;]+/).map((c) => c.trim()).filter(Boolean);
    for (const clause of clauses) {
      if (!/\b(star|starfish|estrella|estrellita)\b/i.test(clause)) continue;
      const col = extractColorList(clause)[0]
        || resolveColor(clause)
        || { name: 'Fuchsia', hex: '#db3c89' };
      const location = /\b(chest|body|pecho)\b/i.test(clause) ? 'chest' : 'head';
      assembly.stars.push({ location, color: col });
    }
  }

  // Wings & Tail notes
  if (/\bwings?\b|\balas?\b/.test(low)) {
    assembly.wings.location = 'back';
  }
  if (/\btail\b|\bcola\b/.test(low)) {
    if (/\bback\s+bottom\b|\bbottom\s+back\b/i.test(low)) {
      assembly.tail.location = 'back_bottom';
    }
    if (/\bcapullo\b|\btip\b/i.test(low)) {
      assembly.tail.hasTip = true;
    }
  }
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
  const isDjMusic = /\bdj\s*(?:music|catnip|miausic)\b/i.test(sourceText);

  const assembly = {
    eyes: { rowA: null, rowB: null, separationStitches: null, hasConjunctiva: false, hasEyelashes: false, kawaii: false },
    nose: { color: null, shape: 'oval', rowsBelowEyes: null },
    ears: { fromMRRow: null, onTop: false, parallelToEyes: false },
    flowers: [],
    stars: [],
    wings: { location: null },
    tail: { location: null, hasTip: false }
  };

  // Scan top/global text for hook size, eye size, and title
  for (const raw of lines) {
    const clean = raw.trim();
    if (!clean) continue;

    const hookMatch = clean.match(/(\d+(?:\.\d+)?)\s*mm\s*(?:crochet\s*)?hook|hook\s*[:=]\s*(\d+(?:\.\d+)?)\s*mm/i);
    if (hookMatch) hookMm = parseFloat(hookMatch[1] || hookMatch[2]);

    const eyeMatch = clean.match(/(\d+(?:\.\d+)?)(?:\s*[-–—]\s*(\d+(?:\.\d+)?))?\s*mm\s*(?:[\w-]+\s+){0,2}?(?:safety\s*)?eyes?|eyes?\s*[:=]\s*(\d+(?:\.\d+)?)(?:\s*[-–—]\s*(\d+(?:\.\d+)?))?\s*mm/i);
    if (eyeMatch) {
      const eMin = parseFloat(eyeMatch[1] || eyeMatch[3]);
      const eMax = (eyeMatch[2] || eyeMatch[4]) ? parseFloat(eyeMatch[2] || eyeMatch[4]) : null;
      eyeMm = eMax ? (eMin + eMax) / 2 : eMin;
    }
    if (/\bkawaii\b/i.test(clean)) assembly.eyes.kawaii = true;

    if (/pastelillo|cakey|sprinkles/i.test(clean)) {
      enableSprinkles = true;
      enableCatFace = true;
    }
    if (isDjMusic || /\b(?:cat|gato|kitty|neko|gatina|adagatina|gatirena|mercat|fairy\s*cat)\b/i.test(clean)) {
      enableCatFace = true;
    }
    if (/@sprinkles/i.test(clean)) enableSprinkles = true;
    if (/@catface|@face/i.test(clean)) enableCatFace = true;
  }

  const parts = [];
  let activeParts = [];
  let titleAssigned = false;
  let inAssemblySection = false;

  const lookupRefRoundCount = (ref) => {
    if (!ref) return null;
    const host = parts.find((p) => p.role === ref.targetRole && p.rounds.length > 0)
      || parts.find((p) => (p.role === 'body' || p.role === 'base') && p.rounds.length > 0);
    if (!host) return null;
    const rd = host.rounds.find((r) => r.roundNum === ref.roundNum);
    return rd ? rd.count : (host.rounds[host.rounds.length - 1]?.count || null);
  };

  const createPart = (rawHeader, overrides = {}) => {
    const multMatch = rawHeader.match(/\(\s*[x×]\s*(\d+)\b[^)]*\)|\b[x×]\s*(\d+)\b|\b(\d+)\s*[x×]\b/i);
    const multiplier = overrides.multiplier ?? (multMatch ? parseInt(multMatch[1] || multMatch[2] || multMatch[3], 10) : 1);
    const cleanedName = overrides.name ?? rawHeader
      .replace(/\(\s*[x×]\s*\d+\s*\)/gi, '')
      .replace(/[x×]\s*\d+\s*,?\s*/gi, '')
      .replace(/\d+\s*[x×]\s*,?\s*/gi, '')
      .replace(/\(\s*,?\s*\)/g, '')
      .replace(/\(\s*,\s*/g, '(')
      .replace(/,\s*\)/g, ')')
      .replace(/[:：]\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim();

    const headerColors = detectLineColors(rawHeader);
    const defaultColor = overrides.defaultColor || headerColors[0] || DEFAULT_PART_COLOR;
    const role = overrides.role || inferPartRole(cleanedName);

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
      isUnionStart: false,
      isCord: /\bcords?\b/i.test(rawHeader),
      isScallop: false,
      attachRef: null,
      bilobedJoinIndex: null,
      rounds: []
    };
  };

  const splitHeaderParts = (rawHeader) => {
    // 1. Check slash-separated dual-role header like "Antennae/Tail Cords (x3, Leaf Green or Tender Pink)"
    const parenIdx = rawHeader.indexOf('(');
    const titlePart = parenIdx >= 0 ? rawHeader.slice(0, parenIdx).trim() : rawHeader.trim();
    const metaPart = parenIdx >= 0 ? rawHeader.slice(parenIdx).trim() : '';
    if (titlePart.includes('/')) {
      const slashSegs = titlePart.split(/\s*\/\s*/).map((s) => s.trim()).filter(Boolean);
      const roles = slashSegs.map((seg) => inferPartRole(seg));
      if (slashSegs.length === 2 && roles[0] !== 'generic' && roles[1] !== 'generic' && roles[0] !== roles[1]) {
        const headerColors = detectLineColors(metaPart || rawHeader);
        const multMatch = rawHeader.match(/\(\s*[x×]\s*(\d+)\b[^)]*\)|\b[x×]\s*(\d+)\b/i);
        const totalMult = multMatch ? parseInt(multMatch[1] || multMatch[2], 10) : 2;
        const isCordHeader = /\bcords?\b/i.test(rawHeader);
        const pairedRoles = new Set(['antenna', 'ear', 'arm', 'leg', 'wing', 'limb']);

        const m0 = pairedRoles.has(roles[0]) ? Math.max(2, totalMult - 1) : 1;
        const m1 = Math.max(1, totalMult - m0);
        const c0 = headerColors[0] || DEFAULT_PART_COLOR;
        const c1 = headerColors[1] || headerColors[0] || DEFAULT_PART_COLOR;

        const cleanSegName = (s, col) => {
          const base = s.replace(/\bcords?\b/gi, '').trim() || s;
          return `${base} (${col.name})`;
        };

        const p0 = createPart(rawHeader, {
          name: cleanSegName(slashSegs[0], c0),
          role: roles[0],
          multiplier: m0,
          defaultColor: c0
        });
        p0.isCord = isCordHeader;
        parts.push(p0);

        const p1 = createPart(rawHeader, {
          name: cleanSegName(slashSegs[1], c1),
          role: roles[1],
          multiplier: m1,
          defaultColor: c1
        });
        p1.isCord = isCordHeader;
        parts.push(p1);
        return [p0, p1];
      }
    }

    // 2. Check "&" or "and" separated headers like "Limbs (x4) & Tail (x1)"
    const segments = rawHeader.split(/\s*(?:&|\band\b)\s*/i).map((s) => s.trim()).filter(Boolean);
    if (segments.length > 1 && segments.every((seg) => /\b[x×]\s*\d+|\d+\s*[x×]/i.test(seg) || inferPartRole(seg) !== 'generic')) {
      return segments.map((seg) => {
        const p = createPart(seg);
        parts.push(p);
        return p;
      });
    }
    const p = createPart(rawHeader);
    parts.push(p);
    return [p];
  };

  const appendProseToCompoundParts = (targetParts, lineText) => {
    // Strip optional leading "R1:" prefix
    const cleanText = lineText.replace(/^R(?:nd|ow|ound)?\.?\s*\d+\s*[:.]\s*/i, '').trim();

    // Case 1: Cord-length per target prose:
    // "ch 6 (for antennae) or ch 12 (for tail), work back with sl st, repeat in 4 rows, join into cord shape."
    const chTargetMatches = [...cleanText.matchAll(/\bch\s+(\d+)\s*\(\s*(?:for\s+)?([a-zA-Z]+)\s*\)/gi)];
    if (chTargetMatches.length > 0) {
      const rowsMatch = cleanText.match(/\brepeat\s+in\s+(\d+)\s+rows?\b/i);
      const cordCols = rowsMatch ? Math.max(3, Math.min(8, parseInt(rowsMatch[1], 10))) : 4;
      const lenByTarget = chTargetMatches.map((m) => ({
        length: Math.max(2, parseInt(m[1], 10)),
        target: m[2].toLowerCase()
      }));

      for (const part of targetParts) {
        part.isCord = true;
        const partWords = part.name.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
        const matched = lenByTarget.find((c) =>
          partWords.some((w) => w === c.target || w.startsWith(c.target) || c.target.startsWith(w)) ||
          part.role === c.target ||
          `${part.role}s` === c.target ||
          (part.role === 'antenna' && c.target.startsWith('anten'))
        );
        const totalRounds = matched ? matched.length : lenByTarget[0].length;
        const startRound = part.rounds.length > 0 ? part.rounds[part.rounds.length - 1].roundNum + 1 : 1;

        for (let i = 0; i < totalRounds; i++) {
          part.rounds.push(buildRoundRecord({
            roundNum: startRound + i,
            stitches: Array(cordCols).fill('sc'),
            prevCount: i === 0 ? 0 : cordCols,
            isMR: i === 0,
            loopMode: 'both',
            color: part.defaultColor,
            raw: lineText,
            declared: null
          }));
        }
      }
      return;
    }

    // Case 2: Standard compound prose like "MR, 8sc. Work 7 rounds for limbs, 8 rounds for tail with color changes"
    const baseExprMatch = cleanText.match(/^(.*?)(?:[.;]\s*|\s+\bwork\b)/i);
    const baseExpr = baseExprMatch ? baseExprMatch[1].trim() : cleanText;
    const { loopMode, primaryStitch, isMR } = detectModifiers(cleanText);
    const baseSt = parseRoundExpression(baseExpr);
    const lineColors = detectLineColors(cleanText);

    const countByTarget = [];
    for (const m of cleanText.matchAll(/(\d+)\s+(?:more\s+)?(?:rounds?|rows?|rnds?)\s+(?:for|on)\s+([a-zA-Z]+)/gi)) {
      countByTarget.push({ count: parseInt(m[1], 10), target: m[2].toLowerCase() });
    }

    for (const part of targetParts) {
      const partWords = part.name.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
      const matchedClause = countByTarget.find((c) =>
        partWords.some((w) => w === c.target || w.startsWith(c.target) || c.target.startsWith(w)) ||
        part.role === c.target ||
        `${part.role}s` === c.target
      );
      const totalRounds = matchedClause ? matchedClause.count : 1;
      const lastRound = part.rounds[part.rounds.length - 1];
      const startRound = lastRound ? lastRound.roundNum + 1 : 1;
      let prevCount = lastRound ? lastRound.count : 0;
      const perRoundCount = baseSt.length > 0
        ? baseSt.reduce((acc, s) => acc + stitchStats(s).produced, 0)
        : (prevCount || 8);
      const repeatSt = Array(perRoundCount).fill(primaryStitch);
      const colors = lineColors.length > 0 ? lineColors : [lastRound ? lastRound.color : part.defaultColor];
      const totalColors = Math.max(1, colors.length);

      for (let i = 0; i < totalRounds; i++) {
        const colorIdx = Math.min(totalColors - 1, Math.floor((i * totalColors) / totalRounds));
        const roundColor = colors[colorIdx];
        const roundRec = buildRoundRecord({
          roundNum: startRound + i,
          stitches: i === 0 && baseSt.length > 0 ? [...baseSt] : [...repeatSt],
          prevCount,
          isMR: i === 0 && isMR,
          loopMode: i === 0 ? loopMode : 'both',
          color: roundColor,
          raw: lineText,
          declared: null
        });
        part.rounds.push(roundRec);
        prevCount = roundRec.count;
      }
    }
  };

  const applyAddedRoundsToPart = (target, added) => {
    for (const r of added) {
      if (target.rounds.length === 0 && r.isUnionRound) {
        target.isUnionStart = true;
      }
      if (r.attachRef && !target.attachRef) {
        target.attachRef = r.attachRef;
      }
      if (r.scallopMeta) {
        target.isScallop = true;
        target.scallopMeta = r.scallopMeta;
      }
      target.rounds.push(r);
    }
  };

  for (let idx = 0; idx < lines.length; idx++) {
    const cleaned = cleanLine(lines[idx]);
    if (!cleaned) continue;

    // Skip standalone metadata lines (outside assembly section)
    if (!inAssemblySection && /^(hook|eyes?\s*[:=]\s*\d|title|notes?|materials)\s*[:=]?\s*/i.test(cleaned) && /^(hook|eyes?|title|notes?|materials)\s*[:=]/i.test(cleaned)) {
      if (/^title\s*[:=]\s*(.+)$/i.test(cleaned)) {
        title = cleaned.replace(/^title\s*[:=]\s*/i, '').trim();
      }
      continue;
    }

    // Detect "Assembly & Details:" / "Assembly:" / "Finishing:" section header
    const headerNoColon = cleaned.replace(/[:：]\s*$/, '').trim();
    if (/^(?:assembly(?:\s*(?:&|and)\s*details?)?|finishing(?:\s*(?:&|and)\s*(?:assembly|details?))?|assembly\s+instructions?)$/i.test(headerNoColon)) {
      inAssemblySection = true;
      activeParts = [];
      continue;
    }

    // Inside Assembly section: extract crocheted accessory parts (e.g. Hair/Copete) or parse assembly instructions
    if (inAssemblySection) {
      const colonInAsm = cleaned.indexOf(':');
      const beforeInAsm = colonInAsm > 0 ? cleaned.slice(0, colonInAsm).trim() : '';
      const remInAsm = colonInAsm > 0 ? cleaned.slice(colonInAsm + 1).trim() : '';
      if (beforeInAsm && inferPartRole(beforeInAsm) === 'hair' && /\b(ch|MR|sc|hdc|dc|tr|shells?|rows?|rounds?)\b/i.test(remInAsm)) {
        const headColor = parts.find((p) => p.role === 'head')?.defaultColor;
        const hairPart = createPart(beforeInAsm, {
          role: 'hair',
          defaultColor: detectLineColors(cleaned)[0] || headColor || DEFAULT_PART_COLOR
        });
        hairPart.isHairCopete = true;

        const chMatch = remInAsm.match(/\bch\s+(\d+)\b/i);
        const stripCols = chMatch ? Math.max(3, parseInt(chMatch[1], 10) - 1) : 6;
        const rowsMatch = remInAsm.match(/\b(one|two|three|four|five|six|\d+)\s+rows?\b/i);
        const numRows = rowsMatch ? Math.max(1, parseCountToken(rowsMatch[1])) : 3;

        for (let r = 0; r < numRows; r++) {
          hairPart.rounds.push(buildRoundRecord({
            roundNum: r + 1,
            stitches: Array(stripCols).fill('sc'),
            prevCount: r === 0 ? 0 : stripCols,
            isMR: r === 0,
            loopMode: 'both',
            color: hairPart.defaultColor,
            raw: cleaned,
            declared: null
          }));
        }

        const shellMatch = remInAsm.match(/\bshells?\s*\(\s*([^)]+)\)/i);
        if (shellMatch) {
          const shellMotif = parseSimpleTokenList(shellMatch[1]);
          const motif = shellMotif.length > 0 ? shellMotif : ['hdc', 'dc', 'dc', 'dc', 'hdc'];
          const shellCount = Math.max(2, Math.floor(stripCols / 2));
          const edgeStitches = [];
          for (let s = 0; s < shellCount; s++) {
            edgeStitches.push('slst', ...motif);
          }
          hairPart.rounds.push(buildRoundRecord({
            roundNum: numRows + 1,
            stitches: edgeStitches,
            prevCount: stripCols,
            isMR: false,
            loopMode: 'both',
            color: hairPart.defaultColor,
            raw: cleaned,
            declared: null,
            isShellEdge: true,
            shellMeta: { shellCount, motif }
          }));
        }
        parts.push(hairPart);
        continue;
      }

      const looksLikeCrochetRound = /^(?:R(?:nd|ow|ound)?\.?\s*\d+\s*[:.]|MR\b)/i.test(cleaned);
      if (!looksLikeCrochetRound) {
        parseAssemblyLine(cleaned, assembly);
        continue;
      }
      inAssemblySection = false;
    }

    // Ignore standalone finishing notes like "Fasten off, leaving a long tail for sewing."
    if (/^fasten\s+off\b/i.test(cleaned)) {
      continue;
    }

    // Handle bracketed/inline "[Repeat for second piece to join]" or "Make two of these fins, then join them with 6 sc from each (12 total)."
    if (activeParts.length === 1 && activeParts[0].rounds.length > 0) {
      if (/^\[?\s*repeat\b.*\b(second|another|other)\s+(piece|lobe|half|side|fin)\b/i.test(cleaned)) {
        activeParts[0].bilobedJoinIndex = activeParts[0].rounds.length;
        continue;
      }
      if (/\bmake\s+(?:two|2)\b.*\bjoin\b/i.test(cleaned)) {
        const target = activeParts[0];
        target.bilobedJoinIndex = target.rounds.length;
        const lastRound = target.rounds[target.rounds.length - 1];
        const totalMatch = cleaned.match(/(\d+)\s*(?:sts?|stitches?)?\s*total\b/i)
          || cleaned.match(/\(\s*(\d+)\s*(?:sts?|stitches?)?\s*\)/i);
        const eachMatch = cleaned.match(/(\d+)\s*(?:sc|hdc|dc)?\s*from\s+each\b/i);
        const joinCount = totalMatch
          ? parseInt(totalMatch[1], 10)
          : eachMatch
            ? parseInt(eachMatch[1], 10) * 2
            : (lastRound.count * 2);
        const joinRound = buildRoundRecord({
          roundNum: lastRound.roundNum + 1,
          stitches: Array(joinCount).fill('sc'),
          prevCount: lastRound.count,
          isMR: false,
          loopMode: 'both',
          color: lastRound.nextColor || lastRound.color,
          raw: cleaned,
          declared: joinCount,
          isUnionRound: true
        });
        applyAddedRoundsToPart(target, [joinRound]);
        continue;
      }
    }

    // Detect if the very first descriptive line is a pattern title (even if it ends with ":")
    const looksLikeRound = /^(?:R(?:nd|ow|ound)?\.?\s*\d+|(?:Union|Join(?:ing)?)\s+Round|MR\b|\d+\s*(?:sc|inc|dec|hdc|dc))/i.test(cleaned);
    const colonIdx = cleaned.indexOf(':');
    const beforeColon = colonIdx > 0 ? cleaned.slice(0, colonIdx).trim() : '';
    const hasHeaderBeforeColon = colonIdx > 0 && !ROUND_HEADER_ONLY_RE.test(beforeColon);

    if (!titleAssigned && parts.length === 0 && activeParts.length === 0 && !looksLikeRound) {
      if (!hasHeaderBeforeColon) {
        title = cleaned.replace(/\s*\([^)]*mm[^)]*\)/gi, '').trim() || cleaned;
        titleAssigned = true;
        continue;
      }
      const remainder = cleaned.slice(colonIdx + 1).trim();
      if (!remainder && inferPartRole(beforeColon) === 'generic' && (/\b(amigurumi|pattern|crochet|cm|mm)\b/i.test(beforeColon) || lines.slice(idx + 1).some((l) => {
        const nextC = cleanLine(l);
        if (!nextC) return false;
        const cIdx = nextC.indexOf(':');
        return cIdx > 0 && !ROUND_HEADER_ONLY_RE.test(nextC.slice(0, cIdx).trim());
      }))) {
        title = beforeColon.replace(/\s*\([^)]*mm[^)]*\)/gi, '').trim() || beforeColon;
        titleAssigned = true;
        continue;
      }
    }

    if (hasHeaderBeforeColon) {
      const headerPart = beforeColon;
      const remainder = cleaned.slice(colonIdx + 1).trim();

      // Ignore empty group headers like "Parts:" once next header starts, or create new part(s)
      if (activeParts.length === 1 && activeParts[0].rounds.length === 0 && /^parts?$/i.test(activeParts[0].name)) {
        parts.pop();
      }

      activeParts = splitHeaderParts(headerPart);

      if (remainder) {
        if (activeParts.length > 1) {
          appendProseToCompoundParts(activeParts, remainder);
        } else {
          const target = activeParts[0];
          const lastRound = target.rounds[target.rounds.length - 1];
          const prevCount = lastRound ? lastRound.count : 0;
          const nextIdx = lastRound ? lastRound.roundNum + 1 : 1;
          const curColor = lastRound ? (lastRound.nextColor || lastRound.color) : target.defaultColor;
          const ref = extractAttachRef(remainder);
          const added = expandLineToRounds(remainder, prevCount, nextIdx, curColor, {
            refCount: lookupRefRoundCount(ref)
          });
          applyAddedRoundsToPart(target, added);
        }
      }
      continue;
    }

    // Round line inside active part(s) (or create default part if pattern had no header)
    if (activeParts.length === 0 || (activeParts.length === 1 && /^parts?$/i.test(activeParts[0].name))) {
      if (activeParts.length === 1 && activeParts[0].rounds.length === 0) parts.pop();
      activeParts = [createPart('Main Piece')];
      parts.push(activeParts[0]);
    }

    if (activeParts.length > 1 && (/\brounds?\b|\brows?\b|\bcord\b/i.test(cleaned) || /\bch\s+\d+\s*\(\s*(?:for\s+)?[a-zA-Z]+\s*\)/i.test(cleaned))) {
      appendProseToCompoundParts(activeParts, cleaned);
      continue;
    }

    const target = activeParts[0];
    const lastRound = target.rounds[target.rounds.length - 1];
    const prevCount = lastRound ? lastRound.count : 0;
    const nextIdx = lastRound ? lastRound.roundNum + 1 : 1;
    const curColor = lastRound ? (lastRound.nextColor || lastRound.color) : target.defaultColor;
    const ref = extractAttachRef(cleaned);

    const added = expandLineToRounds(cleaned, prevCount, nextIdx, curColor, {
      refCount: lookupRefRoundCount(ref)
    });
    if (/\bcord\b/i.test(cleaned)) target.isCord = true;
    applyAddedRoundsToPart(target, added);
  }

  // Clean out empty group headers like "Parts:"
  const validParts = parts.filter((p) => p.rounds.length > 0);
  const hasExplicitBody = validParts.some((p) => p.role === 'body' || p.role === 'base');
  if (!hasExplicitBody) {
    const mermaidTail = validParts.find((p) =>
      p.role === 'tail' &&
      (p.bilobedJoinIndex > 0 || p.rounds.length >= 14 || p.rounds.some((r) => /\b(body|corset)\b/i.test(r.raw || '')))
    );
    if (mermaidTail) {
      mermaidTail.role = 'body';
      mermaidTail.isMermaidBody = true;
    }
  }
  if (!enableCatFace && validParts.some((p) => p.role === 'head') && validParts.some((p) => p.role === 'ear')) {
    enableCatFace = true;
  }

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
    noseColor: assembly.nose.color || (isDjMusic ? '#72d6e8' : '#ee789c'),
    assembly,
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
