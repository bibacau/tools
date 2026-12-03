import { useEffect, useRef, useState } from "react";
import { download } from "./utils";
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { audioConversionArgs } from "./audio-utils";
export default function MP4MP3() {
  const engine = useRef<FFmpeg | null>(null),
    token = useRef(0),
    mounted = useRef(true);
  const [file, setFile] = useState<File | null>(null),
    [bitrate, setBitrate] = useState(192),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0),
    [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [result, setResult] = useState<Blob | null>(null);
  useEffect(
    () => () => {
      mounted.current = false;
      token.current++;
      engine.current?.terminate();
    },
    [],
  );
  function cancel() {
    token.current++;
    engine.current?.terminate();
    engine.current = null;
    setBusy(false);
    setStatus("Cancelled. Your original file is unchanged.");
  }
  async function convert() {
    if (!file) return;
    const job = ++token.current;
    setBusy(true);
    setError("");
    setResult(null);
    setProgress(0);
    let logs = "";
    try {
      if (!/\.mp4$/i.test(file.name) && file.type !== "video/mp4")
        throw Error("Choose an MP4 video.");
      if (file.size > 150 * 1024 * 1024)
        throw Error(
          "Choose a video under 150 MB. Browser conversion uses substantial memory.",
        );
      setStatus("Loading local audio engine (about 32 MB on first use)…");
      const { FFmpeg } = await import("@ffmpeg/ffmpeg");
      if (job !== token.current) return;
      const ff = new FFmpeg();
      engine.current = ff;
      ff.on("progress", ({ progress }) => {
        if (job === token.current)
          setProgress(Math.min(99, Math.max(0, Math.round(progress * 100))));
      });
      ff.on("log", ({ message }) => {
        logs = (logs + "\n" + message).slice(-16000);
      });
      await ff.load({
        coreURL: "/media-engine/ffmpeg-core.js",
        wasmURL: "/media-engine/ffmpeg-core.wasm",
      });
      if (job !== token.current) return;
      setStatus("Extracting and encoding audio locally…");
      await ff.writeFile("input.mp4", new Uint8Array(await file.arrayBuffer()));
      const exit = await ff.exec(
        audioConversionArgs("input.mp4", "audio.mp3", bitrate),
      );
      if (exit !== 0)
        throw Error(
          /matches no streams|does not contain any stream|Stream map.*matches no/i.test(
            logs,
          )
            ? "This video has no supported audio track."
            : "Cannot decode this MP4. It may be corrupt, encrypted, or use an unsupported codec.",
        );
      const bytes = await ff.readFile("audio.mp3");
      if (typeof bytes === "string" || !bytes.length)
        throw Error("No audio was produced.");
      if (job === token.current) {
        setResult(new Blob([new Uint8Array(bytes)], { type: "audio/mpeg" }));
        setProgress(100);
        setStatus("MP3 ready. Nothing was uploaded.");
      }
      await ff.deleteFile("input.mp4");
      await ff.deleteFile("audio.mp3");
      ff.terminate();
      engine.current = null;
    } catch (e) {
      if (job === token.current) {
        setError(
          (e as Error).message +
            " If the engine could not load, open this tool online once to cache it, or use the APK.",
        );
        engine.current?.terminate();
        engine.current = null;
      }
    } finally {
      if (mounted.current && job === token.current) setBusy(false);
    }
  }
  return (
    <section className="panel tool-stack">
      <h2>MP4 to MP3</h2>
      <p>
        Convert on this device. The APK bundles the engine; the website
        downloads and caches it on first use. Large videos may exceed your
        device’s memory.
      </p>
      <label>
        MP4 video
        <input
          type="file"
          accept="video/mp4,.mp4"
          disabled={busy}
          onChange={(e) => {
            setFile(e.target.files?.[0] || null);
            setResult(null);
            setError("");
          }}
        />
      </label>
      <label>
        MP3 quality
        <select
          value={bitrate}
          disabled={busy}
          onChange={(e) => setBitrate(Number(e.target.value))}
        >
          {[64, 128, 192, 256, 320].map((n) => (
            <option key={n} value={n}>
              {n} kbps{n === 192 ? " · recommended" : ""}
            </option>
          ))}
        </select>
      </label>
      <div className="action-row">
        <button
          className="primary"
          disabled={!file || busy}
          onClick={() => void convert()}
        >
          Convert to MP3
        </button>
        {busy && <button onClick={cancel}>Cancel conversion</button>}
        {result && (
          <button
            onClick={() =>
              download(
                file!.name.replace(/\.mp4$/i, "") + ".mp3",
                result,
                "audio/mpeg",
              )
            }
          >
            Download MP3 · {Math.round(result.size / 1024)} KB
          </button>
        )}
      </div>
      {busy && (
        <progress max={100} value={progress} aria-label="Conversion progress" />
      )}
      <p role="status">{status}</p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <small>
        FFmpeg core: GPL-2.0-or-later, wrapper: MIT. See bundled notices and
        source links. Conversion is single-threaded for broad WebView support.
      </small>
    </section>
  );
}
