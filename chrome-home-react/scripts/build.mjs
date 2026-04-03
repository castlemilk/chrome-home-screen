#!/usr/bin/env node
import { rm, stat } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionRoot = path.resolve(__dirname, "..");
const watch = process.argv.includes("--watch");

const REQUIRED_DIST_FILES = [
  "manifest.json",
  "index.html",
  "popup.html",
  "background.js",
  "assets/main.js",
];

function resolveBin(name) {
  const executable = process.platform === "win32" ? `${name}.cmd` : name;
  return path.join(extensionRoot, "node_modules", ".bin", executable);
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

async function removeDistWithRetry() {
  const distPath = path.join(extensionRoot, "dist");

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await rm(distPath, { recursive: true, force: true });
      return;
    } catch (error) {
      if (attempt === 3) {
        throw error;
      }
      const backoffMs = 150 * attempt;
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }
}

async function assertDistFiles() {
  await Promise.all(
    REQUIRED_DIST_FILES.map(async (relativePath) => {
      const absolutePath = path.join(extensionRoot, "dist", relativePath);
      await stat(absolutePath);
    }),
  );
}

async function main() {
  console.log("[build] generating icons");
  await run("node", [
    "--disable-warning=ExperimentalWarning",
    "--experimental-strip-types",
    "scripts/convert-icons-to-png.ts",
  ]);

  if (!watch) {
    console.log("[build] cleaning dist");
    await removeDistWithRetry();
  }

  console.log(`[build] running vite build${watch ? " --watch" : ""}`);
  const viteArgs = ["build"];
  if (watch) {
    viteArgs.push("--watch");
  }
  await run(resolveBin("vite"), viteArgs);

  if (watch) {
    return;
  }

  console.log("[build] validating manifest");
  await run("node", ["scripts/validate-manifest.js"]);

  console.log("[build] verifying dist bundle");
  await assertDistFiles();

  console.log("[build] complete");
}

void main();
