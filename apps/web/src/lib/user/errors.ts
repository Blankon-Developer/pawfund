import { AuthError } from "@/lib/auth"

export const emailTaken = () =>
  new AuthError(
    "This email is already registered.",
    409,
    "EMAIL_ALREADY_REGISTERED"
  )

/** Name of the unique index a failed query violated, if that is why it failed. */
export function getViolatedUniqueIndex(error: unknown): string | null {
  const cause = error instanceof Error ? error.cause : undefined
  if (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    cause.code === "23505" &&
    "constraint_name" in cause &&
    typeof cause.constraint_name === "string"
  ) {
    return cause.constraint_name
  }
  return null
}
