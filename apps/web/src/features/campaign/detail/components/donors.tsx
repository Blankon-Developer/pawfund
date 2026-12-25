import { PawCircular } from "@/assets/icons/paw-circular"
import {
  CampaignDonationData,
  useGetAllCampaignDonations,
  useGetCampaignDonations,
} from "@/features/campaign"
import { Button } from "@/shadcn-ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shadcn-ui/dialog"
import { Skeleton } from "@/shadcn-ui/skeleton"
import { formatRelativeDate } from "@/utils/format-date"
import { maskAddress } from "@/utils/mask-address"
import numeral from "numeral"
import { useState } from "react"

const LATEST_COUNT = 8
const DIALOG_PAGE_SIZE = 20

export function Donors({ campaignId }: { campaignId: string }) {
  const { data, isLoading, isFetching, refetch } = useGetCampaignDonations({
    campaignId,
    pageSize: LATEST_COUNT,
  })
  const totalItems = data?.pagination?.totalItems ?? 0

  return (
    <>
      <p className="font-semibold">Who Supported Us</p>
      {!isLoading && !data && (
        <LoadError isFetching={isFetching} onRetry={() => refetch()} />
      )}
      {data?.donations.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No donations yet. Be the first to support this campaign!
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        {isLoading && <DonorSkeletons count={LATEST_COUNT} />}
        {data?.donations.map((donation) => (
          <Donor key={donation.id} donation={donation} />
        ))}
        {totalItems > LATEST_COUNT && (
          <AllDonationsDialog campaignId={campaignId} totalItems={totalItems} />
        )}
      </div>
    </>
  )
}

function AllDonationsDialog({
  campaignId,
  totalItems,
}: {
  campaignId: string
  totalItems: number
}) {
  const [open, setOpen] = useState(false)
  const {
    data: donations,
    isLoading,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useGetAllCampaignDonations({
    campaignId,
    pageSize: DIALOG_PAGE_SIZE,
    enabled: open,
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={"outline"} className="col-span-2 px-6">
          See all donations
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>All Donations</DialogTitle>
          <DialogDescription>
            {numeral(totalItems).format("0,0")} donations, newest first.
          </DialogDescription>
        </DialogHeader>
        <div className="-mr-3 grid max-h-[60svh] gap-2 overflow-y-auto pr-3">
          {isLoading && <DonorSkeletons count={6} />}
          {!isLoading && !donations && (
            <LoadError isFetching={isFetching} onRetry={() => refetch()} />
          )}
          {donations?.map((donation) => (
            <Donor key={donation.id} donation={donation} showDate />
          ))}
          {isFetchNextPageError && (
            <p role="alert" className="text-center text-sm text-destructive">
              Could not load more donations.
            </p>
          )}
          {hasNextPage && (
            <Button
              variant={"outline"}
              disabled={isFetching}
              onClick={() => fetchNextPage()}
            >
              {isFetchingNextPage ? "Loading..." : "Load more"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Donor({
  donation,
  showDate,
}: {
  donation: CampaignDonationData
  showDate?: boolean
}) {
  return (
    <div className="flex items-center gap-1">
      <PawCircular
        className="size-14 shrink-0 [--paw-circ-bg:var(--color-gray-300)] dark:[--paw-circ-bg:var(--color-neutral-700)]"
        bgColor="var(--paw-circ-bg)"
        fgColor="#FFFFFF"
      />
      <div>
        <p className="text-sm text-muted-foreground">
          {maskAddress(donation.donorAddress, 5)}
        </p>
        <p className="mt-0.5 text-sm font-medium">
          {numeral(donation.amount).format("0,0.[000000]")} USDC
        </p>
      </div>
      {showDate && (
        <p className="ml-auto text-right text-xs text-muted-foreground">
          {formatRelativeDate(donation.donatedOn)}
        </p>
      )}
    </div>
  )
}

function DonorSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }).map((_, idx) => (
    <Skeleton key={idx} className="h-14 w-full" />
  ))
}

function LoadError({
  isFetching,
  onRetry,
}: {
  isFetching: boolean
  onRetry: () => void
}) {
  return (
    <div className="flex items-center gap-3">
      <p role="alert" className="text-sm text-muted-foreground">
        Could not load the donations.
      </p>
      <Button
        variant={"outline"}
        size={"sm"}
        disabled={isFetching}
        onClick={onRetry}
      >
        Try Again
      </Button>
    </div>
  )
}
