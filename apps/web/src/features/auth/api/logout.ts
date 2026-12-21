import { apiClient, ApiClientRequestOptions } from "@/lib/api-client"

const logout = async (
  options?: Omit<ApiClientRequestOptions, "body" | "method">
) => {
  const res = await apiClient.post<null>("/api/auth/logout", undefined, options)
  return res.data
}

export { logout }
