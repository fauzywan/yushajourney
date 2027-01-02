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
    if (!src.startsWith("data:") && !src.startsWith("blob:") && !src.startsWith("/")) {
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

function drawImageCover(ctx, img, x, y, w, h) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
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

function drawCardContents(ctx, card, cardW, cardH, pad, coverSize, gap, scale, coverImg) {
  const cardRadius = (card.cardRadius ?? 12) * scale;
  drawRoundedRect(ctx, 0, 0, cardW, cardH, cardRadius);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  const innerLeft = pad;
  const innerTop = (cardH - coverSize) / 2;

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
  const textMaxW = Math.max(0, cardW - pad * 2 - coverSize - gap - 2 * scale);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#111827";
  ctx.font = `700 ${Math.round(13 * scale)}px Inter, Arial, sans-serif`;
  ctx.fillText(truncateText(ctx, card.title, textMaxW), textX, innerTop + coverSize * 0.35);

  ctx.fillStyle = "#6b7280";
  ctx.font = `500 ${Math.round(10.5 * scale)}px Inter, Arial, sans-serif`;
  ctx.fillText(truncateText(ctx, card.artist, textMaxW), textX, innerTop + coverSize * 0.72);
}

export async function renderExportPngBlob({
  ratio,
  photoUrl,
  photoTransform = { x: 0, y: 0, scale: 1 },
  cards,
  editorPage = "slider",
}) {
  const isV2 = editorPage === "corner";
  const width = 1080;
  const height = ratio === "9:16" ? 1920 : 1080;
  const scale = width / REF_STAGE_WIDTH;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#f2eded");
  bgGrad.addColorStop(0.5, "#f9f7f7");
  bgGrad.addColorStop(1, "#e8dfdf");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  if (photoUrl) {
    const photo = await loadImageCorsSafe(photoUrl);
    if (photo && photo.width > 0 && photo.height > 0) {
      const imgRatio = photo.width / photo.height;
      const boxRatio = width / height;
      let drawW = width;
      let drawH = height;
      if (imgRatio > boxRatio) {
        drawH = width / imgRatio;
      } else {
        drawW = height * imgRatio;
      }
      const pScale = Math.max(0.5, Number(photoTransform?.scale ?? 1) || 1);
      const px = ((Number(photoTransform?.x ?? 0) || 0) / 100) * width;
      const py = ((Number(photoTransform?.y ?? 0) || 0) / 100) * height;
      ctx.save();
      ctx.translate(width / 2 + px, height / 2 + py);
      ctx.scale(pScale, pScale);
      ctx.drawImage(photo, -drawW / 2, -drawH / 2, drawW, drawH);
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

    if (isV2) {
      const cardScale = card.scaleSquare ?? 0.84;
      const s = scale * cardScale;
      const boxW = (card.cardWidth ?? 108) * s;
      const boxH = (card.cardHeight ?? card.cardWidth ?? 108) * s;
      const boxRadius = (card.cardRadius ?? 12) * s;
      const titleGap = 6 * s;
      const titleSize = 11.5 * s;
      const artistSize = 9.5 * s;
      const totalH = boxH + titleGap + titleSize + 2 * s + artistSize;
      const topY = -totalH / 2;

      ctx.save();
      ctx.translate(cx, cy);

      // Cover with shadow
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
      ctx.shadowBlur = 18 * (s / 2.5);
      ctx.shadowOffsetY = 6 * (s / 2.5);
      drawRoundedRect(ctx, -boxW / 2, topY, boxW, boxH, boxRadius);
      ctx.fillStyle = "#1c1818";
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, -boxW / 2, topY, boxW, boxH, boxRadius);
      ctx.clip();
      if (coverImg) {
        drawImageCover(ctx, coverImg, -boxW / 2, topY, boxW, boxH);
      }
      ctx.restore();

      // Title & artist centered below cover
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
      ctx.shadowBlur = 4 * s;
      ctx.shadowOffsetY = 1 * s;

      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${Math.max(10, Math.round(titleSize))}px Inter, Arial, sans-serif`;
      ctx.fillText(truncateText(ctx, card.title, boxW + 8 * s), 0, topY + boxH + titleGap);

      ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
      ctx.font = `500 ${Math.max(9, Math.round(artistSize))}px Inter, Arial, sans-serif`;
      ctx.fillText(
        truncateText(ctx, card.artist, boxW + 8 * s),
        0,
        topY + boxH + titleGap + titleSize + 2 * s
      );

      ctx.restore();
      continue;
    }

    // v1 card export
    const cardScale = card.scaleCard ?? 1;
    const s = scale * cardScale;
    const pad = 7 * s;
    const coverSize = 44 * s;
    const gap = 8 * s;
    const minCardW = 152 * s;
    const maxCardW = 228 * s;
    const maxTextW = maxCardW - pad * 2 - coverSize - gap - 4 * s;

    ctx.font = `700 ${Math.round(13 * s)}px Inter, Arial, sans-serif`;
    const titleW = ctx.measureText(card.title || "").width;
    ctx.font = `500 ${Math.round(10.5 * s)}px Inter, Arial, sans-serif`;
    const artistW = ctx.measureText(card.artist || "").width;

    const neededTextW = Math.min(maxTextW, Math.max(titleW, artistW));
    const cardW =
      card.cardWidth != null
        ? Math.ceil(card.cardWidth * s)
        : Math.ceil(
          Math.max(minCardW, Math.min(maxCardW, pad * 2 + coverSize + gap + neededTextW + 6 * s))
        );
    const cardH =
      card.cardHeight != null
        ? Math.ceil(card.cardHeight * s)
        : Math.ceil(pad * 2 + coverSize);
    const cardRadius = (card.cardRadius ?? 12) * s;

    const tiltX = card.tiltX || 0;
    const tiltY = card.tiltY || 0;
    const rotZ = card.rotation || 0;
    const useCornerWarp = hasCustomCorners(card.corners);

    if (useCornerWarp) {
      const offscreen = document.createElement("canvas");
      offscreen.width = cardW;
      offscreen.height = cardH;
      const octx = offscreen.getContext("2d");
      drawCardContents(octx, card, cardW, cardH, pad, coverSize, gap, s, coverImg);

      const hw = cardW / 2;
      const hh = cardH / 2;
      const c = card.corners;
      const radZ = (rotZ * Math.PI) / 180;
      const cosZ = Math.cos(radZ);
      const sinZ = Math.sin(radZ);
      const rotPt = (px, py) => ({
        x: px * cosZ - py * sinZ,
        y: px * sinZ + py * cosZ,
      });
      const quad = [
        rotPt(-hw + c.tl.x * s, -hh + c.tl.y * s),
        rotPt(hw + c.tr.x * s, -hh + c.tr.y * s),
        rotPt(hw + c.br.x * s, hh + c.br.y * s),
        rotPt(-hw + c.bl.x * s, hh + c.bl.y * s),
      ];
      const warped = warpCanvasByQuad(offscreen, quad);
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.24)";
      ctx.shadowBlur = 18 * (s / 2.5);
      ctx.shadowOffsetY = 6 * (s / 2.5);
      ctx.drawImage(warped.canvas, cx + warped.drawOffsetX, cy + warped.drawOffsetY);
      ctx.restore();
    } else if (tiltX !== 0 || tiltY !== 0) {
      const offscreen = document.createElement("canvas");
      offscreen.width = cardW;
      offscreen.height = cardH;
      const octx = offscreen.getContext("2d");
      drawCardContents(octx, card, cardW, cardH, pad, coverSize, gap, s, coverImg);

      const hw = cardW / 2;
      const hh = cardH / 2;
      const pDist = 600 * s;
      const quad = [
        project3DPoint(-hw, -hh, tiltX, tiltY, rotZ, pDist),
        project3DPoint(hw, -hh, tiltX, tiltY, rotZ, pDist),
        project3DPoint(hw, hh, tiltX, tiltY, rotZ, pDist),
        project3DPoint(-hw, hh, tiltX, tiltY, rotZ, pDist),
      ];
      const warped = warpCanvasByQuad(offscreen, quad);
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.24)";
      ctx.shadowBlur = 18 * (s / 2.5);
      ctx.shadowOffsetY = 6 * (s / 2.5);
      ctx.drawImage(warped.canvas, cx + warped.drawOffsetX, cy + warped.drawOffsetY);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((rotZ * Math.PI) / 180);
      ctx.shadowColor = "rgba(0, 0, 0, 0.24)";
      ctx.shadowBlur = 18 * (s / 2.5);
      ctx.shadowOffsetY = 6 * (s / 2.5);
      drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, cardRadius);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.translate(-cardW / 2, -cardH / 2);
      drawCardContents(ctx, card, cardW, cardH, pad, coverSize, gap, s, coverImg);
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