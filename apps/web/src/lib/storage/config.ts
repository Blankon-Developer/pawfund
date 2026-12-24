import "server-only"

import { env } from "@/lib/env"

export type StorageConfig = {
  endpoint: string
  region: string
  bucket: string
  accessKeyId: string
  secretAccessKey: string
}

/** Returns `null` unless every variable needed to sign uploads is set. */
export function getStorageConfig(): StorageConfig | null {
  const {
    S3_ENDPOINT: endpoint,
    S3_REGION: region,
    S3_BUCKET: bucket,
    S3_ACCESS_KEY_ID: accessKeyId,
    S3_SECRET_ACCESS_KEY: secretAccessKey,
  } = env

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null
  }

  return { endpoint, region, bucket, accessKeyId, secretAccessKey }
}

export function getStoragePublicUrl(): string | null {
  return env.S3_PUBLIC_URL ?? null
}
