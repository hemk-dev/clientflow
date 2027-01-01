import { api } from "@/server/route";
import { features } from "@/server/env";
import { notFoundError } from "@/server/errors";
import { acceptLocalUpload } from "@/server/storage";
import { MAX_FILE_BYTES } from "@/lib/files";
import { AppError } from "@/server/errors";

/** Stands in for the S3 presigned URL during local development. */
export const PUT = api(async (req: Request) => {
  if (features.s3() || process.env.VERCEL) throw notFoundError();
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES) throw new AppError("INVALID", "That file is too large.");
  await acceptLocalUpload(new URL(req.url).searchParams, () => req.arrayBuffer());
  return new Response(null, { status: 200 });
});
