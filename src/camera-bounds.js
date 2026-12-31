import { Raycaster } from 'three';
import { clampToRing, pointInRing } from './geo.js';
import { gate, eastGate, busStop } from './survey.js';

// Resist only the outward component of this frame's displacement. Reapplying
// a limit to a stationary point must not make the map drift back to campus.
function constrain(p, previous, ring, margin) {
  if (previous) {
    const edge = { ...previous };
    clampToRing(edge, ring, 0);
    const dx = previous.x - edge.x, dz = previous.z - edge.z;
    const distance = Math.hypot(dx, dz);
    const buffer = margin / 2;
    if (distance > margin - buffer) {
      const outward = ((p.x - previous.x) * dx + (p.z - previous.z) * dz) / distance;
      if (outward > 0) {
        const resistance = Math.min(1, (distance - margin + buffer) / buffer);
        p.x -= dx / distance * resistance * outward;
        p.z -= dz / distance * resistance * outward;
      }
    }
  }
  clampToRing(p, ring, margin);
  return { x: p.x, z: p.z };
}

export class CampusBounds {
  constructor(baseRingLocal, terrain, obstacles = []) {
    this.ring = baseRingLocal?.length >= 3 ? baseRingLocal : null;
    this.terrain = terrain;
    const peak = terrain?.meta?.campusBase?.highestPoint?.elevationM;
    this.ceiling = 180 + Math.max(0, (peak ?? 0) - (terrain?.referenceElevation ?? 0));
    // Use campus.interactiveMeshes, never the heightless walk obstacles.
    this.meshes = obstacles.filter(obj => obj.isMesh);
    for (const mesh of this.meshes) mesh.updateWorldMatrix(true, false);
    this.raycaster = new Raycaster();
  }

  walkable(x, z) {
    if (!this.ring || pointInRing(x, z, this.ring)) return true;
    // Keep the gate approaches and bus stop reachable, not the entire perimeter.
    return [gate, eastGate, busStop].some(p => Math.hypot(x-p.x, z-p.z) <= 35);
  }

  fly(position) {
    if (!this.ring) return;
    this.previousFlight = constrain(position, this.previousFlight, this.ring, 50);
    const floor = (this.terrain?.heightAtLocal?.(position.x, position.z) ?? 0) + 1.6;
    position.y = Math.max(floor, Math.min(position.y, this.ceiling));
  }

  overview(position, target, pullingAway = false) {
    if (this.ring) {
      const { x, z } = target;
      this.previousTarget = constrain(target, this.previousTarget, this.ring, 30);
      position.x += target.x - x;
      position.z += target.z - z;
    }
    if (!this.meshes.length) return;
    const caster = this.raycaster;
    const direction = caster.ray.direction.subVectors(position, target);
    const distance = direction.length();
    if (distance > 120 || distance <= 10) return;
    direction.normalize();
    caster.ray.origin.copy(target);
    caster.far = distance + .5;
    // Ignore exits from the selected building when looking at its centre.
    const hit = caster.intersectObjects(this.meshes, false).find(h =>
      h.face && h.face.normal.clone().transformDirection(h.object.matrixWorld).dot(direction) < 0);
    if (hit && hit.distance >= 10.5) {
      if (!pullingAway) {
        caster.ray.at(hit.distance - .5, position);
        return;
      }
      // OrbitControls measures zoom from the last resolved eye. Preserve
      // the requested radius and tilt up until the sightline clears the roof.
      const azimuth = Math.atan2(direction.x, direction.z);
      let polar = Math.acos(direction.y);
      do {
        polar = Math.max(.001, polar - .08);
        direction.setFromSphericalCoords(1, polar, azimuth);
      } while (polar > .001 && caster.intersectObject(hit.object, false).length);
      caster.ray.at(distance, position);
    }
  }
}
