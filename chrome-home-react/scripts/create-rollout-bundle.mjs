#!/usr/bin/env node
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionRoot = path.resolve(__dirname, "..");
const distDir = path.join(extensionRoot, "dist");
const outputRoot = path.join(extensionRoot, "output", "extension");

const REQUIRED_DIST_FILES = ["manifest.json", "index.html", "popup.html", "background.js", "assets"];

function asPosixPath(value) {
  return value.split(path.sep).join("/");
}

function sha256(input) {
  return createHash("sha256").update(input).digest("hex");
}

function nowIso() {
  const sourceDateEpochRaw = process.env.SOURCE_DATE_EPOCH?.trim();
  if (!sourceDateEpochRaw) {
    return new Date().toISOString();
  }

  const sourceDateEpoch = Number.parseInt(sourceDateEpochRaw, 10);
  if (!Number.isFinite(sourceDateEpoch) || sourceDateEpoch <= 0) {
    return new Date().toISOString();
  }

  return new Date(sourceDateEpoch * 1_000).toISOString();
}

async function assertDistIsBuilt() {
  await Promise.all(
    REQUIRED_DIST_FILES.map(async (relativePath) => {
      const absolutePath = path.join(distDir, relativePath);
      await stat(absolutePath);
    }),
  );
}

async function copyDistContents(targetDir) {
  await rm(targetDir, { recursive: true, force: true });
  await mkdir(targetDir, { recursive: true });

  const entries = await readdir(distDir, { withFileTypes: true });
  for (const entry of entries) {
    const sourcePath = path.join(distDir, entry.name);
    const destinationPath = path.join(targetDir, entry.name);
    await cp(sourcePath, destinationPath, { recursive: true, force: true });
  }
}

async function listFilesRecursively(rootDir, relativeDir = "") {
  const currentDir = path.join(rootDir, relativeDir);
  const entries = await readdir(currentDir, { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name));

  const files = [];
  for (const entry of entries) {
    const relativePath = relativeDir ? path.join(relativeDir, entry.name) : entry.name;

    if (entry.isDirectory()) {
      const nestedFiles = await listFilesRecursively(rootDir, relativePath);
      files.push(...nestedFiles);
      continue;
    }

    if (entry.isFile()) {
      files.push(relativePath);
    }
  }

  return files;
}

async function buildIntegrityManifest(bundleDir) {
  const files = await listFilesRecursively(bundleDir);
  const digestEntries = [];

  for (const relativePath of files) {
    if (relativePath === "rollout-metadata.json" || relativePath === "rollout-integrity.json") {
      continue;
    }

    const absolutePath = path.join(bundleDir, relativePath);
    const content = await readFile(absolutePath);
    digestEntries.push({
      path: asPosixPath(relativePath),
      sha256: sha256(content),
      bytes: content.byteLength,
    });
  }

  const bundleDigestInput = digestEntries.map((entry) => `${entry.sha256}  ${entry.path}`).join("\n");

  return {
    algorithm: "sha256",
    generatedAt: nowIso(),
    fileCount: digestEntries.length,
    bundleDigest: sha256(bundleDigestInput),
    files: digestEntries,
  };
}

async function main() {
  await assertDistIsBuilt();

  const manifest = JSON.parse(await readFile(path.join(distDir, "manifest.json"), "utf8"));
  const version = String(manifest.version ?? "0.0.0");

  const versionDir = path.join(outputRoot, `beautiful-home-screen-v${version}`);
  const latestDir = path.join(outputRoot, "latest");

  await copyDistContents(versionDir);
  await copyDistContents(latestDir);

  const versionIntegrity = await buildIntegrityManifest(versionDir);
  const latestIntegrity = await buildIntegrityManifest(latestDir);

  const metadata = {
    name: manifest.name,
    version,
    createdAt: nowIso(),
    sourceDir: extensionRoot,
    distDir,
    versionBundleDir: versionDir,
    latestBundleDir: latestDir,
    requiredBundlePaths: REQUIRED_DIST_FILES,
    integrity: {
      algorithm: "sha256",
      versionBundleDigest: versionIntegrity.bundleDigest,
      latestBundleDigest: latestIntegrity.bundleDigest,
      integrityFile: "rollout-integrity.json",
    },
  };

  await writeFile(path.join(versionDir, "rollout-metadata.json"), JSON.stringify(metadata, null, 2), "utf8");
  await writeFile(path.join(latestDir, "rollout-metadata.json"), JSON.stringify(metadata, null, 2), "utf8");
  await writeFile(
    path.join(versionDir, "rollout-integrity.json"),
    JSON.stringify(versionIntegrity, null, 2),
    "utf8",
  );
  await writeFile(path.join(latestDir, "rollout-integrity.json"), JSON.stringify(latestIntegrity, null, 2), "utf8");

  console.log("[rollout] bundle ready");
  console.log(`version: ${version}`);
  console.log(`version bundle: ${versionDir}`);
  console.log(`latest bundle: ${latestDir}`);
  console.log(`version digest: ${versionIntegrity.bundleDigest}`);
  console.log(`latest digest: ${latestIntegrity.bundleDigest}`);
}

void main();
