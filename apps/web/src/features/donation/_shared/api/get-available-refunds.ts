import { AvailableRefundData } from "@/features/donation/list"
import { apiClient } from "@/lib/api-client"

async function getAvailableRefunds() {
  const res = await apiClient.get<AvailableRefundData[]>(
    "/api/supporter/refunds"
  )
  return res.data
}

export { getAvailableRefunds }
