import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { collides, moveWithCollision, resolveLanding } from "./world";

describe("skydive landing", () => {
  it("leaves an unobstructed landing unchanged", () => {
    const landing = resolveLanding(-720, -600, 0);
    expect(landing).toEqual({ x: -720, y: 0, z: -600 });
    expect(collides(landing.x, landing.z, 0.45, landing.y)).toBe(false);
  });

  it("moves an elevated landing out of a wall so walking can resume", () => {
    expect(collides(-721.3, -610.2, 0.45, 3.7)).toBe(true);

    const landing = resolveLanding(-721.3, -610.2, 3.7);
    expect(collides(landing.x, landing.z, 0.45, landing.y)).toBe(false);
    expect(Math.abs(landing.y - 3.7)).toBeLessThanOrEqual(0.65);

    const pos = new THREE.Vector3(landing.x, landing.y, landing.z);
    const before = pos.clone();
    for (const [dx, dz] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]] as const) {
      pos.copy(before);
      moveWithCollision(pos, dx, dz, 0.45, landing.y);
      if (pos.distanceTo(before) > 0.01) break;
    }
    expect(pos.distanceTo(before)).toBeGreaterThan(0.01);
  });
});
