import { apiClient, ApiClientRequestOptions } from "@/lib/api-client"
import { cache } from "react"
import { AuthMeData } from "../types/auth.types"

const authMeRoot = async (
  options?: Omit<ApiClientRequestOptions, "method">
): Promise<AuthMeData | undefined> => {
  const res = await apiClient.get<AuthMeData>("/api/auth/me", options)
  return res.data
}

const getAuthMe = Object.assign(authMeRoot, {
  cache: cache(authMeRoot),
})

export { getAuthMe }
