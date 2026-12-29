import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";

const STORE = "material-images";

function isNetlifyRuntime() {
  return process.env.NETLIFY === "true" || Boolean(process.env.NETLIFY_BLOBS_CONTEXT);
}

function localPath(name: string) {
  return path.join(process.cwd(), "storage", STORE, name);
}

export async function saveVariantImage(name: string, buf: Buffer) {
  if (isNetlifyRuntime()) {
    await getStore(STORE).set(name, new Blob([new Uint8Array(buf)]));
    return;
  }

  const file = localPath(name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, buf);
}

export async function readVariantImage(name: string): Promise<Buffer | null> {
  if (isNetlifyRuntime()) {
    const data = (await getStore(STORE).get(name, { type: "arrayBuffer" })) as ArrayBuffer | null;
    return data === null ? null : Buffer.from(data);
  }

  try {
    return await readFile(localPath(name));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export function imageExtension(buf: Buffer) {
  if (buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "png";
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}
