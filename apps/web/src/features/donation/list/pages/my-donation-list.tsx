"use client"

import { CompoundedPagination } from "@/components/compounded-pagination"
import { BackButton } from "@/components/back-button"
import { MainContainer } from "@/components/main-container"
import { H5, Text } from "@/components/typography"
import { Button } from "@/shadcn-ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shadcn-ui/empty"
import { Skeleton } from "@/shadcn-ui/skeleton"
import { cn } from "@/utils"
import { ApiError } from "@/utils/api-error"
import { formatRelativeDate } from "@/utils/format-date"
import { ArrowRightIcon, CircleAlertIcon, RefreshCwIcon } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { formatUnits } from "viem"
import { AvailableRefunds, MyDonationCard } from "../components"
import { useGetAvailableRefunds } from "../hooks/use-available-refunds"
import { useGetMyDonations } from "../hooks/use-my-donations"

type MyDonationListProps = {
  className?: string
}
function MyDonationListPage({ className }: MyDonationListProps) {
  const [params, setParams] = useState({ page: 1, pageSize: 12 })
  const { data, isLoading, error, refetch, isFetching } = useGetMyDonations({
    params,
  })
  const { refetch: refetchRefunds } = useGetAvailableRefunds()
  const { donations, pagination } = data || {}

  const handleRefetch = async () => {
    await Promise.all([refetch(), refetchRefunds()])
  }
  // Data from an earlier request stays visible when a refresh fails.
  const showError = !!error && !data
  const isDonationsEmpty = donations?.length === 0

  return (
    <MainContainer as="div" className="max-w-3xl">
      <header
        className={`sticky top-0 z-30 flex h-[4.5rem] items-center justify-between bg-background`}
      >
        <div className="flex w-full items-center gap-2">
          <BackButton className="-ml-3" />
          <H5>My Donations</H5>
        </div>
        <Button
          disabled={isFetching}
          onClick={handleRefetch}
          variant={"ghost"}
          size={"xs"}
        >
          <RefreshCwIcon className={isFetching ? "animate-spin" : ""} />
          Refresh
        </Button>
      </header>
      <main className="h-[calc(100svh-4.5rem)] scroll-fade scrollbar-none space-y-4 overflow-y-auto pb-4">
        <div>
          <Text className="font-medium">List the good deeds you have done</Text>
          <Text variant={"caption"}>
            Thank you for doing good, whatever you give is very useful for us,
          </Text>
        </div>
        <AvailableRefunds />
        <div
          hidden={isDonationsEmpty || showError}
          className={cn("grid gap-2", className)}
        >
          {isLoading &&
            Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton className="h-28 w-full" key={idx} />
            ))}
          {donations?.map(({ id, amount, donatedOn, ...donation }) => (
            <MyDonationCard
              key={id}
              amount={formatUnits(BigInt(amount), 6)}
              donatedOn={formatRelativeDate(donatedOn)}
              {...donation}
            />
          ))}
        </div>

        {showError && (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CircleAlertIcon />
              </EmptyMedia>
              <EmptyTitle className="text-base">
                Could not load your donations
              </EmptyTitle>
              <EmptyDescription className="text-sm">
                {error instanceof ApiError
                  ? error.message
                  : "Please check your connection and try again."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                variant="outline"
                size={"sm"}
                disabled={isFetching}
                onClick={handleRefetch}
              >
                Try Again
              </Button>
            </EmptyContent>
          </Empty>
        )}

        {isDonationsEmpty && (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle className="text-base">Nothing to see here</EmptyTitle>
              <EmptyDescription className="text-sm">
                You haven&apos;t made any donations yet. Let&apos;s make your
                first donation.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild variant="outline" size={"sm"}>
                <Link href={"/campaigns"}>
                  Explore Campaigns
                  <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
            </EmptyContent>
          </Empty>
        )}

        <CompoundedPagination
          className={cn((isDonationsEmpty || showError) && "hidden")}
          isLoading={isLoading}
          pagination={pagination}
          onPageChange={(page, pageSize) => setParams({ page, pageSize })}
        />
      </main>
    </MainContainer>
  )
}

export { MyDonationListPage }
