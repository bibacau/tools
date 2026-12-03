/** The requested new look applies once; subsequent explicit theme choices persist. */
export const themeNames: Record<string, string> = {
  "sunday-picnic": "Sunday Picnic",
  dark: "Dark",
  light: "Light",
  system: "System",
  "cozy-forest": "Cozy forest",
  "pocket-post": "Pocket Post",
};
export const themeRevision = "sunday-picnic-1";
export function appearancePreferences(
  saved: Record<string, any>,
): Record<string, any> {
  return {
    ...saved,
    theme:
      saved.themeRevision === themeRevision ? saved.theme : "sunday-picnic",
  };
}
