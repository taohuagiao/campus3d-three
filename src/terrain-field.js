/**
 * 校园地形的纯数学层（不依赖 three.js，便于 Node 下验证）。
 *
 * 设计要点：
 * - 校园内保留 FABDEM 真实起伏，但只有「好心亭山」一圈按距离抬升，
 *   其余场地仍压成平台，避免道路/广场等平贴地面与坡面脱节；
 * - 建筑占地做平台（pad）：footprint 内压到该楼处的地面标高，向外 PAD_FADE 米过渡，
 *   建筑整体抬到平台标高上，不会半埋或悬空；
 * - 校园外完整保留真实 DEM（含背景山脊），不再整体钳到 18m。
 */

export const PLATE = -0.22;
export const FIELD_STEP = 4;
export const FIELD_MARGIN = 100;
export const EDGE_BLEND = 60;
export const HILL_START = 22;
export const HILL_END = 115;
export const HILL_MAX = 26;
export const PAD_MARGIN = 6;
export const PAD_FADE = 14;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 好心亭山：按到山心的距离保留真实高程，其余校园地面保持平台。 */
export function hillFactor(x, z, hillCenter) {
  const d = Math.hypot(x - hillCenter.x, z - hillCenter.z);
  return 1 - smoothstep(HILL_START, HILL_END, d);
}

export function campusNatural(elevation, x, z, hillCenter, plate = PLATE) {
  const mask = hillFactor(x, z, hillCenter);
  if (mask <= 0) return plate;
  const top = clamp(elevation, -3.5, HILL_MAX);
  return plate + (top - plate) * mask;
}

/** 校园外的地面高度：紧贴边界处过渡到平台，越远越回归真实 DEM。 */
export function outerSurface(elevation, distanceToCampus, plate = PLATE) {
  const blend = smoothstep(0, EDGE_BLEND, distanceToCampus);
  return plate * (1 - blend) + clamp(elevation, -8, 48) * blend;
}

function prepareFootprints(footprints, rawElevation, hillCenter) {
  return footprints.map((rings) => {
    const outer = rings[0];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let cx = 0;
    let cz = 0;
    for (const [x, z] of outer) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      cx += x;
      cz += z;
    }
    cx /= outer.length || 1;
    cz /= outer.length || 1;
    return {
      rings,
      minX,
      maxX,
      minZ,
      maxZ,
      padHeight: campusNatural(rawElevation(cx, cz), cx, cz, hillCenter),
    };
  });
}

/** 返回 { mask, height }：mask=1 完全压平为平台，0 = 保留自然地面。 */
function padInfo(x, z, prepared, inPolygon, ringDistance) {
  let blend = 0;
  let padHeight = PLATE;
  for (const fp of prepared) {
    const margin = PAD_MARGIN + PAD_FADE;
    if (
      x < fp.minX - margin ||
      x > fp.maxX + margin ||
      z < fp.minZ - margin ||
      z > fp.maxZ + margin
    ) {
      continue;
    }
    let d = 0;
    if (!inPolygon(x, z, fp.rings)) {
      d = ringDistance(x, z, fp.rings[0]);
      if (d > margin) continue;
    }
    const m = d <= PAD_MARGIN ? 1 : 1 - smoothstep(PAD_MARGIN, margin, d);
    if (m > blend) {
      blend = m;
      padHeight = fp.padHeight;
    }
  }
  return { mask: blend, height: padHeight };
}

export function campusSurface(elevation, x, z, pad, hillCenter) {
  const natural = campusNatural(elevation, x, z, hillCenter);
  if (pad.mask <= 0) return natural;
  return pad.height * pad.mask + natural * (1 - pad.mask);
}

/**
 * 构建校园范围的高度栅格，供渲染网格与玩家/相机高度共用同一份数据。
 */
export function buildField(opts) {
  const {
    footprints = [],
    x0,
    z0,
    cols,
    rows,
    step,
    rawElevation,
    inPolygon,
    ringDistance,
    insideCampus,
    distanceToCampus,
    hillCenter,
  } = opts;
  const prepared = prepareFootprints(footprints, rawElevation, hillCenter);
  const heights = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row += 1) {
    const z = z0 + row * step;
    for (let col = 0; col < cols; col += 1) {
      const x = x0 + col * step;
      const elevation = rawElevation(x, z);
      let h;
      if (insideCampus(x, z)) {
        const pad = padInfo(x, z, prepared, inPolygon, ringDistance);
        h = campusSurface(elevation, x, z, pad, hillCenter);
      } else {
        h = outerSurface(elevation, distanceToCampus(x, z));
      }
      heights[row * cols + col] = h;
    }
  }
  return { x0, z0, step, cols, rows, heights };
}

/** 双线性采样栅格；超出范围返回 null。 */
export function sampleField(field, x, z) {
  if (!field) return null;
  const { x0, z0, step, cols, rows, heights } = field;
  const fx = (x - x0) / step;
  const fz = (z - z0) / step;
  if (fx < 0 || fz < 0 || fx > cols - 1 || fz > rows - 1) return null;
  const c0 = Math.min(cols - 2, Math.floor(fx));
  const r0 = Math.min(rows - 2, Math.floor(fz));
  const tx = fx - c0;
  const tz = fz - r0;
  const h00 = heights[r0 * cols + c0];
  const h10 = heights[r0 * cols + c0 + 1];
  const h01 = heights[(r0 + 1) * cols + c0];
  const h11 = heights[(r0 + 1) * cols + c0 + 1];
  const top = h00 * (1 - tx) + h10 * tx;
  const bottom = h01 * (1 - tx) + h11 * tx;
  return top * (1 - tz) + bottom * tz;
}

/** 根据环的包围盒算出栅格范围（含外扩）。 */
export function fieldBounds(ring, margin = FIELD_MARGIN, step = FIELD_STEP) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const x0 = minX - margin;
  const z0 = minZ - margin;
  const cols = Math.ceil((maxX + margin - x0) / step) + 1;
  const rows = Math.ceil((maxZ + margin - z0) / step) + 1;
  return { x0, z0, cols, rows, step };
}
