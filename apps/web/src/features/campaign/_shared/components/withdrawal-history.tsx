"use client"

import { getTransactionUrl } from "@/lib/pawfund/transaction"
import { Button } from "@/shadcn-ui/button"
import { Skeleton } from "@/shadcn-ui/skeleton"
import { formatRelativeDate } from "@/utils/format-date"
import { maskAddress } from "@/utils/mask-address"
import { SquareArrowOutUpRightIcon } from "lucide-react"
import numeral from "numeral"
import { useGetCampaignWithdrawals } from "../hooks"

const PAGE_SIZE = 5

type WithdrawalHistoryProps = {
  campaignId: string
  title: React.ReactNode
  /** Renders nothing until the campaign has a withdrawal. */
  hideWhenEmpty?: boolean
}

/** What the fundraiser took out of a campaign, newest first. */
function WithdrawalHistory({
  campaignId,
  title,
  hideWhenEmpty,
}: WithdrawalHistoryProps) {
  const {
    data: withdrawals,
    isLoading,
    isError,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useGetCampaignWithdrawals({ campaignId, pageSize: PAGE_SIZE })

  if (hideWhenEmpty && !withdrawals?.length) return null

  return (
    <div className="space-y-2">
      {title}
      {isLoading && <Skeleton className="h-10 w-full" />}
      {withdrawals?.length === 0 && (
        <p className="text-sm text-muted-foreground">No withdrawals yet.</p>
      )}
      {!!withdrawals?.length && (
        <ul className="divide-y">
          {withdrawals.map((withdrawal) => (
            <li
              key={withdrawal.id}
              className="flex items-center justify-between gap-2 py-2"
            >
              <div>
                <p className="text-sm font-medium">
                  {numeral(withdrawal.amount).format("0,0.[000000]")} USDC
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatRelativeDate(withdrawal.withdrawnOn)}
                </p>
              </div>
              <a
                href={getTransactionUrl(withdrawal.txHash)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="View the transaction in the explorer"
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                {maskAddress(withdrawal.txHash)}
                <SquareArrowOutUpRightIcon className="size-3" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {isError && (
        <div className="flex items-center gap-3">
          <p role="alert" className="text-sm text-muted-foreground">
            Could not load the withdrawals.
          </p>
          <Button
            variant={"outline"}
            size={"sm"}
            disabled={isFetching}
            onClick={() => (withdrawals ? fetchNextPage() : refetch())}
          >
            Try Again
          </Button>
        </div>
      )}
      {hasNextPage && !isError && (
        <Button
          variant={"outline"}
          size={"sm"}
          className="w-full"
          disabled={isFetching}
          onClick={() => fetchNextPage()}
        >
          {isFetchingNextPage ? "Loading..." : "Load more"}
        </Button>
      )}
    </div>
  )
}

export { WithdrawalHistory }
