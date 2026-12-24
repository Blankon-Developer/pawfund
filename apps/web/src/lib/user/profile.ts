import "server-only"

import { db } from "@/db"
import { fundraisers, supporters, users } from "@/db/schema"
import type {
  FundraiserAccountData,
  SupporterAccountData,
} from "@/features/account"
import type { Role } from "@/features/auth"
import { AuthError } from "@/lib/auth"
import { getPublicObjectUrl } from "@/lib/storage"
import { and, eq, isNull } from "drizzle-orm"
import { emailTaken, getViolatedUniqueIndex } from "./errors"
import type { UpdateFundraiserInput, UpdateSupporterInput } from "./schema"

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

const forbidden = () =>
  new AuthError("Insufficient permissions.", 403, "FORBIDDEN")

const isActiveUser = (walletAddress: string, role: Role) =>
  and(
    eq(users.walletAddress, walletAddress),
    eq(users.role, role),
    isNull(users.deletedAt)
  )

function toImageUrl(imageObjectKey: string | null) {
  return imageObjectKey ? getPublicObjectUrl(imageObjectKey) : null
}

/** Saves the email and the role profile together, or neither. */
async function updateUser(
  params: { role: Role; email: string; walletAddress: string },
  updateProfile: (tx: Transaction, userId: string) => Promise<unknown>
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const [user] = await tx
        .update(users)
        .set({ email: params.email })
        .where(isActiveUser(params.walletAddress, params.role))
        .returning({ id: users.id })
      if (!user) throw forbidden()

      await updateProfile(tx, user.id)
    })
  } catch (error) {
    if (getViolatedUniqueIndex(error) === "users_email_key") throw emailTaken()
    throw error
  }
}

export async function getSupporterProfile(
  walletAddress: string
): Promise<SupporterAccountData> {
  const [row] = await db
    .select({
      name: supporters.name,
      email: users.email,
      walletAddress: users.walletAddress,
      imageObjectKey: supporters.imageObjectKey,
    })
    .from(users)
    .innerJoin(supporters, eq(supporters.id, users.id))
    .where(isActiveUser(walletAddress, "supporter"))
    .limit(1)
  if (!row) throw forbidden()

  const { imageObjectKey, ...profile } = row
  return { ...profile, imageUrl: toImageUrl(imageObjectKey) }
}

export async function getFundraiserProfile(
  walletAddress: string
): Promise<FundraiserAccountData> {
  const [row] = await db
    .select({
      name: fundraisers.name,
      email: users.email,
      contactPerson: {
        name: fundraisers.contactName,
        phone: fundraisers.contactPhone,
      },
      socialUrl: fundraisers.socialUrl,
      country: fundraisers.country,
      zipCode: fundraisers.zipCode,
      walletAddress: users.walletAddress,
      imageObjectKey: fundraisers.imageObjectKey,
    })
    .from(users)
    .innerJoin(fundraisers, eq(fundraisers.id, users.id))
    .where(isActiveUser(walletAddress, "fundraiser"))
    .limit(1)
  if (!row) throw forbidden()

  const { imageObjectKey, ...profile } = row
  return { ...profile, imageUrl: toImageUrl(imageObjectKey) }
}

export async function updateSupporterProfile(
  walletAddress: string,
  input: UpdateSupporterInput
): Promise<SupporterAccountData> {
  const { email, ...profile } = input

  // Drizzle skips `undefined` values, so an omitted image is left unchanged.
  await updateUser({ role: "supporter", email, walletAddress }, (tx, id) =>
    tx.update(supporters).set(profile).where(eq(supporters.id, id))
  )

  return getSupporterProfile(walletAddress)
}

export async function updateFundraiserProfile(
  walletAddress: string,
  input: UpdateFundraiserInput
): Promise<FundraiserAccountData> {
  const { email, contactPerson, ...profile } = input

  await updateUser({ role: "fundraiser", email, walletAddress }, (tx, id) =>
    tx
      .update(fundraisers)
      .set({
        ...profile,
        contactName: contactPerson.name,
        contactPhone: contactPerson.phone,
      })
      .where(eq(fundraisers.id, id))
  )

  return getFundraiserProfile(walletAddress)
}
