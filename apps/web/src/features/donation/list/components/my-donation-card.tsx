"use client"

import { H6, Text } from "@/components/typography"
import { cn } from "@/utils"
import { maskAddress } from "@/utils/mask-address"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BanknoteArrowDownIcon,
  CheckCheckIcon,
  CopyIcon,
} from "lucide-react"
import Link from "next/link"
import { toast } from "sonner"
import { MyDonationData, MyDonationStatus } from "../types"

type MyDonationCardProps = Omit<MyDonationData, "id">

function MyDonationCard({
  amount,
  status,
  donatedOn,
  campaign,
  txHash,
}: MyDonationCardProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-background">
      <div className="flex items-center justify-between gap-2 rounded-b-2xl bg-card p-4 ring ring-border">
        <div className="space-y-1">
          <H6 className="line-clamp-2 font-medium hover:underline">
            <Link href={`/campaign/${campaign.id}`}>{campaign.title}</Link>
          </H6>
          <Text variant={"caption-sm"}>{donatedOn}</Text>
        </div>
        <Amount amount={amount} status={status} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <Status status={status} />
        <div className="flex items-center gap-2 text-muted-foreground">
          <Text variant={"caption-sm"}>
            Tx hash:{" "}
            <Link
              href={`https://sepolia.basescan.org/tx/${txHash}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {maskAddress(txHash)}
            </Link>
          </Text>
          <button
            onClick={() =>
              navigator.clipboard
                .writeText(txHash)
                .then(() => toast.success("Transaction hash copied!"))
            }
            className="hover:text-foreground"
          >
            <CopyIcon className="size-3" />
          </button>
        </div>
      </div>
    </div>
  )
}

function Amount({
  amount,
  status,
}: {
  amount: string
  status: MyDonationStatus
}) {
  const Icon = status === "refund" ? ArrowDownIcon : ArrowUpIcon

  return (
    <div
      className={cn(
        "flex items-center gap-1.5 text-foreground",
        status === "refund" && "text-warning",
        status === "success" && "text-success"
      )}
    >
      <Icon className="size-3.5" strokeWidth={2.5} />
      <Text
        variant={"body-small"}
        className="font-bold text-nowrap text-inherit!"
      >
        {amount} USDC
      </Text>
    </div>
  )
}

function Status({ status }: { status: MyDonationStatus }) {
  const Icon = status === "refund" ? BanknoteArrowDownIcon : CheckCheckIcon
  const label =
    status === "refund"
      ? "Refund for cancelled campaign"
      : "Transaction successful"

  return (
    <div
      className={cn(
        "flex items-center gap-1 text-muted-foreground",
        status === "success" && "text-success",
        status === "refund" && "text-warning"
      )}
    >
      <Icon className="size-3.5" />
      <Text variant={"caption"} className="text-inherit!">
        {label}
      </Text>
    </div>
  )
}

export { MyDonationCard }
