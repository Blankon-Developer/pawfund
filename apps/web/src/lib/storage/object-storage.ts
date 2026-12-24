import "server-only"

import { AwsV4Signer } from "aws4fetch"
import {
  getStorageConfig,
  getStoragePublicUrl,
  type StorageConfig,
} from "./config"
import { StorageError } from "./errors"
import { IMAGE_EXTENSIONS, type ImageContentType } from "./image"

export const PRESIGNED_UPLOAD_TTL_SECONDS = 5 * 60

const OBJECT_NAME_PATTERN = new RegExp(
  `^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\.(?:${Object.values(IMAGE_EXTENSIONS).join("|")})$`
)

function joinUrl(base: string, path: string) {
  return `${base.replace(/\/+$/, "")}/${path}`
}

/**
 * Creates a new object key under `prefix` and a URL that accepts one PUT of
 * exactly that content type and size.
 */
export async function createPresignedUpload(
  params: { prefix: string; contentType: ImageContentType; size: number },
  config: StorageConfig | null = getStorageConfig()
): Promise<{ objectKey: string; url: string }> {
  if (!config) {
    throw new StorageError(
      "File storage is not configured.",
      503,
      "STORAGE_NOT_CONFIGURED"
    )
  }

  const { prefix, contentType, size } = params
  const objectKey = `${prefix}/${crypto.randomUUID()}.${IMAGE_EXTENSIONS[contentType]}`

  const url = new URL(joinUrl(config.endpoint, `${config.bucket}/${objectKey}`))
  url.searchParams.set("X-Amz-Expires", String(PRESIGNED_UPLOAD_TTL_SECONDS))

  const signed = await new AwsV4Signer({
    method: "PUT",
    url: url.href,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(size),
    },
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "s3",
    region: config.region,
    signQuery: true,
    // Without this, the content type and length are left out of the signature.
    allHeaders: true,
  }).sign()

  return { objectKey, url: signed.url.href }
}

/** Whether `key` has the shape `createPresignedUpload` produces for `prefix`. */
export function isObjectKeyUnder(key: string, prefix: string): boolean {
  return (
    key.startsWith(`${prefix}/`) &&
    OBJECT_NAME_PATTERN.test(key.slice(prefix.length + 1))
  )
}

export function getPublicObjectUrl(key: string): string | null {
  const publicUrl = getStoragePublicUrl()
  return publicUrl ? joinUrl(publicUrl, key) : null
}
