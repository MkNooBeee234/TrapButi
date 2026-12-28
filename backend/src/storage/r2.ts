import "dotenv/config";
import { S3Client } from "@aws-sdk/client-s3";
const {
  R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  R2_BUCKET,
  TEST_S3_PORT,
} = process.env;
export const bucket = R2_BUCKET;
export function storageClient() {
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !bucket)
    return null;
  const local =
    process.env.NODE_ENV === "test" &&
    TEST_S3_PORT &&
    /^\d+$/.test(TEST_S3_PORT);
  return new S3Client({
    region: "auto",
    forcePathStyle: true,
    endpoint: local
      ? "http://127.0.0.1:" + TEST_S3_PORT
      : "https://" + R2_ACCOUNT_ID + ".r2.cloudflarestorage.com",
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
}
