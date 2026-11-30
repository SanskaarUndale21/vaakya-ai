import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { AUDIO_DIR, supabaseConfig } from "@/lib/adapters/config";

/**
 * Where patient recordings live. Supabase Storage (private bucket) when SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY are set, otherwise the local AUDIO_DIR. Names are random hex,
 * never patient names (PRIVACY.md).
 */
const safe = (name: string) => path.basename(name);

async function sb(pathPart: string, init: RequestInit = {}) {
  const c = supabaseConfig();
  return fetch(`${c.url}/storage/v1/${pathPart}`, {
    ...init,
    headers: { Authorization: `Bearer ${c.serviceKey}`, apikey: c.serviceKey, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10_000),
  });
}

let bucketReady = false;
async function ensureBucket() {
  if (bucketReady) return;
  const { bucket } = supabaseConfig();
  const res = await sb("bucket", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: bucket, name: bucket, public: false }),
  });
  // 200 created, or 400/409 "already exists": both fine.
  if (res.ok || res.status === 400 || res.status === 409) bucketReady = true;
}

export async function saveAudio(name: string, data: Buffer, mime: string): Promise<void> {
  const c = supabaseConfig();
  if (c.storage) {
    await ensureBucket();
    const res = await sb(`object/${c.bucket}/${safe(name)}`, {
      method: "POST",
      headers: { "Content-Type": mime || "application/octet-stream", "x-upsert": "true" },
      body: new Uint8Array(data),
    });
    if (!res.ok) throw new Error(`Supabase upload ${res.status}`);
    return;
  }
  await mkdir(AUDIO_DIR, { recursive: true });
  await writeFile(path.join(AUDIO_DIR, safe(name)), data);
}

export async function readAudio(name: string): Promise<Buffer | null> {
  const c = supabaseConfig();
  if (c.storage) {
    const res = await sb(`object/authenticated/${c.bucket}/${safe(name)}`).catch(() => null);
    return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  return readFile(path.join(AUDIO_DIR, safe(name))).catch(() => null);
}

export async function deleteAudio(name: string): Promise<void> {
  const c = supabaseConfig();
  if (c.storage) {
    await sb(`object/${c.bucket}/${safe(name)}`, { method: "DELETE" }).catch(() => undefined);
    return;
  }
  await unlink(path.join(AUDIO_DIR, safe(name))).catch(() => undefined);
}
