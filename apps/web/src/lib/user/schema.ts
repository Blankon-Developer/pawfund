import "server-only"

import { isObjectKeyUnder } from "@/lib/storage"
import { z } from "zod"
import { getProfileImagePrefix } from "./image"

const requiredText = (label: string, max: number) =>
  z
    .string(`${label} is required.`)
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be at most ${max} characters.`)

export const registerSupporterSchema = (walletAddress: string) =>
  z.object({
    name: requiredText("Name", 255),
    // Lowercased so the unique index treats casing variants as one address.
    email: z
      .string("Email is required.")
      .trim()
      .toLowerCase()
      .max(255, "Email must be at most 255 characters.")
      .pipe(z.email("Please enter a valid email address.")),
    imageObjectKey: z
      .string("Profile image is invalid.")
      .refine(
        (key) => isObjectKeyUnder(key, getProfileImagePrefix(walletAddress)),
        "Profile image is invalid."
      )
      .optional(),
  })

export const registerFundraiserSchema = (walletAddress: string) =>
  registerSupporterSchema(walletAddress).extend({
    contactPerson: z.object(
      {
        name: requiredText("Contact person's name", 255),
        phone: z
          .string("Contact person's phone number is required.")
          .regex(/^\+[1-9]\d{1,14}$/, "Please enter a valid phone number."),
      },
      "Contact person is required."
    ),
    socialUrl: z
      .httpUrl("Please enter a valid URL.")
      .max(2048, "Social URL must be at most 2048 characters."),
    country: requiredText("Country", 255),
    zipCode: requiredText("Zip code", 20),
  })

export type RegisterSupporterInput = z.output<
  ReturnType<typeof registerSupporterSchema>
>
export type RegisterFundraiserInput = z.output<
  ReturnType<typeof registerFundraiserSchema>
>
