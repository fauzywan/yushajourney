import qrcode from "qrcode-generator";

export function drawQrToCanvas(canvas, url, size = 64) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  canvas.width = size;
  canvas.height = size;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);

  try {
    const qr = qrcode(0, "M");
    qr.addData(url || "https://storymatcha.app");
    qr.make();
    const count = qr.getModuleCount();
    const pad = Math.round(size * 0.06);
    const cell = (size - pad * 2) / count;
    ctx.fillStyle = "#1c241d";
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (qr.isDark(r, c)) {
          ctx.fillRect(
            Math.floor(pad + c * cell),
            Math.floor(pad + r * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }
  } catch (_err) {
    // Pattern fallback if QR generation fails unexpectedly
    ctx.strokeStyle = "#1c241d";
    ctx.lineWidth = Math.max(2, size * 0.06);
    const m = size * 0.14;
    ctx.strokeRect(m, m, size * 0.24, size * 0.24);
    ctx.strokeRect(size - m - size * 0.24, m, size * 0.24, size * 0.24);
    ctx.strokeRect(m, size - m - size * 0.24, size * 0.24, size * 0.24);
    ctx.fillStyle = "#356842";
    ctx.fillRect(size * 0.44, size * 0.44, size * 0.16, size * 0.16);
    ctx.fillRect(size * 0.64, size * 0.64, size * 0.16, size * 0.16);
  }
}
