import { it, expect } from "vitest";
import { gestureViewport } from "../src/whiteboard-touch";
import { wheelSegments } from "../src/wheel-geometry";
import {
  waveformPeaks,
  recordingName,
  audioFileExtension,
  voiceTime,
} from "../src/voice-storage";
it("moves and zooms the same scene point with a two-finger midpoint, clamping scale", () => {
  expect(
    gestureViewport(
      [1, 0, 0, 1, 0, 0],
      { x: 100, y: 100, distance: 100 },
      { x: 130, y: 120, distance: 100 },
    ),
  ).toEqual([1, 0, 0, 1, 30, 20]);
  expect(
    gestureViewport(
      [1, 0, 0, 1, 30, 20],
      { x: 100, y: 100, distance: 100 },
      { x: 100, y: 100, distance: 200 },
    ),
  ).toEqual([2, 0, 0, 2, -40, -60]);
  expect(
    gestureViewport(
      [1, 0, 0, 1, 0, 0],
      { x: 0, y: 0, distance: 10 },
      { x: 0, y: 0, distance: 10000 },
    )[0],
  ).toBe(10);
});
it("wheel wedges correspond to actual positive weights and remain finite for empty/zero cases", () => {
  const values = wheelSegments([
    { label: "Zero", weight: 0 },
    { label: "One", weight: 1, color: "#000000" },
    { label: "Three", weight: 3, color: "#ffffff" },
  ]);
  expect(values.map((v) => [v.start, v.sweep, v.textColor])).toEqual([
    [0, 90, "#ffffff"],
    [90, 270, "#17251f"],
  ]);
  expect(values.every((v) => !v.path?.includes("NaN"))).toBe(true);
  expect(wheelSegments([{ label: "only", weight: 1 }])[0].path).toBeNull();
  expect(wheelSegments([{ label: "zero", weight: 0 }])).toEqual([]);
});
it("stores real peak envelopes including silence and uses stable default names and matching audio extensions", () => {
  expect(waveformPeaks(new Float32Array([0, 0, -0.5, 0.25, 1, 0]), 3)).toEqual([
    0, 0.5, 1,
  ]);
  expect(recordingName(3, "   ")).toBe("Recording 3");
  expect(recordingName(4, "  Idea ")).toBe("Idea");
  expect(recordingName(2, "a".repeat(130))).toHaveLength(120);
  expect(audioFileExtension("audio/webm;codecs=opus")).toBe("webm");
  expect(audioFileExtension("audio/mp4")).toBe("m4a");
  expect(voiceTime(61.5)).toBe("1:01");
});
