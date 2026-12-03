export function audioConversionArgs(
  input: string,
  output: string,
  bitrate: number,
) {
  if (![64, 128, 192, 256, 320].includes(bitrate))
    throw Error("Unsupported audio quality.");
  return [
    "-i",
    input,
    "-map",
    "0:a:0",
    "-vn",
    "-c:a",
    "libmp3lame",
    "-b:a",
    `${bitrate}k`,
    output,
  ];
}
