import { test } from "node:test";
import assert from "node:assert/strict";
import { sceneAt, nextAngle } from "../src/lib/reel.ts";
const centers = [100, 300, 700];
test("scrolling in either direction clamps to the reel and respects unequal chapter heights", () => {
  assert.deepEqual(
    [-100, 200, 300, 500, 900, 400, 100].map(
      (y) => sceneAt(y, centers, true).frame,
    ),
    [0, 20, 40, 60, 80, 50, 0],
  );
});
test("reduced motion selects only the current chapter poster", () => {
  for (let y = 0; y <= 800; y++) {
    const { active, frame } = sceneAt(y, centers, false);
    assert.equal(frame, y < 200 ? 0 : y < 500 ? 40 : 80);
    assert.equal(frame, active * 40);
  }
});

import { readFileSync } from "node:fs";
test("every hero angle and scroll frame has a local WebP asset", () => {
  const paths = [
    ...Array.from({ length: 81 }, (_, i) => "reel/" + i),
    ...Array.from({ length: 61 }, (_, i) => "turn/" + i),
  ];
  for (const path of paths) {
    const data = readFileSync(
      new URL("../public/qntm/" + path + ".webp", import.meta.url),
    );
    assert.equal(data.toString("ascii", 8, 12), "WEBP", path);
  }
});
test("knot eases without overshoot and snaps for reduced motion", () => {
  const a = nextAngle(0, 30, 16, false);
  assert.ok(a > 0 && a < 30);
  assert.ok(
    Math.abs(nextAngle(a, 30, 16, false) - nextAngle(0, 30, 32, false)) < 1e-8,
  );
  assert.ok(nextAngle(a, -30, 16, false) < a);
  assert.equal(nextAngle(0, 40, 16, true), 30);
  assert.equal(nextAngle(0, -40, 16, true), -30);
});
