import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const coreSource = readFileSync(new URL("js/core.js", root), "utf8");
const systemsSource = readFileSync(new URL("js/systems.js", root), "utf8");

function extractFunction(source, name) {
  const start = source.indexOf("function " + name + "(");
  assert.notEqual(start, -1, "Missing function: " + name);
  const brace = source.indexOf("{", start);
  let depth = 0;
  let quote = "";
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let i = brace; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];
    if (lineComment) {
      if (char === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === "*" && next === "/") {
        blockComment = false;
        i++;
      }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "/" && next === "/") {
      lineComment = true;
      i++;
      continue;
    }
    if (char === "/" && next === "*") {
      blockComment = true;
      i++;
      continue;
    }
    if (char === "'" || char === '"' || char.charCodeAt(0) === 96) {
      quote = char;
      continue;
    }
    if (char === "{") depth++;
    if (char === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error("Unclosed function: " + name);
}

function extractArrayDeclaration(source, name) {
  const marker = "const " + name + "=";
  let start = source.indexOf(marker);
  assert.notEqual(start, -1, "Missing array: " + name);
  start += marker.length;
  while (/\s/.test(source[start])) start++;
  let depth = 0;
  let quote = "";
  let escaped = false;
  for (let i = start; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "'" || char === '"') quote = char;
    else if (char === "[") depth++;
    else if (char === "]" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error("Unclosed array: " + name);
}

const trackDefinitions = vm.runInNewContext(
  "(" + extractArrayDeclaration(coreSource, "trackDefinitions") + ")"
);
const coreFunctions = [
  "pointSegmentDistance",
  "catmullRom",
  "createGate",
  "distanceToOpenPath",
  "createUndergroundLevel"
].map((name) => extractFunction(coreSource, name));
const systemFunctions = [
  "nearestTrackIndexNear",
  "hitUndergroundRailing"
].map((name) => extractFunction(systemsSource, name));

const sandbox = {
  WORLD_SCALE: 1.55,
  WORLD_WIDTH: Math.round(1000 * 1.55 * 1.65),
  WORLD_HEIGHT: Math.round(650 * 1.55 * 1.65),
  CAR_WIDTH: 14
};
vm.createContext(sandbox);
vm.runInContext(
  coreFunctions.concat(systemFunctions).join("\n") +
    "\nlet activeTrack = {};\nfunction setActiveTrack(track) { activeTrack = track; }",
  sandbox
);

function makeSurfaceSamples(definition) {
  const expansion = definition.isCustom ? 1 : 1.08;
  const points = definition.points.map((point) => ({
    x: point[0] * expansion * sandbox.WORLD_SCALE,
    y: point[1] * expansion * sandbox.WORLD_SCALE
  }));
  const samples = [];
  for (let i = 0; i < points.length; i++) {
    const p0 = points[(i - 1 + points.length) % points.length];
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    const p3 = points[(i + 2) % points.length];
    for (let step = 0; step < 16; step++) {
      samples.push(sandbox.catmullRom(p0, p1, p2, p3, step / 16));
    }
  }
  return samples;
}

function makeCarAt(point, before, after, progress) {
  const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
  return {
    x: point.x,
    y: point.y,
    dx: (after.x - before.x) / length,
    dy: (after.y - before.y) / length,
    v: 4,
    tunnelProgress: progress
  };
}

for (const [definitionIndex, kind] of [[12, "jungle"], [13, "snow"]]) {
  const definition = trackDefinitions[definitionIndex];
  test(definition.name + " cave route simulation", () => {
    const surfaceSamples = makeSurfaceSamples(definition);
    const tunnel = sandbox.createUndergroundLevel(
      surfaceSamples,
      definition.roadWidth,
      kind
    );
    sandbox.setActiveTrack({ underground: tunnel });

    assert.equal(tunnel.samples.length, 397, "Cave sample count changed unexpectedly");
    assert.equal(tunnel.crossings.length, 3, "Expected three stacked crossings");

    let previousIndex = 0;
    for (let i = 0; i < tunnel.samples.length; i++) {
      const point = tunnel.samples[i];
      const index = sandbox.nearestTrackIndexNear(
        point.x, point.y, tunnel.samples, previousIndex, 48
      );
      assert.ok(index >= previousIndex, "Progress moved backwards at sample " + i);
      assert.ok(Math.abs(index - i) <= 2, "Progress jumped decks at sample " + i);
      previousIndex = index;
    }

    for (const crossing of tunnel.crossings) {
      assert.ok(crossing.lowerRange[0] <= crossing.lower);
      assert.ok(crossing.lowerRange[1] >= crossing.lower);
      assert.ok(crossing.upperRange[0] <= crossing.upper);
      assert.ok(crossing.upperRange[1] >= crossing.upper);
      assert.ok(
        crossing.lowerRange[1] < crossing.upperRange[0] ||
        crossing.upperRange[1] < crossing.lowerRange[0],
        "Opposite deck visibility ranges overlap"
      );
    }

    for (let i = 3; i < tunnel.samples.length - 3; i++) {
      const point = tunnel.samples[i];
      const before = tunnel.samples[i - 1];
      const after = tunnel.samples[i + 1];
      const centerCar = makeCarAt(point, before, after, i);
      assert.equal(
        sandbox.hitUndergroundRailing(centerCar, point.x, point.y),
        false,
        "A car on the road centreline hit a wall at sample " + i
      );

      for (const rail of tunnel.rails) {
        const wallPoint = rail.points[i];
        const wallCar = makeCarAt(wallPoint, before, after, i);
        assert.equal(
          sandbox.hitUndergroundRailing(wallCar, point.x, point.y),
          true,
          "The wall collision was missed at sample " + i
        );
      }
    }
  });
}
