import { z } from "zod"

export const IMAGE_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const

export type ImageContentType = keyof typeof IMAGE_EXTENSIONS

export const MAX_IMAGE_SIZE_BYTES = 3 * 1024 * 1024

export const imageUploadSchema = z.object({
  contentType: z.enum(
    Object.keys(IMAGE_EXTENSIONS) as ImageContentType[],
    "Image must be a JPEG, PNG, or WebP file."
  ),
  size: z
    .number("Image size is required.")
    .int("Image size must be a whole number of bytes.")
    .positive("Image must not be empty.")
    .max(MAX_IMAGE_SIZE_BYTES, "Image must be 3 MB or smaller."),
})
