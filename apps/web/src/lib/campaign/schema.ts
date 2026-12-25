import "server-only"

import { USDC_DECIMALS } from "@/constants/tokens"
import { paginationSchema } from "@/lib/pagination"
import { isObjectKeyUnder } from "@/lib/storage"
import { isAtLeast24HoursFromNow } from "@/utils/format-date"
import { z } from "zod"
import { getCampaignImagePrefix } from "./image"

// Keeps every accepted amount exact as a JavaScript number.
const MAX_GOAL_AMOUNT = 1_000_000_000

const text = (label: string, min: number, max: number) =>
  z
    .string(`${label} is required.`)
    .trim()
    .min(min, `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be at most ${max} characters.`)

const requiredText = (label: string, max: number) =>
  z
    .string(`${label} is required.`)
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be at most ${max} characters.`)

const sortBy = z
  .enum(
    ["newest", "oldest", "close-to-goal", "most-donated"],
    "Sort option is invalid."
  )
  .default("newest")

export type CampaignSortBy = z.output<typeof sortBy>

/** Query of the "My Campaigns" list. */
export const listFundraiserCampaignsSchema = paginationSchema.extend({
  sortBy,
  filter: z
    .enum(
      ["pending", "active", "completed", "cancelled", "failed"],
      "Status filter is invalid."
    )
    .optional(),
})

export type ListFundraiserCampaignsInput = z.output<
  typeof listFundraiserCampaignsSchema
>

/** Query of the public campaign list. */
export const listPublicCampaignsSchema = paginationSchema.extend({
  search: z
    .string()
    .trim()
    .max(200, "Search must be at most 200 characters.")
    .optional(),
  sortBy,
  // Never add `pending` or `failed`: their ids must stay private.
  filter: z
    .enum(["active", "completed", "cancelled"], "Status filter is invalid.")
    .default("active"),
})

export type ListPublicCampaignsInput = z.output<
  typeof listPublicCampaignsSchema
>

/** Text limits match the create campaign form. */
export const createCampaignSchema = (fundraiserId: string) =>
  z.object({
    title: text("Title", 20, 100),
    shortDescription: text("Short description", 30, 500),
    story: text("Story", 100, 5000),
    goalAmount: z
      .number("Goal amount must be a number.")
      .positive("Goal amount must be greater than 0.")
      .max(MAX_GOAL_AMOUNT, "Goal amount must be at most 1,000,000,000 USDC.")
      .refine(
        (amount) => Number(amount.toFixed(USDC_DECIMALS)) === amount,
        `Goal amount must have at most ${USDC_DECIMALS} decimal places.`
      ),
    endAt: z.iso
      .datetime({ offset: true, error: "End date must be an ISO 8601 date." })
      .refine(
        isAtLeast24HoursFromNow,
        "End date must be at least 24 hours from now."
      )
      // The contract stores whole seconds, and both values must match.
      .transform((value) => {
        const date = new Date(value)
        date.setUTCMilliseconds(0)
        return date
      }),
    imageObjectKey: z
      .string("Campaign image is required.")
      .refine(
        (key) => isObjectKeyUnder(key, getCampaignImagePrefix(fundraiserId)),
        "Campaign image is invalid."
      ),
    country: requiredText("Country", 255),
    zipCode: requiredText("Zip code", 20),
  })

export type CreateCampaignInput = z.output<
  ReturnType<typeof createCampaignSchema>
>
