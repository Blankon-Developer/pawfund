import { z } from "zod"

export const REPORT_REASONS = [
  "scam",
  "misleading",
  "inappropriate",
  "other",
] as const

export const MAX_REPORT_DETAILS = 1000

/** Shared by the report form and its endpoint. */
export const campaignReportSchema = z
  .object({
    reason: z.enum(REPORT_REASONS, "Choose a reason."),
    details: z
      .string("Details must be text.")
      .trim()
      .max(
        MAX_REPORT_DETAILS,
        `Details must be at most ${MAX_REPORT_DETAILS} characters.`
      ),
  })
  .refine(({ reason, details }) => reason !== "other" || details.length > 0, {
    error: "Describe the problem.",
    path: ["details"],
  })

export type CampaignReportInput = z.output<typeof campaignReportSchema>
