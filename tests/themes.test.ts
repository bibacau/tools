import { expect, it } from "vitest";
import {
  appearancePreferences,
  themeRevision,
  themeNames,
} from "../src/themes";
it("applies the requested theme without mutating saved data or other preferences", () => {
  const original = {
    theme: "pocket-post",
    favorites: ["notes"],
    widgets: ["activity"],
    accent: "#123456",
  };
  expect(appearancePreferences(original)).toEqual({
    ...original,
    theme: "sunday-picnic",
  });
  expect(original.theme).toBe("pocket-post");
});
it("preserves explicit theme choices after the rollout, including all older themes", () => {
  for (const theme of Object.keys(themeNames))
    expect(appearancePreferences({ theme, themeRevision }).theme).toBe(theme);
});
