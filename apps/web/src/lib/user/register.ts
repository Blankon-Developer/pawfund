import "server-only"

import { db } from "@/db"
import { fundraisers, supporters, users } from "@/db/schema"
import type {
  RegisterFundraiserResponse,
  RegisterSupporterResponse,
  Role,
} from "@/features/auth"
import { AuthError } from "@/lib/auth"
import { getPublicObjectUrl } from "@/lib/storage"
import { and, eq, isNull } from "drizzle-orm"
import type { RegisterFundraiserInput, RegisterSupporterInput } from "./schema"

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

const walletTaken = () =>
  new AuthError(
    "This wallet is already registered.",
    409,
    "WALLET_ALREADY_REGISTERED"
  )

const emailTaken = () =>
  new AuthError(
    "This email is already registered.",
    409,
    "EMAIL_ALREADY_REGISTERED"
  )

/** Name of the unique index a failed query violated, if that is why it failed. */
function getViolatedUniqueIndex(error: unknown): string | null {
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

/** Saves the user and its role profile together, or neither. */
async function createUser(
  params: { role: Role; email: string; walletAddress: string },
  insertProfile: (tx: Transaction, userId: string) => Promise<unknown>
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.walletAddress, params.walletAddress),
            isNull(users.deletedAt)
          )
        )
        .limit(1)
      if (existing) throw walletTaken()

      const [user] = await tx
        .insert(users)
        .values(params)
        .returning({ id: users.id })
      await insertProfile(tx, user.id)
    })
  } catch (error) {
    // The unique indexes decide when two requests arrive at the same time.
    const index = getViolatedUniqueIndex(error)
    if (index === "users_wallet_address_key") throw walletTaken()
    if (index === "users_email_key") throw emailTaken()
    throw error
  }
}

function toImageUrl(imageObjectKey: string | undefined) {
  return (imageObjectKey && getPublicObjectUrl(imageObjectKey)) || undefined
}

export async function registerSupporter(
  walletAddress: string,
  input: RegisterSupporterInput
): Promise<RegisterSupporterResponse> {
  const { name, email, imageObjectKey } = input
  const role = "supporter"

  await createUser({ role, email, walletAddress }, (tx, id) =>
    tx.insert(supporters).values({ id, name, imageObjectKey })
  )

  return {
    name,
    email,
    walletAddress,
    role,
    imageUrl: toImageUrl(imageObjectKey),
  }
}

export async function registerFundraiser(
  walletAddress: string,
  input: RegisterFundraiserInput
): Promise<RegisterFundraiserResponse> {
  const { email, imageObjectKey, contactPerson, ...profile } = input
  const role = "fundraiser"

  await createUser({ role, email, walletAddress }, (tx, id) =>
    tx.insert(fundraisers).values({
      ...profile,
      id,
      imageObjectKey,
      contactName: contactPerson.name,
      contactPhone: contactPerson.phone,
    })
  )

  return {
    ...profile,
    email,
    contactPerson,
    walletAddress,
    role,
    imageUrl: toImageUrl(imageObjectKey),
  }
}
