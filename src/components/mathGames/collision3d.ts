/**
 * Lightweight, zero-allocation 2D/3D horizontal obstacle collision system.
 * Prevents players, pets, and actors from walking through trees, boulders,
 * fences, cottages, stalls, wells, and walls, providing smooth sliding projection.
 */

export type ColliderType = 'circle' | 'box';

export interface CircleCollider {
  type: 'circle';
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  type: 'box';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type WorldCollider = CircleCollider | BoxCollider;

/**
 * Creates a circular trunk/rock/prop collider.
 */
export function makeTreeCollider(x: number, z: number, radius = 0.72): CircleCollider {
  return { type: 'circle', x, z, radius };
}

/**
 * Creates an axis-aligned box collider from center and size.
 */
export function makeBoxCollider(cx: number, cz: number, width: number, depth: number): BoxCollider {
  const hw = Math.abs(width) / 2;
  const hd = Math.abs(depth) / 2;
  return {
    type: 'box',
    minX: cx - hw,
    maxX: cx + hw,
    minZ: cz - hd,
    maxZ: cz + hd
  };
}

/**
 * Resolves horizontal collision for a position `{ x, z }` against world colliders.
 * Modifies pos.x and pos.z in-place. Smooth sliding projection is applied.
 */
export function resolveHorizontalCollisions(
  pos: { x: number; z: number },
  radius: number,
  colliders: readonly WorldCollider[],
  iterations = 2
): boolean {
  if (!colliders || colliders.length === 0) return false;
  let collided = false;

  for (let iter = 0; iter < iterations; iter++) {
    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (col.type === 'circle') {
        const dx = pos.x - col.x;
        const dz = pos.z - col.z;
        const distSq = dx * dx + dz * dz;
        const minDist = radius + col.radius;
        if (distSq < minDist * minDist) {
          collided = true;
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = minDist - dist;
            pos.x += (dx / dist) * overlap;
            pos.z += (dz / dist) * overlap;
          } else {
            // Right on top of center - push in default direction
            pos.z += minDist;
          }
        }
      } else {
        // Box collider
        const nearestX = Math.max(col.minX, Math.min(col.maxX, pos.x));
        const nearestZ = Math.max(col.minZ, Math.min(col.maxZ, pos.z));
        const dx = pos.x - nearestX;
        const dz = pos.z - nearestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          collided = true;
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const overlap = radius - dist;
            pos.x += (dx / dist) * overlap;
            pos.z += (dz / dist) * overlap;
          } else {
            // Point is inside the box: push out along the nearest edge
            const dLeft = Math.abs(pos.x - col.minX);
            const dRight = Math.abs(col.maxX - pos.x);
            const dTop = Math.abs(pos.z - col.minZ);
            const dBottom = Math.abs(col.maxZ - pos.z);
            const minEdge = Math.min(dLeft, dRight, dTop, dBottom);

            if (minEdge === dLeft) pos.x = col.minX - radius;
            else if (minEdge === dRight) pos.x = col.maxX + radius;
            else if (minEdge === dTop) pos.z = col.minZ - radius;
            else pos.z = col.maxZ + radius;
          }
        }
      }
    }
  }

  return collided;
}
