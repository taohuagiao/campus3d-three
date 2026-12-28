export const ORIGIN = { lon: 110.9733, lat: 21.4683 };
export const METERS_PER_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
export const METERS_PER_LAT = 110540;

/** Convert WGS84 lon/lat to a local metric frame: +x east, +z south. */
export function lonLatToLocal(lon, lat) {
  return {
    x: (lon - ORIGIN.lon) * METERS_PER_LON,
    z: -(lat - ORIGIN.lat) * METERS_PER_LAT,
  };
}

export function localToLonLat(x, z) {
  return {
    lon: ORIGIN.lon + x / METERS_PER_LON,
    lat: ORIGIN.lat - z / METERS_PER_LAT,
  };
}

/** Convert a GeoJSON lon/lat ring into local world x/z points. */
export function ringToLocal(ring) {
  return ring.map(([lon, lat]) => {
    const point = lonLatToLocal(lon, lat);
    return [point.x, point.z];
  });
}

/** Three.js Shape uses XY; world z is -shape.y after rotateX(-PI/2). */
export function ringToShapePoints(ring) {
  return ring.map(([lon, lat]) => {
    const point = lonLatToLocal(lon, lat);
    return [point.x, -point.z];
  });
}

export function polygonRings(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

export function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    const intersects =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function pointInPolygon(x, z, rings) {
  if (!rings.length) return false;
  if (!pointInRing(x, z, rings[0])) return false;
  for (let i = 1; i < rings.length; i += 1) {
    if (pointInRing(x, z, rings[i])) return false;
  }
  return true;
}

function segmentFraction(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  if (len2 === 0) return 0;
  const t = ((px - ax) * dx + (pz - az) * dz) / len2;
  return Math.max(0, Math.min(1, t));
}

export function distanceToSegment(px, pz, ax, az, bx, bz) {
  const t = segmentFraction(px, pz, ax, az, bx, bz);
  return Math.hypot(px - (ax + t * (bx - ax)), pz - (az + t * (bz - az)));
}

/** Constrain horizontal movement to a polygon plus a margin in metres. */
export function clampToRing(position, ring, margin) {
  const { x, z } = position;
  if (pointInRing(x, z, ring)) return;
  let nearest = Infinity, nearX, nearZ;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j];
    const [bx, bz] = ring[i];
    const t = segmentFraction(x, z, ax, az, bx, bz);
    const px = ax + t * (bx - ax), pz = az + t * (bz - az);
    const distance = Math.hypot(x - px, z - pz);
    if (distance <= margin) return;
    if (distance < nearest) {
      nearest = distance;
      nearX = px;
      nearZ = pz;
    }
  }
  position.x = nearX + (x - nearX) * margin / nearest;
  position.z = nearZ + (z - nearZ) * margin / nearest;
}

export function distanceToRing(px, pz, ring) {
  let min = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const d = distanceToSegment(px, pz, ax, az, bx, bz);
    if (d < min) min = d;
  }
  return min;
}

export function ringBounds(ring) {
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
  return { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
}
