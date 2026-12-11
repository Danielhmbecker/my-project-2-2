/**
 * Yarn color palette and color-name resolver for crochet patterns.
 * Calibrated for matte cotton/acrylic amigurumi yarn tones rather than harsh RGB primaries.
 */

export const YARN_PALETTE = {
  // Pastelillo core yarns
  cream: { name: 'Cream', hex: '#f4ead8' },
  crudo: { name: 'Crudo', hex: '#f4ead8' },
  ivory: { name: 'Ivory', hex: '#f7f0e2' },
  white: { name: 'White', hex: '#f9f6f0' },
  blanco: { name: 'Blanco', hex: '#f9f6f0' },

  turquoise: { name: 'Turquoise', hex: '#2bb5b0' },
  turquesa: { name: 'Turquesa', hex: '#2bb5b0' },
  aqua: { name: 'Aqua', hex: '#63d2cb' },
  teal: { name: 'Teal', hex: '#218b88' },
  mint: { name: 'Mint', hex: '#8ee0c5' },

  lilac: { name: 'Lilac', hex: '#b695df' },
  lila: { name: 'Lila', hex: '#b695df' },
  lavender: { name: 'Lavender', hex: '#c8b2eb' },
  purple: { name: 'Purple', hex: '#3d2c86' },
  indigo: { name: 'Indigo', hex: '#37287a' },
  violet: { name: 'Violet', hex: '#714db3' },
  morado: { name: 'Morado', hex: '#3d2c86' },

  fuchsia: { name: 'Fuchsia', hex: '#db3c89' },
  fiusha: { name: 'Fiusha', hex: '#db3c89' },
  magenta: { name: 'Magenta', hex: '#d33782' },
  pink: { name: 'Pink', hex: '#f29bc1' },
  rosa: { name: 'Rosa', hex: '#f29bc1' },
  rose: { name: 'Rose', hex: '#df6c94' },

  // General amigurumi colors
  yellow: { name: 'Yellow', hex: '#f5cb5c' },
  amarillo: { name: 'Amarillo', hex: '#f5cb5c' },
  canary: { name: 'Canary', hex: '#f6d658' },
  gold: { name: 'Gold', hex: '#e2a93b' },
  orange: { name: 'Orange', hex: '#f08a4b' },
  naranja: { name: 'Naranja', hex: '#f08a4b' },
  coral: { name: 'Coral', hex: '#ee7668' },
  peach: { name: 'Peach', hex: '#e3cbb7' },
  skin: { name: 'Skin', hex: '#e3cbb7' },
  oatmeal: { name: 'Oatmeal', hex: '#dfd0bf' },
  red: { name: 'Red', hex: '#cf2a30' },
  rojo: { name: 'Rojo', hex: '#cf2a30' },

  blue: { name: 'Blue', hex: '#285dc7' },
  azul: { name: 'Azul', hex: '#285dc7' },
  sky: { name: 'Sky', hex: '#8ec3f0' },
  navy: { name: 'Navy', hex: '#283e66' },

  lime: { name: 'Lime', hex: '#63b028' },
  green: { name: 'Green', hex: '#5aa86e' },
  verde: { name: 'Verde', hex: '#5aa86e' },
  sage: { name: 'Sage', hex: '#88ab8e' },

  brown: { name: 'Brown', hex: '#9c6848' },
  cafe: { name: 'Café', hex: '#9c6848' },
  caramel: { name: 'Caramel', hex: '#c78c56' },
  tan: { name: 'Tan', hex: '#d8b48a' },
  beige: { name: 'Beige', hex: '#e4cfb3' },
  chocolate: { name: 'Chocolate', hex: '#5c3c2e' },

  gray: { name: 'Gray', hex: '#9ea3ab' },
  grey: { name: 'Grey', hex: '#9ea3ab' },
  gris: { name: 'Gris', hex: '#9ea3ab' },
  charcoal: { name: 'Charcoal', hex: '#484b52' },
  black: { name: 'Black', hex: '#23252a' },
  negro: { name: 'Negro', hex: '#23252a' }
};

export const SWATCH_SUGGESTIONS = [
  { name: 'Cream', hex: '#f4ead8' },
  { name: 'Turquoise', hex: '#2bb5b0' },
  { name: 'Lilac', hex: '#b695df' },
  { name: 'Fuchsia', hex: '#db3c89' },
  { name: 'Aqua', hex: '#63d2cb' },
  { name: 'Pink', hex: '#f29bc1' },
  { name: 'Yellow', hex: '#f5cb5c' },
  { name: 'Coral', hex: '#ee7668' },
  { name: 'Blue', hex: '#5d9be0' },
  { name: 'Sage', hex: '#88ab8e' },
  { name: 'Caramel', hex: '#c78c56' },
  { name: 'Brown', hex: '#9c6848' }
];

/**
 * Resolve a color name (e.g. "Turquoise", "Cream yarn", "#db3c89") to { name, hex }.
 * Returns null if no recognizable color is found.
 */
export function resolveColor(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const hexMatch = trimmed.match(/#([0-9a-f]{6}|[0-9a-f]{3})\b/i);
  if (hexMatch) {
    let hex = hexMatch[0].toLowerCase();
    if (hex.length === 4) {
      hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
    }
    return { name: hex.toUpperCase(), hex };
  }

  const normalized = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\byarn\b|\bhilo\b|\bcolor\b|\bchange\b/gi, ' ')
    .trim();

  // Direct lookup
  if (YARN_PALETTE[normalized]) {
    return { ...YARN_PALETTE[normalized] };
  }

  // Token search inside phrase
  const tokens = normalized.split(/[\s,;:()/]+/).filter(Boolean);
  for (const tok of tokens) {
    if (YARN_PALETTE[tok]) {
      return { ...YARN_PALETTE[tok] };
    }
  }
  return null;
}

/**
 * Extract an ordered list of colors from a phrase like "change colors: Turquoise, Lilac, Fuchsia".
 */
export function extractColorList(text) {
  if (!text) return [];
  const results = [];
  const seen = new Set();
  const parts = text.split(/[,;/+&]+|\band\b|\by\b/i);
  for (const part of parts) {
    const resolved = resolveColor(part);
    if (resolved && !seen.has(resolved.name)) {
      seen.add(resolved.name);
      results.push(resolved);
    }
  }
  return results;
}

const MATCH_CANDIDATES = [
  { name: 'White', hex: '#f5f2eb' },
  { name: 'Cream', hex: '#f4ead8' },
  { name: 'Peach', hex: '#e3cbb7' },
  { name: 'Tan', hex: '#d8b48a' },
  { name: 'Caramel', hex: '#c78c56' },
  { name: 'Brown', hex: '#9c6848' },
  { name: 'Chocolate', hex: '#5c3c2e' },
  { name: 'Purple', hex: '#3d2c86' },
  { name: 'Lilac', hex: '#b695df' },
  { name: 'Turquoise', hex: '#2bb5b0' },
  { name: 'Aqua', hex: '#63d2cb' },
  { name: 'Fuchsia', hex: '#db3c89' },
  { name: 'Pink', hex: '#f29bc1' },
  { name: 'Lime', hex: '#63b028' },
  { name: 'Green', hex: '#5aa86e' },
  { name: 'Blue', hex: '#285dc7' },
  { name: 'Sky', hex: '#8ec3f0' },
  { name: 'Yellow', hex: '#f5cb5c' },
  { name: 'Orange', hex: '#f08a4b' },
  { name: 'Red', hex: '#cf2a30' },
  { name: 'Gray', hex: '#9ea3ab' },
  { name: 'Charcoal', hex: '#484b52' }
].map((c) => {
  const n = parseInt(c.hex.slice(1), 16);
  return { ...c, r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
});

/**
 * Find the closest named yarn color to an RGB sample (weighted perceptual RGB + hue matching).
 */
export function findNearestYarnColor(r, g, b) {
  let best = MATCH_CANDIDATES[0];
  let bestDist = Infinity;
  for (const c of MATCH_CANDIDATES) {
    const rMean = (r + c.r) * 0.5;
    const dr = r - c.r;
    const dg = g - c.g;
    const db = b - c.b;
    // Redmean perceptual color distance
    const dist =
      (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return { name: best.name, hex: best.hex };
}
