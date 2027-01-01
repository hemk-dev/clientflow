import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, features } from "./env";
import { AppError } from "./errors";

const UPLOAD_SECONDS = 15 * 60;
const DOWNLOAD_SECONDS = 60;

export interface Storage {
  /** Where the browser PUTs the bytes. They go straight to storage, past the 4.5 MB body limit of serverless functions. */
  uploadUrl(key: string, type: string, size: number): Promise<string>;
  /** Actual size and first bytes, or null when nothing was uploaded. */
  inspect(key: string): Promise<{ size: number; head: Uint8Array } | null>;
  /** A short-lived link, or null when the app must stream the file itself. */
  downloadUrl(key: string, o: { type: string; disposition: string }): Promise<string | null>;
  read(key: string): Promise<Uint8Array>;
  remove(keys: string[]): Promise<void>;
}

function s3Storage(): Storage {
  const e = env(), Bucket = e.S3_BUCKET!;
  const s3 = new S3Client({
    region: e.S3_REGION, requestChecksumCalculation: "WHEN_REQUIRED",
    ...(e.S3_ENDPOINT ? { endpoint: e.S3_ENDPOINT, forcePathStyle: true } : {}),
    ...(e.S3_ACCESS_KEY_ID && e.S3_SECRET_ACCESS_KEY ? { credentials: { accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY } } : {}),
  });
  return {
    uploadUrl: (Key, ContentType, ContentLength) =>
      getSignedUrl(s3, new PutObjectCommand({ Bucket, Key, ContentType, ContentLength }), { expiresIn: UPLOAD_SECONDS, signableHeaders: new Set(["content-type", "content-length"]) }),
    async inspect(Key) {
      try {
        const h = await s3.send(new HeadObjectCommand({ Bucket, Key }));
        if (!h.ContentLength) return { size: 0, head: new Uint8Array() };
        const r = await s3.send(new GetObjectCommand({ Bucket, Key, Range: "bytes=0-1023" }));
        return { size: h.ContentLength, head: await r.Body!.transformToByteArray() };
      } catch (err) {
        if ((err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
        throw err;
      }
    },
    downloadUrl: (Key, o) => getSignedUrl(s3, new GetObjectCommand({ Bucket, Key, ResponseContentType: o.type, ResponseContentDisposition: o.disposition }), { expiresIn: DOWNLOAD_SECONDS }),
    read: async (Key) => (await s3.send(new GetObjectCommand({ Bucket, Key }))).Body!.transformToByteArray(),
    async remove(keys) {
      for (let i = 0; i < keys.length; i += 1000) await s3.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true } }));
    },
  };
}

const ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), ".storage");
function localPath(key: string) {
  const p = path.join(ROOT, key);
  if (!p.startsWith(ROOT + path.sep)) throw new AppError("INVALID", "Bad file key.");
  return p;
}
const sign = (key: string, size: number, exp: number) => createHmac("sha256", env().AUTH_SECRET).update(`upload|${key}|${size}|${exp}`).digest("base64url");

/** Files on disk, for development without a bucket. */
const localStorage: Storage = {
  async uploadUrl(key, _type, size) {
    const exp = Date.now() + UPLOAD_SECONDS * 1000;
    return `/api/files/local?${new URLSearchParams({ key, size: String(size), exp: String(exp), sig: sign(key, size, exp) })}`;
  },
  async inspect(key) {
    try {
      const { size } = await stat(localPath(key));
      const f = await open(localPath(key)), head = new Uint8Array(Math.min(size, 1024));
      try { await f.read(head, 0, head.length, 0); } finally { await f.close(); }
      return { size, head };
    } catch { return null; }
  },
  downloadUrl: async () => null,
  read: async (key) => readFile(localPath(key)),
  async remove(keys) { await Promise.all(keys.map((k) => rm(localPath(k), { force: true }))); },
};

export async function acceptLocalUpload(params: URLSearchParams, body: () => Promise<ArrayBuffer>) {
  const key = params.get("key") ?? "", size = Number(params.get("size")), exp = Number(params.get("exp"));
  const given = Buffer.from(params.get("sig") ?? ""), expected = Buffer.from(sign(key, size, exp));
  if (given.length !== expected.length || !timingSafeEqual(given, expected) || exp < Date.now()) throw new AppError("FORBIDDEN", "This upload link is not valid.");
  const bytes = await body();
  if (bytes.byteLength !== size) throw new AppError("INVALID", "The upload is incomplete.");
  await mkdir(path.dirname(localPath(key)), { recursive: true });
  await writeFile(localPath(key), Buffer.from(bytes));
}

let instance: Storage | undefined;
export function storage(): Storage {
  if (instance) return instance;
  if (features.s3()) return (instance = s3Storage());
  if (process.env.VERCEL) throw new AppError("NOT_CONFIGURED", "File storage is not set up yet. Add the S3 settings to this deployment.");
  return (instance = localStorage);
}
