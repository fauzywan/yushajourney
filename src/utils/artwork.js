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

export function createSampleCards() {
  return [
    {
      id: "sample-1",
      title: "IRIS OUT",
      artist: "Kenshi Yonezu",
      coverUrl: makeCoverFallback("I", "#b92b27", "#1565c0"),
      story: "",
      x: 27,
      y: 23,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      corners: createDefaultCorners(),
    },
    {
      id: "sample-2",
      title: "Lemon",
      artist: "Kenshi Yonezu",
      coverUrl: makeCoverFallback("L", "#e5c13b", "#648a46"),
      story: "",
      x: 73,
      y: 25,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      corners: createDefaultCorners(),
    },
    {
      id: "sample-3",
      title: "KICK BACK",
      artist: "Kenshi Yonezu",
      coverUrl: makeCoverFallback("K", "#d94e4e", "#5b1c1c"),
      story: "",
      x: 26,
      y: 47,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      corners: createDefaultCorners(),
    },
    {
      id: "sample-4",
      title: "LOSER",
      artist: "Kenshi Yonezu",
      coverUrl: makeCoverFallback("L", "#3b3b3b", "#111111"),
      story: "",
      x: 74,
      y: 49,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      corners: createDefaultCorners(),
    },
    {
      id: "sample-5",
      title: "LADY",
      artist: "Kenshi Yonezu",
      coverUrl: makeCoverFallback("L", "#2980b9", "#1b4f72"),
      story: "",
      x: 27,
      y: 71,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      corners: createDefaultCorners(),
    },
    {
      id: "sample-6",
      title: "Shinigami",
      artist: "Kenshi Yonezu",
      coverUrl: makeCoverFallback("S", "#61c9d6", "#42739e"),
      story: "",
      x: 73,
      y: 73,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      corners: createDefaultCorners(),
    },
  ];
}
