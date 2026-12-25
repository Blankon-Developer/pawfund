import type { Pagination } from "@/types/api.types"
import { z } from "zod"

export const paginationSchema = z.object({
  page: z.coerce
    .number("Page must be a number.")
    .int("Page must be a whole number.")
    .min(1, "Page must be at least 1.")
    .default(1),
  pageSize: z.coerce
    .number("Page size must be a number.")
    .int("Page size must be a whole number.")
    .min(1, "Page size must be at least 1.")
    .max(100, "Page size must be at most 100.")
    .default(12),
})

export type PaginationInput = z.output<typeof paginationSchema>

/** A `page` past the end becomes the last page. */
export function paginate(
  { page, pageSize }: PaginationInput,
  totalItems: number
): { pagination: Pagination; offset: number } {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const current = Math.min(page, totalPages)

  return {
    pagination: { current, pageSize, totalPages, totalItems },
    offset: (current - 1) * pageSize,
  }
}
