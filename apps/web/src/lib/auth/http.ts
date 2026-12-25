import type {
  ApiErrorType,
  ApiSuccessType,
  ApiValidationErrorType,
  Pagination,
} from "@/types/api.types"
import { NextResponse } from "next/server"
import { AuthError } from "./errors"

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
}

export function jsonSuccess<T>(
  data: T,
  options: {
    code: string
    message: string
    status?: number
    pagination?: Pagination
  }
) {
  return NextResponse.json<ApiSuccessType<T>>(
    {
      code: options.code,
      message: options.message,
      data,
      pagination: options.pagination,
    },
    {
      status: options.status ?? 200,
      headers: NO_STORE_HEADERS,
    }
  )
}

export function jsonError(options: {
  code: string
  message: string
  status: number
}) {
  return NextResponse.json<ApiErrorType>(
    {
      code: options.code,
      message: options.message,
    },
    {
      status: options.status,
      headers: NO_STORE_HEADERS,
    }
  )
}

export function jsonValidationError(
  errors: Record<string, string[]>,
  message = "Validation failed."
) {
  return NextResponse.json<ApiValidationErrorType>(
    {
      code: "VALIDATION_ERROR",
      message,
      errors,
    },
    {
      status: 422,
      headers: NO_STORE_HEADERS,
    }
  )
}

export function handleAuthRouteError(error: unknown) {
  if (error instanceof AuthError) {
    if (error.status === 422 && error.errors) {
      return jsonValidationError(error.errors, error.message)
    }

    return jsonError({
      code: error.code,
      message: error.message,
      status: error.status,
    })
  }

  console.error("[api] Unexpected route error:", error)
  return jsonError({
    code: "INTERNAL_SERVER_ERROR",
    message: "An unexpected error occurred.",
    status: 500,
  })
}
