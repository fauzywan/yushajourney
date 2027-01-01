export const MAX_CARDS = 10;
export const SEARCH_DEBOUNCE_MS = 400;
export const ITUNES_ENDPOINT = "https://itunes.apple.com/search";
export const REF_STAGE_WIDTH = 390;

export function createDefaultCorners() {
  return {
    tl: { x: 0, y: 0 },
    tr: { x: 0, y: 0 },
    br: { x: 0, y: 0 },
    bl: { x: 0, y: 0 },
  };
}

export function clamp(num, min, max) {
  return Math.min(max, Math.max(min, num));
}

export function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

export function generateCardPosition() {
  // Scatter around left/right/lower areas like the reference layout
  const side = Math.random() < 0.5 ? randomBetween(24, 42) : randomBetween(58, 76);
  return {
    x: Math.round(side),
    y: Math.round(randomBetween(22, 82)),
    rotation: 0,
    tiltX: 0,
    tiltY: 0,
    corners: createDefaultCorners(),
  };
}
