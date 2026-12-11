import { it, expect } from "vitest";
import { widgetLayout, websiteIcon } from "../src/web-widget-core";
it("six horizontal bubbles fit the standard widget and resize in both directions", () => {
  expect(widgetLayout(300, 120)).toEqual({ columns: 6, rows: 1, capacity: 6 });
  expect(widgetLayout(160, 120).capacity).toBe(3);
  expect(widgetLayout(300, 220).capacity).toBe(12);
  expect(widgetLayout(400, 120).columns).toBe(8);
  expect(widgetLayout(300, 220, 4).capacity).toBe(8);
});
it("chooses offline website symbols without a favicon request and respects custom choices", () => {
  expect(websiteIcon("youtube.com")).toBe("play");
  expect(websiteIcon("spotify.com")).toBe("music");
  expect(websiteIcon("example.com", "heart")).toBe("heart");
  expect(websiteIcon("github.com")).toBe("code");
  expect(() => websiteIcon("javascript:alert(1)")).toThrow();
});
