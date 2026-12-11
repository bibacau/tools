import { openDB } from "idb";
export type VoiceClip = {
  id: string;
  name: string;
  blob: Blob;
  duration: number;
  createdAt: number;
  mime: string;
  peaks: number[];
  sequence: number;
};
const database = () =>
  openDB("tools-voice-recordings", 1, {
    upgrade(db) {
      db.createObjectStore("clips", { keyPath: "id" }).createIndex(
        "name",
        "name",
      );
      db.createObjectStore("settings");
    },
  });
export function recordingName(sequence: number, name = "") {
  return name.trim().slice(0, 120) || `Recording ${sequence}`;
}
export function waveformPeaks(samples: Float32Array, bars = 600) {
  const size = Math.max(1, Math.ceil(samples.length / bars)),
    result: number[] = [];
  for (let i = 0; i < samples.length; i += size) {
    let peak = 0;
    for (let j = i; j < Math.min(samples.length, i + size); j++)
      peak = Math.max(peak, Math.abs(samples[j]));
    result.push(Math.min(1, peak));
  }
  return result;
}
export async function listClips() {
  const db = await database();
  try {
    return ((await db.getAll("clips")) as VoiceClip[]).sort(
      (a, b) => b.createdAt - a.createdAt,
    );
  } finally {
    db.close();
  }
}
export async function keepClip(
  value: Omit<VoiceClip, "id" | "name" | "sequence">,
  name = "",
) {
  if (!value.blob.size) throw Error("No audio was recorded.");
  const db = await database();
  try {
    const tx = db.transaction(["clips", "settings"], "readwrite");
    let sequence =
      Number((await tx.objectStore("settings").get("sequence")) || 0) + 1;
    if (!name.trim())
      while (
        await tx
          .objectStore("clips")
          .index("name")
          .count(recordingName(sequence))
      )
        sequence++;
    const clip: VoiceClip = {
      ...value,
      id: crypto.randomUUID(),
      sequence,
      name: recordingName(sequence, name),
    };
    await tx.objectStore("clips").put(clip);
    await tx.objectStore("settings").put(sequence, "sequence");
    await tx.done;
    return clip;
  } finally {
    db.close();
  }
}
export async function renameClip(id: string, name: string) {
  const db = await database();
  try {
    const tx = db.transaction("clips", "readwrite"),
      clip = (await tx.store.get(id)) as VoiceClip | undefined;
    if (!clip) throw Error("Recording no longer exists.");
    await tx.store.put({ ...clip, name: recordingName(clip.sequence, name) });
    await tx.done;
  } finally {
    db.close();
  }
}
export async function deleteClip(id: string) {
  const db = await database();
  try {
    await db.delete("clips", id);
  } finally {
    db.close();
  }
}
export const audioFileExtension = (mime: string) =>
  mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
export const voiceTime = (seconds: number) => {
  const n = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
};
