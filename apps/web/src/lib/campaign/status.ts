/**
 * "completed" is never stored: it is an `active` campaign whose `endAt` has
 * passed.
 */
export function getCampaignStatus<TStatus extends string>(
  status: TStatus,
  endAt: Date,
  now = new Date()
): TStatus | "completed" {
  return status === "active" && endAt <= now ? "completed" : status
}
