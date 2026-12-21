export class AuthError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly errors?: Record<string, string[]>
  ) {
    super(message)
    this.name = "AuthError"
  }
}
