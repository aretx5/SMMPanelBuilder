import { createHash, createHmac } from "node:crypto";

// S3-compatible object storage (Neon bucket) via SigV4, no SDK dependency.
// Env: OBJECT_STORAGE_ENDPOINT, OBJECT_STORAGE_ACCESS_KEY_ID,
// OBJECT_STORAGE_SECRET_ACCESS_KEY, OBJECT_STORAGE_REGION,
// OBJECT_STORAGE_BUCKET (optional: first bucket is auto-discovered).
const cfg = () => ({
  endpoint: (process.env.OBJECT_STORAGE_ENDPOINT || "").replace(/\/$/, ""),
  key: process.env.OBJECT_STORAGE_ACCESS_KEY_ID || "",
  secret: process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY || "",
  region: process.env.OBJECT_STORAGE_REGION || "us-east-1",
  bucket: process.env.OBJECT_STORAGE_BUCKET || "",
});
export const storageConfigured = () => { const c = cfg(); return Boolean(c.endpoint && c.key && c.secret); };

const sha = (d: string | Buffer) => createHash("sha256").update(d).digest("hex");
const hmac = (k: Buffer | string, d: string) => createHmac("sha256", k).update(d).digest();

async function signed(method: string, path: string, body?: Buffer, contentType?: string) {
  const c = cfg();
  const url = new URL(c.endpoint + path);
  const now = new Date();
  const amz = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amz.slice(0, 8);
  const payloadHash = sha(body || "");
  const headers: Record<string, string> = {
    host: url.host, "x-amz-content-sha256": payloadHash, "x-amz-date": amz,
  };
  if (contentType) headers["content-type"] = contentType;
  const signedHeaders = Object.keys(headers).sort().join(";");
  const canonical = [method, url.pathname.split("/").map(encodeURIComponent).join("/").replace(/%2F/g, "/"),
    "", Object.keys(headers).sort().map((k) => `${k}:${headers[k]}\n`).join(""), signedHeaders, payloadHash].join("\n");
  const scope = `${date}/${c.region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amz, scope, sha(canonical)].join("\n");
  let k: Buffer = hmac("AWS4" + c.secret, date);
  k = hmac(k, c.region); k = hmac(k, "s3"); k = hmac(k, "aws4_request");
  const sig = createHmac("sha256", k).update(toSign).digest("hex");
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${c.key}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`;
  const { host: _h, ...sendHeaders } = headers;
  return fetch(url, { method, headers: sendHeaders, body: body ? new Uint8Array(body) : undefined });
}

let bucketCache = "";
export async function resolveBucket(): Promise<string> {
  const c = cfg();
  if (c.bucket) return c.bucket;
  if (bucketCache) return bucketCache;
  const res = await signed("GET", "/");
  if (!res.ok) throw new Error(`ListBuckets ${res.status}`);
  const xml = await res.text();
  const m = xml.match(/<Name>([^<]+)<\/Name>/);
  if (!m) throw new Error("No bucket found");
  bucketCache = m[1];
  return bucketCache;
}

export async function storagePut(key: string, body: Buffer, contentType: string): Promise<boolean> {
  if (!storageConfigured()) return false;
  try {
    const bucket = await resolveBucket();
    const res = await signed("PUT", `/${bucket}/${key}`, body, contentType);
    return res.ok;
  } catch { return false; }
}

export async function storageGet(key: string): Promise<Buffer | null> {
  if (!storageConfigured() || !key) return null;
  try {
    const bucket = await resolveBucket();
    const res = await signed("GET", `/${bucket}/${key}`);
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch { return null; }
}

export async function storageDelete(key: string): Promise<boolean> {
  if (!storageConfigured() || !key) return false;
  try {
    const bucket = await resolveBucket();
    const res = await signed("DELETE", `/${bucket}/${key}`);
    return res.ok || res.status === 404;
  } catch { return false; }
}
