import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
const apkPath =
  process.argv[2] || "android/app/build/outputs/apk/release/app-release.apk";
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
if (!sdk) throw Error("Set ANDROID_HOME to the installed SDK");
const signer = path.join(sdk, "build-tools", "36.0.0", "apksigner");
const output = execFileSync(signer, ["verify", "--print-certs", apkPath], {
  encoding: "utf8",
});
const certificate = output.match(
  /certificate SHA-256 digest: ([a-f0-9]+)/,
)?.[1];
if (!certificate) throw Error("APK signature verification failed");
const expectedCertificate = (
  await readFile("android/next-signing-certificate.sha256", "utf8")
).trim();
if (
  !/^[a-f0-9]{64}$/.test(expectedCertificate) ||
  certificate !== expectedCertificate
)
  throw Error(
    "Signing identity differs from Personal OS Next. Refusing to replace its APK.",
  );
const badging = execFileSync(
  path.join(sdk, "build-tools", "36.0.0", "aapt"),
  ["dump", "badging", apkPath],
  { encoding: "utf8" },
);
const manifest = badging.match(
  /package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'/,
);
if (
  !manifest ||
  manifest[1] !== "com.bibacau.personalos.next" ||
  manifest[2] !== "11" ||
  manifest[3] !== "1.7.1"
)
  throw Error("Unexpected APK package or version");
if (
  !badging.includes("application-label:'Tools'") ||
  badging.includes("application-debuggable")
)
  throw Error("APK must be a non-debug Tools release");
const apk = await readFile(apkPath);
await mkdir("downloads", { recursive: true });
await writeFile("downloads/tools.apk", apk);
// Keep existing direct links usable after the rename.
await writeFile("downloads/personal-os-next.apk", apk);
await writeFile(
  "downloads/release.json",
  JSON.stringify(
    {
      name: "Tools",
      previousName: "Personal OS Next",
      version: "1.7.1",
      versionCode: 11,
      packageId: manifest[1],
      minAndroid: "7.0",
      minSdk: 24,
      targetSdk: 36,
      file: "tools.apk",
      sizeBytes: apk.length,
      sha256: createHash("sha256").update(apk).digest("hex"),
      signingCertificateSha256: certificate,
      edition: "Standalone local storage; no server sync",
      source: "https://github.com/bibacau/tools",
      license: "AGPL-3.0",
      realDeviceTested: false,
      separateInstallation: true,
      replacesPackage: null,
      legacyDownload: "legacy/personal-os-1.1.0.apk",
    },
    null,
    2,
  ) + "\n",
);
console.log("Verified signed APK copied to downloads/ with checksum metadata.");
