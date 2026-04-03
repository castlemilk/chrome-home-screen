#!/usr/bin/env node
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleAuth } from "google-auth-library";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(extensionRoot, "..");
const outputRoot = path.join(extensionRoot, "output", "extension");
const artifactsDir = path.join(outputRoot, "artifacts");
const envPath = path.join(repoRoot, ".env");
const CHROME_WEB_STORE_SCOPE = "https://www.googleapis.com/auth/chromewebstore";
const DEFAULT_PUBLISH_TARGET = "default";

function parseArgs(argv) {
  let publish = false;
  let create = false;

  for (const arg of argv) {
    if (arg === "--publish") {
      publish = true;
      continue;
    }
    if (arg === "--create") {
      create = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node ./scripts/update-chrome-web-store.mjs [--publish] [--create]\n" +
          "Uploads the current release artifact to the Chrome Web Store.\n" +
          "Set EXTENSION_STORE_SERVICE_ACCOUNT_KEY_PATH and EXTENSION_STORE_ITEM_ID in .env.\n" +
          "Use --create only when you intend to create a brand-new Web Store item."
      );
      process.exit(0);
    }
    throw new Error(`unknown argument "${arg}"`);
  }

  return { publish, create };
}

async function exists(targetPath) {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

function trimOptionalEnv(name) {
  const raw = process.env[name];
  if (!raw) {
    return "";
  }
  return raw.trim();
}

async function loadEnv() {
  if (!(await exists(envPath))) {
    return;
  }

  const raw = await readFile(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const separator = trimmed.indexOf("=");
    if (separator <= 0) {
      continue;
    }
    const key = trimmed.slice(0, separator).trim();
    if (!/^[A-Z_][A-Z0-9_]*$/i.test(key) || process.env[key] != null) {
      continue;
    }
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

async function resolveVersion() {
  const packageJson = JSON.parse(await readFile(path.join(extensionRoot, "package.json"), "utf8"));
  return String(packageJson.version ?? "0.0.0");
}

function resolveItemId() {
  const configured = trimOptionalEnv("EXTENSION_STORE_ITEM_ID");
  if (configured) {
    return configured;
  }
  throw new Error(
    "missing EXTENSION_STORE_ITEM_ID — set it in .env or as an environment variable"
  );
}

async function resolveUploadArtifact(version) {
  const zipPath = path.join(artifactsDir, `beautiful-home-screen-v${version}.zip`);
  if (await exists(zipPath)) {
    return {
      path: zipPath,
      fileName: path.basename(zipPath),
      contentType: "application/zip",
    };
  }

  throw new Error(`missing release artifact for version ${version} under ${artifactsDir}`);
}

async function getAccessToken(serviceAccountKeyPath) {
  const auth = new GoogleAuth({
    keyFile: serviceAccountKeyPath,
    scopes: [CHROME_WEB_STORE_SCOPE],
  });
  const client = await auth.getClient();
  const tokenResponse = await client.getAccessToken();
  const token =
    typeof tokenResponse === "string" ? tokenResponse : tokenResponse?.token ?? "";
  if (!token) {
    throw new Error("unable to obtain Chrome Web Store access token from service account");
  }
  return token;
}

async function decodeResponse(response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return response.json();
  }
  return response.text();
}

async function chromeWebStoreRequest(url, init) {
  const response = await fetch(url, init);
  const body = await decodeResponse(response);
  if (!response.ok) {
    const detail =
      typeof body === "string" ? body : JSON.stringify(body, null, 2);
    throw new Error(`Chrome Web Store API ${response.status} ${response.statusText}: ${detail}`);
  }
  return body;
}

async function uploadItem({ itemId, token, artifact }) {
  const body = await readFile(artifact.path);
  const url = new URL(`https://www.googleapis.com/upload/chromewebstore/v1.1/items/${itemId}`);
  url.searchParams.set("uploadType", "media");

  return chromeWebStoreRequest(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": artifact.contentType,
      "X-Goog-Upload-Protocol": "raw",
      "X-Goog-Upload-File-Name": artifact.fileName,
    },
    body,
  });
}

async function createItem({ token, artifact }) {
  const body = await readFile(artifact.path);
  const url = new URL("https://www.googleapis.com/upload/chromewebstore/v1.1/items");
  url.searchParams.set("uploadType", "media");

  return chromeWebStoreRequest(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": artifact.contentType,
      "X-Goog-Upload-Protocol": "raw",
      "X-Goog-Upload-File-Name": artifact.fileName,
    },
    body,
  });
}

async function fetchStatus({ itemId, token }) {
  const url = new URL(`https://www.googleapis.com/chromewebstore/v1.1/items/${itemId}`);
  url.searchParams.set("projection", "DRAFT");
  return chromeWebStoreRequest(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

async function publishItem({ itemId, token }) {
  const url = new URL(`https://www.googleapis.com/chromewebstore/v1.1/items/${itemId}/publish`);
  url.searchParams.set("publishTarget", trimOptionalEnv("EXTENSION_STORE_PUBLISH_TARGET") || DEFAULT_PUBLISH_TARGET);
  return chromeWebStoreRequest(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

function logJson(label, payload) {
  console.log(`[chrome-web-store] ${label}`);
  console.log(JSON.stringify(payload, null, 2));
}

async function main() {
  const { publish, create } = parseArgs(process.argv.slice(2));
  await loadEnv();

  const serviceAccountKeyPath = trimOptionalEnv("EXTENSION_STORE_SERVICE_ACCOUNT_KEY_PATH");
  if (!serviceAccountKeyPath) {
    throw new Error("missing EXTENSION_STORE_SERVICE_ACCOUNT_KEY_PATH");
  }
  if (!(await exists(serviceAccountKeyPath))) {
    throw new Error(`service account key path does not exist: ${serviceAccountKeyPath}`);
  }

  const version = await resolveVersion();
  const itemId = resolveItemId();
  const artifact = await resolveUploadArtifact(version);
  const token = await getAccessToken(serviceAccountKeyPath);

  console.log(`[chrome-web-store] version=${version}`);
  console.log(`[chrome-web-store] item_id=${itemId}`);
  console.log(`[chrome-web-store] artifact=${artifact.path}`);
  console.log(`[chrome-web-store] mode=${publish ? "upload+publish" : "upload"}`);

  let uploadResult;
  try {
    uploadResult = await uploadItem({ itemId, token, artifact });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (create && message.includes("404 Not Found")) {
      console.log(
        "[chrome-web-store] existing item was not found; creating a new Chrome Web Store item instead"
      );
      uploadResult = await createItem({ token, artifact });
    } else if (message.includes("404 Not Found")) {
      throw new Error(
        `${message}\n` +
          "Set EXTENSION_STORE_ITEM_ID to the actual Web Store item ID or rerun with --create for a brand-new listing."
      );
    } else {
      throw error;
    }
  }
  logJson("upload_result", uploadResult);

  const resolvedItemId = String(uploadResult?.id ?? itemId).trim() || itemId;
  const statusResult = await fetchStatus({ itemId: resolvedItemId, token });
  logJson("draft_status", statusResult);

  if (publish) {
    const publishResult = await publishItem({ itemId: resolvedItemId, token });
    logJson("publish_result", publishResult);
  } else {
    console.log(
      `[chrome-web-store] draft_url=https://chromewebstore.google.com/detail/${resolvedItemId}/edit`
    );
  }
}

void main().catch((error) => {
  console.error(
    `[chrome-web-store] ${error instanceof Error ? error.message : String(error)}`
  );
  process.exitCode = 1;
});
