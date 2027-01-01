import { REF_STAGE_WIDTH } from "../constants.js";
import { makeCoverFallback } from "./artwork.js";
import { computeHomography, hasCustomCorners, project3DPoint } from "./homography.js";

function loadImageCorsSafe(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx, text, maxWidth) {
  const str = String(text || "");
  if (ctx.measureText(str).width <= maxWidth) return str;
  let out = str;
  while (out.length > 0 && ctx.measureText(out + "…").width > maxWidth) {
    out = out.slice(0, -1);
  }
  return out + "…";
}

function wrapTextLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const next = current + " " + words[i];
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) break;
    }
  }
  if (lines.length < maxLines) {
    lines.push(truncateText(ctx, current, maxWidth));
  }
  return lines.slice(0, maxLines);
}

function warpCanvasByQuad(srcCanvas, quadCorners) {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of quadCorners) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const pad = 2;
  const dw = Math.max(1, Math.ceil(maxX - minX) + pad * 2);
  const dh = Math.max(1, Math.ceil(maxY - minY) + pad * 2);
  const offsetX = -minX + pad;
  const offsetY = -minY + pad;

  const dstPts = quadCorners.map((p) => ({ x: p.x + offsetX, y: p.y + offsetY }));
  const srcPts = [
    { x: 0, y: 0 },
    { x: sw, y: 0 },
    { x: sw, y: sh },
    { x: 0, y: sh },
  ];

  const h = computeHomography(dstPts, srcPts);
  const srcCtx = srcCanvas.getContext("2d");
  const srcData = srcCtx.getImageData(0, 0, sw, sh).data;

  const dstCanvas = document.createElement("canvas");
  dstCanvas.width = dw;
  dstCanvas.height = dh;
  const dstCtx = dstCanvas.getContext("2d");
  const dstImg = dstCtx.createImageData(dw, dh);
  const dstData = dstImg.data;

  for (let y = 0; y < dh; y += 1) {
    for (let x = 0; x < dw; x += 1) {
      const denom = h[6] * x + h[7] * y + 1;
      if (Math.abs(denom) < 1e-8) continue;
      const u = (h[0] * x + h[1] * y + h[2]) / denom;
      const v = (h[3] * x + h[4] * y + h[5]) / denom;

      if (u < 0 || v < 0 || u >= sw - 1 || v >= sh - 1) continue;

      const u0 = u | 0;
      const v0 = v | 0;
      const fx = u - u0;
      const fy = v - v0;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const i00 = (v0 * sw + u0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;

      const outIdx = (y * dw + x) * 4;
      dstData[outIdx] =
        srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
      dstData[outIdx + 1] =
        srcData[i00 + 1] * w00 +
        srcData[i10 + 1] * w10 +
        srcData[i01 + 1] * w01 +
        srcData[i11 + 1] * w11;
      dstData[outIdx + 2] =
        srcData[i00 + 2] * w00 +
        srcData[i10 + 2] * w10 +
        srcData[i01 + 2] * w01 +
        srcData[i11 + 2] * w11;
      dstData[outIdx + 3] =
        srcData[i00 + 3] * w00 +
        srcData[i10 + 3] * w10 +
        srcData[i01 + 3] * w01 +
        srcData[i11 + 3] * w11;
    }
  }

  dstCtx.putImageData(dstImg, 0, 0);
  return { canvas: dstCanvas, drawOffsetX: -offsetX, drawOffsetY: -offsetY };
}

function drawCardContents(ctx, card, cardW, cardH, pad, coverSize, gap, scale, coverImg, storyLines) {
  drawRoundedRect(ctx, 0, 0, cardW, cardH, 12 * scale);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  const innerLeft = pad;
  const innerTop = pad;

  ctx.save();
  drawRoundedRect(ctx, innerLeft, innerTop, coverSize, coverSize, 8 * scale);
  ctx.clip();
  if (coverImg) {
    ctx.drawImage(coverImg, innerLeft, innerTop, coverSize, coverSize);
  } else {
    ctx.fillStyle = "#8C1B16";
    ctx.fillRect(innerLeft, innerTop, coverSize, coverSize);
  }

  const badgeSize = 13 * scale;
  const bx = innerLeft + coverSize - badgeSize - 2.5 * scale;
  const by = innerTop + coverSize - badgeSize - 2.5 * scale;
  drawRoundedRect(ctx, bx, by, badgeSize, badgeSize, 3.5 * scale);
  ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  const barW = 1.6 * scale;
  const barHeights = [4.5 * scale, 7.5 * scale, 5.5 * scale];
  barHeights.forEach((bh, idx) => {
    const barX = bx + 3.1 * scale + idx * 2.6 * scale;
    const barY = by + badgeSize - 2.6 * scale - bh;
    ctx.fillRect(barX, barY, barW, bh);
  });
  ctx.restore();

  const textX = innerLeft + coverSize + gap;
  const textMaxW = cardW - pad * 2 - coverSize - gap - 2 * scale;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#111827";
  ctx.font = `700 ${Math.round(13 * scale)}px Inter, Arial, sans-serif`;
  ctx.fillText(truncateText(ctx, card.title, textMaxW), textX, innerTop + coverSize * 0.35);

  ctx.fillStyle = "#6b7280";
  ctx.font = `500 ${Math.round(10.5 * scale)}px Inter, Arial, sans-serif`;
  ctx.fillText(truncateText(ctx, card.artist, textMaxW), textX, innerTop + coverSize * 0.72);

  if (storyLines.length > 0) {
    const dividerY = innerTop + coverSize + 5 * scale;
    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = Math.max(2, scale * 0.8);
    ctx.beginPath();
    ctx.moveTo(innerLeft, dividerY);
    ctx.lineTo(cardW - pad, dividerY);
    ctx.stroke();

    ctx.fillStyle = "#374151";
    ctx.font = `400 ${Math.round(10 * scale)}px Inter, Arial, sans-serif`;
    ctx.textBaseline = "top";
    storyLines.forEach((line, i) => {
      ctx.fillText(line, innerLeft, dividerY + 5 * scale + i * 13.5 * scale);
    });
  }
}

function drawSquareCard(ctx, card, cx, cy, scale, coverImg) {
  const cardScale = typeof card.scaleSquare === "number" ? card.scaleSquare : 1;
  const s = scale * cardScale;
  const boxW = 96 * s;
  const coverSize = 88 * s;
  const gap = 5 * s;
  const hasStory = Boolean(card.story && card.story.trim());

  ctx.font = `400 ${Math.round(10 * s)}px Inter, Arial, sans-serif`;
  const storyLines = hasStory ? wrapTextLines(ctx, card.story, boxW, 2) : [];
  const titleH = 16 * s;
  const artistH = 14 * s;
  const storyH = storyLines.length > 0 ? 3 * s + storyLines.length * 13.5 * s : 0;
  const totalH = coverSize + gap + titleH + artistH + storyH;

  const topY = cy - totalH / 2;
  const coverX = cx - coverSize / 2;

  // Cover album persegi dengan bayangan
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
  ctx.shadowBlur = 18 * (s / 2.5);
  ctx.shadowOffsetY = 6 * (s / 2.5);
  drawRoundedRect(ctx, coverX, topY, coverSize, coverSize, 10 * s);
  ctx.fillStyle = "#1c1818";
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, coverX, topY, coverSize, coverSize, 10 * s);
  ctx.clip();
  if (coverImg) {
    ctx.drawImage(coverImg, coverX, topY, coverSize, coverSize);
  } else {
    ctx.fillStyle = "#8C1B16";
    ctx.fillRect(coverX, topY, coverSize, coverSize);
  }
  ctx.restore();

  // Teks putih rata tengah dengan text-shadow gelap
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
  ctx.shadowBlur = 4 * (s / 2.2);
  ctx.shadowOffsetY = 1 * (s / 2.2);

  let cursorY = topY + coverSize + gap;
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 ${Math.round(13 * s)}px Inter, Arial, sans-serif`;
  ctx.fillText(truncateText(ctx, card.title, boxW), cx, cursorY);

  cursorY += titleH;
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.font = `500 ${Math.round(10.5 * s)}px Inter, Arial, sans-serif`;
  ctx.fillText(truncateText(ctx, card.artist, boxW), cx, cursorY);

  if (storyLines.length > 0) {
    cursorY += artistH + 3 * s;
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.font = `400 ${Math.round(10 * s)}px Inter, Arial, sans-serif`;
    storyLines.forEach((line, i) => {
      ctx.fillText(line, cx, cursorY + i * 13.5 * s);
    });
  }
  ctx.restore();
}

export async function renderExportPngBlob({
  ratio,
  photoUrl,
  photoTransform = { x: 0, y: 0, scale: 1 },
  cards,
  editorPage = "corner",
  cardFormat = "card",
}) {
  const width = 1080;
  const height = ratio === "9:16" ? 1920 : 1080;
  const scale = width / REF_STAGE_WIDTH;
  const isSquareFormat = cardFormat === "square";

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#f2ebeb");
  bgGrad.addColorStop(0.5, "#faf8f8");
  bgGrad.addColorStop(1, "#e8dfdf");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  if (photoUrl) {
    const photo = await loadImageCorsSafe(photoUrl);
    if (photo) {
      const imgRatio = photo.width / photo.height;
      const boxRatio = width / height;
      let sx = 0;
      let sy = 0;
      let sw = photo.width;
      let sh = photo.height;
      if (imgRatio > boxRatio) {
        sw = photo.height * boxRatio;
        sx = (photo.width - sw) / 2;
      } else {
        sh = photo.width / boxRatio;
        sy = (photo.height - sh) / 2;
      }
      const pScale = photoTransform?.scale ?? 1;
      const px = ((photoTransform?.x ?? 0) / 100) * width;
      const py = ((photoTransform?.y ?? 0) / 100) * height;
      ctx.save();
      ctx.translate(width / 2 + px, height / 2 + py);
      ctx.scale(pScale, pScale);
      ctx.drawImage(photo, sx, sy, sw, sh, -width / 2, -height / 2, width, height);
      ctx.restore();
    }
  }

  for (const card of cards) {
    const cx = (card.x / 100) * width;
    const cy = (card.y / 100) * height;

    let coverImg = await loadImageCorsSafe(card.coverUrl);
    if (!coverImg) {
      coverImg = await loadImageCorsSafe(makeCoverFallback(card.title, "#8C1B16", "#4a0e0b"));
    }

    if (isSquareFormat) {
      drawSquareCard(ctx, card, cx, cy, scale, coverImg);
      continue;
    }

    const cardScale = typeof card.scaleCard === "number" ? card.scaleCard : 1;
    const pad = 7 * scale;
    const coverSize = 44 * scale;
    const gap = 8 * scale;
    const minCardW = 152 * scale;
    const maxCardW = 228 * scale;
    const maxTextW = maxCardW - pad * 2 - coverSize - gap - 4 * scale;

    ctx.font = `700 ${Math.round(13 * scale)}px Inter, Arial, sans-serif`;
    const titleW = ctx.measureText(card.title || "").width;
    ctx.font = `500 ${Math.round(10.5 * scale)}px Inter, Arial, sans-serif`;
    const artistW = ctx.measureText(card.artist || "").width;

    const neededTextW = Math.min(maxTextW, Math.max(titleW, artistW));
    const cardW = Math.ceil(
      Math.max(minCardW, Math.min(maxCardW, pad * 2 + coverSize + gap + neededTextW + 6 * scale))
    );

    const hasStory = Boolean(card.story && card.story.trim());
    ctx.font = `400 ${Math.round(10 * scale)}px Inter, Arial, sans-serif`;
    const storyLines = hasStory ? wrapTextLines(ctx, card.story, cardW - pad * 2, 2) : [];
    const storyBlockH =
      storyLines.length > 0 ? 10 * scale + storyLines.length * (13.5 * scale) : 0;
    const cardH = Math.ceil(pad * 2 + coverSize + storyBlockH);

    const tiltX = card.tiltX || 0;
    const tiltY = card.tiltY || 0;
    const rotZ = card.rotation || 0;
    const useCornerWarp = editorPage === "corner" && hasCustomCorners(card.corners);

    if (useCornerWarp) {
      const offscreen = document.createElement("canvas");
      offscreen.width = cardW;
      offscreen.height = cardH;
      const octx = offscreen.getContext("2d");
      drawCardContents(octx, card, cardW, cardH, pad, coverSize, gap, scale, coverImg, storyLines);

      const hw = (cardW / 2) * cardScale;
      const hh = (cardH / 2) * cardScale;
      const c = card.corners;
      const radZ = (rotZ * Math.PI) / 180;
      const cosZ = Math.cos(radZ);
      const sinZ = Math.sin(radZ);
      const rotPt = (px, py) => ({
        x: px * cosZ - py * sinZ,
        y: px * sinZ + py * cosZ,
      });
      const quad = [
        rotPt(-hw + c.tl.x * scale * cardScale, -hh + c.tl.y * scale * cardScale),
        rotPt(hw + c.tr.x * scale * cardScale, -hh + c.tr.y * scale * cardScale),
        rotPt(hw + c.br.x * scale * cardScale, hh + c.br.y * scale * cardScale),
        rotPt(-hw + c.bl.x * scale * cardScale, hh + c.bl.y * scale * cardScale),
      ];
      const warped = warpCanvasByQuad(offscreen, quad);
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.24)";
      ctx.shadowBlur = 18 * (scale / 2.5);
      ctx.shadowOffsetY = 6 * (scale / 2.5);
      ctx.drawImage(warped.canvas, cx + warped.drawOffsetX, cy + warped.drawOffsetY);
      ctx.restore();
    } else if (tiltX !== 0 || tiltY !== 0) {
      const offscreen = document.createElement("canvas");
      offscreen.width = cardW;
      offscreen.height = cardH;
      const octx = offscreen.getContext("2d");
      drawCardContents(octx, card, cardW, cardH, pad, coverSize, gap, scale, coverImg, storyLines);

      const hw = (cardW / 2) * cardScale;
      const hh = (cardH / 2) * cardScale;
      const pDist = 600 * scale;
      const quad = [
        project3DPoint(-hw, -hh, tiltX, tiltY, rotZ, pDist),
        project3DPoint(hw, -hh, tiltX, tiltY, rotZ, pDist),
        project3DPoint(hw, hh, tiltX, tiltY, rotZ, pDist),
        project3DPoint(-hw, hh, tiltX, tiltY, rotZ, pDist),
      ];
      const warped = warpCanvasByQuad(offscreen, quad);
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.24)";
      ctx.shadowBlur = 18 * (scale / 2.5);
      ctx.shadowOffsetY = 6 * (scale / 2.5);
      ctx.drawImage(warped.canvas, cx + warped.drawOffsetX, cy + warped.drawOffsetY);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((rotZ * Math.PI) / 180);
      ctx.scale(cardScale, cardScale);
      ctx.shadowColor = "rgba(0, 0, 0, 0.24)";
      ctx.shadowBlur = 18 * (scale / 2.5);
      ctx.shadowOffsetY = 6 * (scale / 2.5);
      drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 12 * scale);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.translate(-cardW / 2, -cardH / 2);
      drawCardContents(ctx, card, cardW, cardH, pad, coverSize, gap, scale, coverImg, storyLines);
      ctx.restore();
    }
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Gagal membuat PNG"));
    }, "image/png");
  });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}