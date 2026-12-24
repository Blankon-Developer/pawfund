import "server-only"

import { db } from "@/db"
import { fundraisers, supporters, users } from "@/db/schema"
import { getPublicObjectUrl } from "@/lib/storage"
import { and, eq, isNull } from "drizzle-orm"
import { getAddress } from "viem"
import type { AuthMeData } from "@/features/auth"

export async function findAuthProfileByWallet(
  walletAddress: string,
  chainId: number
): Promise<AuthMeData> {
  const checksummedAddress = getAddress(walletAddress)

  const [row] = await db
    .select({
      role: users.role,
      walletAddress: users.walletAddress,
      supporterName: supporters.name,
      supporterImage: supporters.imageObjectKey,
      fundraiserName: fundraisers.name,
      fundraiserImage: fundraisers.imageObjectKey,
    })
    .from(users)
    .leftJoin(supporters, eq(supporters.id, users.id))
    .leftJoin(fundraisers, eq(fundraisers.id, users.id))
    .where(
      and(eq(users.walletAddress, checksummedAddress), isNull(users.deletedAt))
    )
    .limit(1)

  if (!row) {
    return {
      address: checksummedAddress,
      chainId,
      name: null,
      role: null,
      imageUrl: null,
      isNotRegistered: true,
    }
  }

  const name =
    row.role === "fundraiser" ? row.fundraiserName : row.supporterName
  const imageObjectKey =
    row.role === "fundraiser" ? row.fundraiserImage : row.supporterImage

  return {
    address: row.walletAddress,
    chainId,
    name: name ?? null,
    role: row.role,
    imageUrl: imageObjectKey ? getPublicObjectUrl(imageObjectKey) : null,
    isNotRegistered: false,
  }
}
