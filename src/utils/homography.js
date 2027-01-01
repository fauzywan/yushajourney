// Solve 8x8 linear system A*x = b via Gaussian elimination
export function solveLinear8(A, b) {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (pivot !== col) {
      [M[col], M[pivot]] = [M[pivot], M[col]];
    }
    const div = M[col][col] || 1e-12;
    for (let c = col; c <= n; c += 1) M[col][c] /= div;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c += 1) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }
  return M.map((row) => row[n]);
}

// Compute homography mapping fromPts (x,y) -> toPts (u,v)
export function computeHomography(fromPts, toPts) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i += 1) {
    const x = fromPts[i].x;
    const y = fromPts[i].y;
    const u = toPts[i].x;
    const v = toPts[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return solveLinear8(A, b);
}

export function hasCustomCorners(corners) {
  if (!corners) return false;
  return (
    corners.tl.x !== 0 ||
    corners.tl.y !== 0 ||
    corners.tr.x !== 0 ||
    corners.tr.y !== 0 ||
    corners.br.x !== 0 ||
    corners.br.y !== 0 ||
    corners.bl.x !== 0 ||
    corners.bl.y !== 0
  );
}

// Build CSS matrix3d() string warping (0,0)-(w,h) to the 4 corner offsets
export function cssMatrix3dFromCorners(w, h, corners, scale = 1) {
  if (!w || !h || !hasCustomCorners(corners)) return "";
  const src = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  const dst = [
    { x: corners.tl.x * scale, y: corners.tl.y * scale },
    { x: w + corners.tr.x * scale, y: corners.tr.y * scale },
    { x: w + corners.br.x * scale, y: h + corners.br.y * scale },
    { x: corners.bl.x * scale, y: h + corners.bl.y * scale },
  ];
  const [h0, h1, h2, h3, h4, h5, h6, h7] = computeHomography(src, dst);
  return `matrix3d(${h0}, ${h3}, 0, ${h6}, ${h1}, ${h4}, 0, ${h7}, 0, 0, 1, 0, ${h2}, ${h5}, 0, 1)`;
}

export function project3DPoint(x, y, axDeg, ayDeg, azDeg, perspectiveDist) {
  const ax = (axDeg * Math.PI) / 180;
  const ay = (ayDeg * Math.PI) / 180;
  const az = (azDeg * Math.PI) / 180;

  const cosZ = Math.cos(az);
  const sinZ = Math.sin(az);
  const x1 = x * cosZ - y * sinZ;
  const y1 = x * sinZ + y * cosZ;
  const z1 = 0;

  const cosY = Math.cos(ay);
  const sinY = Math.sin(ay);
  const x2 = x1 * cosY + z1 * sinY;
  const y2 = y1;
  const z2 = -x1 * sinY + z1 * cosY;

  const cosX = Math.cos(ax);
  const sinX = Math.sin(ax);
  const x3 = x2;
  const y3 = y2 * cosX - z2 * sinX;
  const z3 = y2 * sinX + z2 * cosX;

  const factor = perspectiveDist / Math.max(40, perspectiveDist - z3);
  return { x: x3 * factor, y: y3 * factor };
}
