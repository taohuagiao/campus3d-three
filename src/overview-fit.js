const DEG = Math.PI / 180;

// Fit the overview camera to the campus boundary ring.
//
// The camera looks down at `elevationDeg` above the horizon. The campus's
// longer horizontal axis is placed along the screen's longer axis: vertical
// on portrait phones, horizontal on landscape desktops. `margin` is the
// fraction of the half-viewport the outline is allowed to occupy (< 1 leaves
// a small, even border so the whole boundary stays visible).
export function fitOverview({
  ring,
  aspect = 1,
  fov = 40,
  heightAt = null,
  elevationDeg = 70,
  margin = 0.94,
  minDistance = 200,
} = {}) {
  if (!Array.isArray(ring) || ring.length < 3) return null;
  if (!(aspect > 0) || !(fov > 0 && fov < 180) || !(margin > 0 && margin <= 1)) return null;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const point of ring) {
    const x = point?.[0], z = point?.[1];
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  if (!Number.isFinite(minX)) return null;

  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const height = (x, z) => {
    const y = heightAt ? heightAt(x, z) : 0;
    return Number.isFinite(y) ? y : 0;
  };
  // Match the target-height clamp applied by the overview bounds.
  const ty = Math.max(0, height(cx, cz));

  // az = 0 puts east-west (x) on the screen's horizontal axis; az = PI/2
  // puts north-south (z) there instead (and x on the vertical axis).
  const longAxisX = maxX - minX >= maxZ - minZ;
  const longAxisVertical = aspect < 1;

  const elevation = elevationDeg * DEG;
  const cosE = Math.cos(elevation), sinE = Math.sin(elevation);
  // Screen-space extent of the footprint when viewed at this elevation:
  // horizontal extent stays 1:1, the depth axis foreshortens by cos(elevation).
  const spanX = maxX - minX, spanZ = (maxZ - minZ) * cosE;
  // Put the longer ground axis (as it appears on screen) along the longer
  // screen axis. az = 0 keeps x horizontal, az = PI/2 puts z horizontal.
  const groundLongX = spanX >= spanZ;
  const azimuth = groundLongX === longAxisVertical ? Math.PI / 2 : 0;
  const back = {
    x: cosE * Math.sin(azimuth),
    y: sinE,
    z: cosE * Math.cos(azimuth),
  };
  const horizontal = Math.hypot(back.x, back.z);
  const right = horizontal > 1e-9
    ? { x: back.z / horizontal, y: 0, z: -back.x / horizontal }
    : { x: 1, y: 0, z: 0 };
  const up = {
    x: back.y * right.z - back.z * right.y,
    y: back.z * right.x - back.x * right.z,
    z: back.x * right.y - back.y * right.x,
  };

  const tanV = Math.tan((fov * DEG) / 2);
  const tanH = tanV * aspect;
  let distance = minDistance;
  const offsets = [];
  for (const point of ring) {
    const x = point?.[0], z = point?.[1];
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const dx = x - cx;
    const dy = height(x, z) - ty;
    const dz = z - cz;
    offsets.push([dx, dy, dz]);
    const screenX = dx * right.x + dy * right.y + dz * right.z;
    const screenY = dx * up.x + dy * up.y + dz * up.z;
    const towardCamera = dx * back.x + dy * back.y + dz * back.z;
    // depth = distance - towardCamera; keep |screen| <= margin * tan * depth.
    distance = Math.max(
      distance,
      Math.abs(screenX) / (margin * tanH) + towardCamera,
      Math.abs(screenY) / (margin * tanV) + towardCamera,
    );
  }
  // Farthest boundary point from the fitted eye; used to keep fog off campus.
  let farDistance = distance;
  for (const [dx, dy, dz] of offsets) {
    farDistance = Math.max(farDistance, Math.hypot(
      back.x * distance - dx,
      back.y * distance - dy,
      back.z * distance - dz,
    ));
  }

  return {
    target: { x: cx, y: ty, z: cz },
    position: {
      x: cx + back.x * distance,
      y: ty + back.y * distance,
      z: cz + back.z * distance,
    },
    distance,
    farDistance,
    azimuth,
    elevationDeg,
  };
}
