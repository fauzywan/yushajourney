import { createDefaultCorners } from "../constants.js";

export function makeSvgDataUrl(svg) {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

export const SAMPLE_PHOTO_URL = makeSvgDataUrl(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="#3a1412"/>
        <stop offset="45%" stop-color="#8C1B16"/>
        <stop offset="85%" stop-color="#d8b4a8"/>
        <stop offset="100%" stop-color="#f5ebe6"/>
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#sky)"/>
    <circle cx="540" cy="640" r="210" fill="#fff5ee" opacity="0.22"/>
    <path d="M0 1320 Q280 1180 560 1280 T1080 1220 L1080 1920 L0 1920 Z" fill="#2a0e0c" opacity="0.55"/>
    <path d="M0 1480 Q340 1380 700 1500 T1080 1430 L1080 1920 L0 1920 Z" fill="#1b0807" opacity="0.72"/>
  </svg>
`);

export function makeCoverFallback(title, accentA = "#8C1B16", accentB = "#4a0e0b") {
  const letter = (title || "♪").trim().charAt(0).toUpperCase() || "♪";
  return makeSvgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${accentA}"/>
          <stop offset="100%" stop-color="${accentB}"/>
        </linearGradient>
      </defs>
      <rect width="240" height="240" rx="20" fill="url(#g)"/>
      <circle cx="185" cy="58" r="54" fill="rgba(255,255,255,0.14)"/>
      <circle cx="48" cy="195" r="44" fill="rgba(0,0,0,0.12)"/>
      <text x="120" y="144" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="88" font-weight="800" fill="#ffffff">${letter}</text>
    </svg>
  `);
}

export const V1_PRESET_LAYOUTS = {
  "9:16": [
    {
      id: "sample-1",
      title: "Track 1",
      artist: "TOMOO",
      x: 20.6,
      y: 49.3,
      rotation: -4,
      scaleCard: 1,
      corners: { tl: { x: -46, y: -24 }, tr: { x: -30, y: -21 }, bl: { x: -38, y: -4 }, br: { x: -28, y: -18 } },
      colors: ["#8C1B16", "#4a0e0b"],
    },
    {
      id: "sample-2",
      title: "Super Ball",
      artist: "TOMOO",
      x: 81.9,
      y: 55,
      rotation: 4,
      scaleCard: 1,
      corners: { tl: { x: 30, y: -21 }, tr: { x: 46, y: -24 }, bl: { x: 28, y: -18 }, br: { x: 38, y: -4 } },
      colors: ["#b92b27", "#5b1c1c"],
    },
    {
      id: "sample-3",
      title: "Bacon Epi",
      artist: "TOMOO",
      x: 24.2,
      y: 64.3,
      rotation: -4,
      scaleCard: 1,
      corners: { tl: { x: -46, y: -24 }, tr: { x: -30, y: -21 }, bl: { x: -38, y: -4 }, br: { x: -28, y: -18 } },
      colors: ["#8a6d3b", "#4a3820"],
    },
    {
      id: "sample-4",
      title: "Present",
      artist: "TOMOO",
      x: 78.4,
      y: 67.7,
      rotation: 4,
      scaleCard: 1,
      corners: { tl: { x: 30, y: -21 }, tr: { x: 46, y: -24 }, bl: { x: 28, y: -18 }, br: { x: 38, y: -4 } },
      colors: ["#2980b9", "#1b4f72"],
    },
    {
      id: "sample-5",
      title: "Super Ball",
      artist: "TOMOO",
      x: 26.7,
      y: 79.6,
      rotation: -4,
      scaleCard: 1,
      corners: { tl: { x: -46, y: -24 }, tr: { x: -30, y: -21 }, bl: { x: -38, y: -4 }, br: { x: -28, y: -18 } },
      colors: ["#b92b27", "#5b1c1c"],
    },
    {
      id: "sample-6",
      title: "Bacon Epi",
      artist: "TOMOO",
      x: 78.9,
      y: 82.8,
      rotation: 4,
      scaleCard: 1,
      corners: { tl: { x: 30, y: -21 }, tr: { x: 46, y: -24 }, bl: { x: 28, y: -18 }, br: { x: 38, y: -4 } },
      colors: ["#8a6d3b", "#4a3820"],
    },
    {
      id: "sample-7",
      title: "Grapefruit Moon",
      artist: "TOMOO",
      x: 49.6,
      y: 8.2,
      rotation: 0,
      scaleCard: 1,
      corners: { tl: { x: 0, y: 0 }, tr: { x: 0, y: 0 }, bl: { x: 0, y: 0 }, br: { x: 0, y: 0 } },
      colors: ["#d97757", "#6b2d22"],
    },
  ],
  "1:1": [
    {
      id: "sample-1",
      title: "Track 1",
      artist: "TOMOO",
      x: 20.8,
      y: 18.4,
      rotation: 3,
      scaleCard: 1,
      corners: { tl: { x: 26, y: -15 }, tr: { x: -35, y: 16 }, bl: { x: 22, y: -22 }, br: { x: -40, y: -15 } },
      colors: ["#8C1B16", "#4a0e0b"],
    },
    {
      id: "sample-2",
      title: "Super Ball",
      artist: "TOMOO",
      x: 71.7,
      y: 24.3,
      rotation: -20,
      scaleCard: 1,
      corners: { tl: { x: 67, y: -6 }, tr: { x: -6, y: -13 }, bl: { x: 65, y: -33 }, br: { x: -6, y: -6 } },
      colors: ["#b92b27", "#5b1c1c"],
    },
    {
      id: "sample-3",
      title: "LUCKY",
      artist: "TOMOO",
      x: 74.1,
      y: 47.1,
      rotation: -11,
      scaleCard: 1,
      corners: { tl: { x: 60, y: -5 }, tr: { x: -6, y: -13 }, bl: { x: 55, y: -31 }, br: { x: -6, y: -6 } },
      colors: ["#e5c13b", "#648a46"],
    },
    {
      id: "sample-4",
      title: "Contrast",
      artist: "TOMOO",
      x: 24.1,
      y: 43.5,
      rotation: -4,
      scaleCard: 1,
      corners: { tl: { x: 6, y: -13 }, tr: { x: -67, y: -6 }, bl: { x: 6, y: -6 }, br: { x: -61, y: -31 } },
      colors: ["#61c9d6", "#42739e"],
    },
    {
      id: "sample-5",
      title: "Bacon Epi",
      artist: "TOMOO",
      x: 30.6,
      y: 71.9,
      rotation: -7.5,
      scaleCard: 1,
      corners: { tl: { x: 6, y: -13 }, tr: { x: -67, y: -6 }, bl: { x: -2, y: -14 }, br: { x: -65, y: -33 } },
      colors: ["#8a6d3b", "#4a3820"],
    },
    {
      id: "sample-6",
      title: "Present",
      artist: "TOMOO",
      x: 73.8,
      y: 72.7,
      rotation: 4,
      scaleCard: 1,
      corners: { tl: { x: 67, y: -6 }, tr: { x: 9, y: -9 }, bl: { x: 65, y: -33 }, br: { x: 1, y: -19 } },
      colors: ["#2980b9", "#1b4f72"],
    },
    {
      id: "sample-7",
      title: "Sonare",
      artist: "TOMOO",
      x: 51.8,
      y: 89.3,
      rotation: 0,
      scaleCard: 1,
      corners: { tl: { x: 0, y: 0 }, tr: { x: 0, y: 0 }, bl: { x: 0, y: 0 }, br: { x: 0, y: 0 } },
      colors: ["#c7b8a1", "#6e6252"],
    },
  ],
};

export const V2_PRESET_LAYOUTS = {
  "9:16": [
    { id: "sample-1", title: "Sonare", artist: "TOMOO", x: 18.3, y: 50.7, scaleSquare: 0.84, colors: ["#c7b8a1", "#6e6252"] },
    { id: "sample-2", title: "Bacon Epi", artist: "TOMOO", x: 84.3, y: 11.6, scaleSquare: 0.84, colors: ["#8a6d3b", "#4a3820"] },
    { id: "sample-3", title: "Grapefruit Moon", artist: "TOMOO", x: 78.3, y: 48, scaleSquare: 0.84, colors: ["#d97757", "#6b2d22"] },
    { id: "sample-4", title: "Contrast", artist: "TOMOO", x: 19.7, y: 13.3, scaleSquare: 0.84, colors: ["#61c9d6", "#42739e"] },
    { id: "sample-5", title: "Sonare", artist: "TOMOO", x: 51.8, y: 68.5, scaleSquare: 0.84, colors: ["#c7b8a1", "#6e6252"] },
    { id: "sample-6", title: "Super Ball", artist: "TOMOO", x: 20.1, y: 86.6, scaleSquare: 0.84, colors: ["#b92b27", "#5b1c1c"] },
    { id: "sample-7", title: "LUCKY", artist: "TOMOO", x: 83.5, y: 88.4, scaleSquare: 0.84, colors: ["#e5c13b", "#648a46"] },
  ],
  "1:1": [
    { id: "sample-1", title: "Sonare", artist: "TOMOO", x: 18, y: 46.5, scaleSquare: 0.71, colors: ["#c7b8a1", "#6e6252"] },
    { id: "sample-2", title: "Bacon Epi", artist: "TOMOO", x: 83.2, y: 15.3, scaleSquare: 0.58, colors: ["#8a6d3b", "#4a3820"] },
    { id: "sample-3", title: "Grapefruit Moon", artist: "TOMOO", x: 83.9, y: 48.2, scaleSquare: 0.63, colors: ["#d97757", "#6b2d22"] },
    { id: "sample-4", title: "Contrast", artist: "TOMOO", x: 18.5, y: 18.9, scaleSquare: 0.66, colors: ["#61c9d6", "#42739e"] },
    { id: "sample-5", title: "Sonare", artist: "TOMOO", x: 51.2, y: 65.7, scaleSquare: 0.88, colors: ["#c7b8a1", "#6e6252"] },
    { id: "sample-6", title: "Super Ball", artist: "TOMOO", x: 18.2, y: 77.7, scaleSquare: 0.6, colors: ["#b92b27", "#5b1c1c"] },
    { id: "sample-7", title: "LUCKY", artist: "TOMOO", x: 83.2, y: 79.5, scaleSquare: 0.61, colors: ["#e5c13b", "#648a46"] },
  ],
};

export function createV1SampleCards(ratio = "9:16") {
  const preset = V1_PRESET_LAYOUTS[ratio === "1:1" ? "1:1" : "9:16"];
  return preset.map((item) => ({
    id: item.id,
    title: item.title,
    artist: item.artist,
    coverUrl: makeCoverFallback(item.title, item.colors[0], item.colors[1]),
    story: "",
    x: item.x,
    y: item.y,
    rotation: item.rotation,
    tiltX: 0,
    tiltY: 0,
    scaleCard: item.scaleCard,
    scaleSquare: 1,
    corners: {
      tl: { ...item.corners.tl },
      tr: { ...item.corners.tr },
      bl: { ...item.corners.bl },
      br: { ...item.corners.br },
    },
  }));
}

export function createV2SampleCards(ratio = "9:16") {
  const preset = V2_PRESET_LAYOUTS[ratio === "1:1" ? "1:1" : "9:16"];
  return preset.map((item) => ({
    id: item.id,
    title: item.title,
    artist: item.artist,
    coverUrl: makeCoverFallback(item.title, item.colors[0], item.colors[1]),
    story: "",
    x: item.x,
    y: item.y,
    rotation: 0,
    tiltX: 0,
    tiltY: 0,
    scaleCard: 1,
    scaleSquare: item.scaleSquare,
    corners: createDefaultCorners(),
  }));
}

export function createSampleCards() {
  return createV1SampleCards("9:16");
}