import { test } from "node:test";
import assert from "node:assert/strict";
import { sceneAt } from "../src/lib/reel.ts";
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
    ...Array.from({ length: 5 }, (_, i) => "r4_" + (i - 2)),
  ];
  for (const path of paths) {
    const data = readFileSync(
      new URL("../public/qntm/" + path + ".webp", import.meta.url),
    );
    assert.equal(data.toString("ascii", 8, 12), "WEBP", path);
  }
});
