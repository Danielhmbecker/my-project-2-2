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
  purple: { name: 'Purple', hex: '#8d64c2' },
  morado: { name: 'Morado', hex: '#8d64c2' },

  fuchsia: { name: 'Fuchsia', hex: '#db3c89' },
  fiusha: { name: 'Fiusha', hex: '#db3c89' },
  magenta: { name: 'Magenta', hex: '#d33782' },
  carmine: { name: 'Carmine', hex: '#c2274b' },
  carmin: { name: 'Carmín', hex: '#c2274b' },
  crimson: { name: 'Crimson', hex: '#b82442' },
  ruby: { name: 'Ruby', hex: '#b92044' },
  berry: { name: 'Berry', hex: '#a82850' },
  pink: { name: 'Pink', hex: '#f29bc1' },
  'tender pink': { name: 'Tender Pink', hex: '#f8bdd6' },
  'baby pink': { name: 'Baby Pink', hex: '#f8bdd6' },
  'pastel pink': { name: 'Pastel Pink', hex: '#f8c3d9' },
  'light pink': { name: 'Light Pink', hex: '#f8c3d9' },
  'mexican pink': { name: 'Mexican Pink', hex: '#e21f7b' },
  'rosa mexicano': { name: 'Mexican Pink', hex: '#e21f7b' },
  'hot pink': { name: 'Hot Pink', hex: '#e62e88' },
  'rosa nina': { name: 'Rosa Niña', hex: '#f8bdd6' },
  rosa: { name: 'Rosa', hex: '#f29bc1' },
  rose: { name: 'Rose', hex: '#df6c94' },

  // General amigurumi colors
  yellow: { name: 'Yellow', hex: '#f5cb5c' },
  'medium yellow': { name: 'Medium Yellow', hex: '#f6d04d' },
  'amarillo medio': { name: 'Medium Yellow', hex: '#f6d04d' },
  'pastel yellow': { name: 'Pastel Yellow', hex: '#fae588' },
  'light yellow': { name: 'Light Yellow', hex: '#fae588' },
  'bright yellow': { name: 'Bright Yellow', hex: '#f9d438' },
  amarillo: { name: 'Amarillo', hex: '#f5cb5c' },
  canary: { name: 'Canary', hex: '#f6d658' },
  gold: { name: 'Gold', hex: '#e2a93b' },
  orange: { name: 'Orange', hex: '#f08a4b' },
  naranja: { name: 'Naranja', hex: '#f08a4b' },
  coral: { name: 'Coral', hex: '#ee7668' },
  peach: { name: 'Peach', hex: '#f5bfa6' },
  red: { name: 'Red', hex: '#d8474b' },
  rojo: { name: 'Rojo', hex: '#d8474b' },

  blue: { name: 'Blue', hex: '#5d9be0' },
  'sky blue': { name: 'Sky Blue', hex: '#8ec3f0' },
  'light blue': { name: 'Light Blue', hex: '#8ec3f0' },
  'baby blue': { name: 'Baby Blue', hex: '#9dcbf2' },
  azul: { name: 'Azul', hex: '#5d9be0' },
  cyan: { name: 'Cyan', hex: '#3ecbe0' },
  cian: { name: 'Cian', hex: '#3ecbe0' },
  sky: { name: 'Sky', hex: '#8ec3f0' },
  navy: { name: 'Navy', hex: '#304970' },
  orchid: { name: 'Orchid', hex: '#c08ee0' },
  violet: { name: 'Violet', hex: '#8b60c8' },
  indigo: { name: 'Indigo', hex: '#5258b8' },

  green: { name: 'Green', hex: '#5aa86e' },
  'leaf green': { name: 'Leaf Green', hex: '#63b357' },
  'verde hoja': { name: 'Leaf Green', hex: '#63b357' },
  'lime green': { name: 'Lime Green', hex: '#88c448' },
  'mint green': { name: 'Mint Green', hex: '#8ee0c5' },
  'forest green': { name: 'Forest Green', hex: '#3b7a47' },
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
  { name: 'Purple', hex: '#8d64c2' },
  { name: 'Fuchsia', hex: '#db3c89' },
  { name: 'Carmine', hex: '#c2274b' },
  { name: 'Aqua', hex: '#63d2cb' },
  { name: 'Pink', hex: '#f29bc1' },
  { name: 'Yellow', hex: '#f5cb5c' },
  { name: 'Coral', hex: '#ee7668' },
  { name: 'Blue', hex: '#5d9be0' },
  { name: 'Sage', hex: '#88ab8e' },
  { name: 'Caramel', hex: '#c78c56' },
  { name: 'Brown', hex: '#9c6848' }
];

const MULTI_WORD_KEYS = Object.keys(YARN_PALETTE)
  .filter((k) => k.includes(' '))
  .sort((a, b) => b.length - a.length);

/**
 * Resolve a color name (e.g. "Turquoise", "Tender Pink", "Cream yarn", "#db3c89") to { name, hex }.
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
    .replace(/\byarn\b|\bhilo\b|\bcolor\b|\bchange\b|\bthread\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Direct lookup
  if (YARN_PALETTE[normalized]) {
    return { ...YARN_PALETTE[normalized] };
  }

  // Multi-word phrase lookup (prefer exact shades like "tender pink", "mexican pink", "leaf green")
  for (const key of MULTI_WORD_KEYS) {
    const re = new RegExp(`\\b${key.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (re.test(normalized)) {
      return { ...YARN_PALETTE[key] };
    }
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
 * Extract an ordered list of colors from a phrase like "change colors: Turquoise, Lilac, Fuchsia"
 * or "Tender Pink transitioning to Leaf Green" or "Leaf Green or Tender Pink".
 */
export function extractColorList(text) {
  if (!text) return [];
  const results = [];
  const seen = new Set();
  const parts = text.split(/[,;/+&]+|\btransitioning\s+to\b|\bto\b|\band\b|\bor\b|\by\b|\bo\b/i);
  for (const part of parts) {
    const resolved = resolveColor(part);
    if (resolved && !seen.has(resolved.name)) {
      seen.add(resolved.name);
      results.push(resolved);
    }
  }
  return results;
}
