#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionRoot = path.resolve(__dirname, "..");
const artifactsDir = path.join(extensionRoot, "output", "extension", "artifacts");

const REQUIRED_ARCHIVE_FILES = ["manifest.json", "index.html", "popup.html", "background.js"];

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function parseFileArg() {
  const index = process.argv.findIndex((value) => value === "--file");
  if (index >= 0 && process.argv[index + 1]) {
    return path.resolve(process.argv[index + 1]);
  }

  const withEquals = process.argv.find((value) => value.startsWith("--file="));
  if (withEquals) {
    return path.resolve(withEquals.slice("--file=".length));
  }

  return null;
}

async function capture(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: extensionRoot,
      shell: false,
      ...options,
    });

    let stdout = "";
    let stderr = "";

    child.stdout?.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve(stdout.trim());
        return;
      }
      reject(new Error(stderr.trim() || stdout.trim() || `${command} failed with code ${code ?? 1}`));
    });
  });
}

async function resolveArtifactPath() {
  const explicitFile = parseFileArg();
  if (explicitFile) {
    return explicitFile;
  }

  const entries = await readdir(artifactsDir);
  const zipFiles = await Promise.all(
    entries
      .filter((entry) => entry.endsWith(".zip"))
      .map(async (entry) => {
        const absolutePath = path.join(artifactsDir, entry);
        const info = await stat(absolutePath);
        return { absolutePath, mtimeMs: info.mtimeMs };
      }),
  );

  if (zipFiles.length === 0) {
    throw new Error("No release artifact zip found. Run `npm run release:artifact` first.");
  }

  zipFiles.sort((left, right) => right.mtimeMs - left.mtimeMs);
  return zipFiles[0].absolutePath;
}

async function main() {
  const artifactPath = await resolveArtifactPath();
  const digestPath = `${artifactPath}.sha256`;

  const [archiveBytes, digestContents] = await Promise.all([readFile(artifactPath), readFile(digestPath, "utf8")]);
  const expectedDigest = digestContents.trim().split(/\s+/)[0];
  const actualDigest = sha256(archiveBytes);

  if (expectedDigest !== actualDigest) {
    throw new Error(`sha256 mismatch for ${artifactPath}\nexpected: ${expectedDigest}\nactual:   ${actualDigest}`);
  }

  const archiveEntriesRaw = await capture("unzip", ["-Z1", artifactPath]);
  const archiveEntries = archiveEntriesRaw.split("\n").map((entry) => entry.trim()).filter(Boolean);

  for (const requiredPath of REQUIRED_ARCHIVE_FILES) {
    if (!archiveEntries.includes(requiredPath)) {
      throw new Error(`artifact is missing required file: ${requiredPath}`);
    }
  }

  console.log("[release-verify] artifact verified");
  console.log(`artifact: ${artifactPath}`);
  console.log(`sha256:   ${actualDigest}`);
  console.log(`files:    ${archiveEntries.length}`);
}

void main();
