#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionRoot = path.resolve(__dirname, "..");
const rolloutRoot = path.join(extensionRoot, "output", "extension");
const latestBundleDir = path.join(rolloutRoot, "latest");
const artifactsDir = path.join(rolloutRoot, "artifacts");

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: extensionRoot,
      stdio: "inherit",
      shell: false,
      ...options,
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${command} ${args.join(" ")} exited with code ${code ?? 1}`));
    });
  });
}

async function assertRolloutBundle() {
  await stat(path.join(latestBundleDir, "manifest.json"));
  await stat(path.join(latestBundleDir, "rollout-integrity.json"));
  await stat(path.join(latestBundleDir, "rollout-metadata.json"));
}

async function removeOldArtifacts(artifactPrefix) {
  await mkdir(artifactsDir, { recursive: true });
  const files = await readdir(artifactsDir);
  await Promise.all(
    files
      .filter((name) => name.startsWith(artifactPrefix))
      .map((name) => rm(path.join(artifactsDir, name), { force: true })),
  );
}

async function main() {
  await assertRolloutBundle();

  const manifest = JSON.parse(await readFile(path.join(latestBundleDir, "manifest.json"), "utf8"));
  const version = String(manifest.version ?? "0.0.0");
  const artifactPrefix = `beautiful-home-screen-v${version}`;
  const zipFileName = `${artifactPrefix}.zip`;
  const zipPath = path.join(artifactsDir, zipFileName);

  await removeOldArtifacts(artifactPrefix);

  await run("zip", ["-r", "-q", zipPath, "."], { cwd: latestBundleDir });

  const zipBytes = await readFile(zipPath);
  const digest = sha256(zipBytes);
  const digestPath = `${zipPath}.sha256`;
  await writeFile(digestPath, `${digest}  ${zipFileName}\n`, "utf8");

  const metadata = {
    name: manifest.name,
    version,
    createdAt: new Date().toISOString(),
    sourceBundle: latestBundleDir,
    artifactFile: zipPath,
    sha256File: digestPath,
    bytes: zipBytes.byteLength,
    sha256: digest,
  };

  const metadataPath = path.join(artifactsDir, `${artifactPrefix}.json`);
  await writeFile(metadataPath, JSON.stringify(metadata, null, 2), "utf8");

  console.log("[release-artifact] created");
  console.log(`artifact: ${zipPath}`);
  console.log(`sha256:   ${digest}`);
  console.log(`metadata: ${metadataPath}`);
}

void main();
