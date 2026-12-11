export function wheelSegments(
  entries: { label: string; weight: number; color?: string }[],
) {
  const weights = entries.map((e) =>
    Number.isFinite(+e.weight) ? Math.max(0, +e.weight) : 0,
  );
  const total = weights.reduce((a, b) => a + b, 0);
  if (!total || !Number.isFinite(total)) return [];
  let angle = 0;
  return entries.flatMap((e, i) => {
    const sweep = (weights[i] / total) * 360,
      start = angle;
    angle += sweep;
    if (!sweep) return [];
    const polar = (a: number) => {
      const r = ((a - 90) * Math.PI) / 180;
      return [160 + 150 * Math.cos(r), 160 + 150 * Math.sin(r)];
    };
    const [x1, y1] = polar(start),
      [x2, y2] = polar(angle),
      mid = start + sweep / 2;
    const color = /^#[0-9a-f]{6}$/i.test(e.color || "") ? e.color! : "#aac3a0";
    const rgb = [1, 3, 5]
      .map((p) => parseInt(color.slice(p, p + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const luminance = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    return [
      {
        index: i,
        start,
        sweep,
        mid,
        color,
        textColor: luminance > 0.179 ? "#17251f" : "#ffffff",
        path:
          sweep >= 359.999
            ? null
            : `M 160 160 L ${x1} ${y1} A 150 150 0 ${sweep > 180 ? 1 : 0} 1 ${x2} ${y2} Z`,
        x: 160 + 100 * Math.sin((mid * Math.PI) / 180),
        y: 160 - 100 * Math.cos((mid * Math.PI) / 180),
        label: e.label,
      },
    ];
  });
}
