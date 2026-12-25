"use client"

import { pawfundAbi, pawfundAddress, toContractCampaignId } from "@/lib/pawfund"
import { pawfundChainId } from "@/lib/pawfund/transaction"
import { Button } from "@/shadcn-ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn-ui/dialog"
import { Field, FieldLabel } from "@/shadcn-ui/field"
import { Input } from "@/shadcn-ui/input"
import { Skeleton } from "@/shadcn-ui/skeleton"
import { formatUsdc } from "@/utils/usdc-amount"
import { useState } from "react"
import { useReadContract } from "wagmi"

type CancelCampaignDialogProps = {
  campaignId: string
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with the USDC to return, in base units. */
  onConfirm: (returnAmount: bigint) => void
}

/** Explains what cancelling does and asks for the title to confirm it. */
function CancelCampaignDialog({
  open,
  onOpenChange,
  onConfirm,
  ...campaign
}: CancelCampaignDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel this campaign?</DialogTitle>
          <DialogDescription>
            This cannot be undone. The campaign stops accepting donations, and
            every donor can claim a full refund.
          </DialogDescription>
        </DialogHeader>
        <CancelCampaignForm
          {...campaign}
          onConfirm={(returnAmount) => {
            // The wallet window cannot be used while this dialog is open.
            onOpenChange(false)
            onConfirm(returnAmount)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function CancelCampaignForm({
  campaignId,
  title,
  onConfirm,
}: Pick<CancelCampaignDialogProps, "campaignId" | "title" | "onConfirm">) {
  const [typedTitle, setTypedTitle] = useState("")
  const {
    data: campaign,
    isLoading,
    isFetching,
    refetch,
  } = useReadContract({
    chainId: pawfundChainId,
    address: pawfundAddress,
    abi: pawfundAbi,
    functionName: "getCampaign",
    args: [toContractCampaignId(campaignId)],
    query: { staleTime: 0 },
  })
  const inputId = `cancel-title-${campaignId}`
  const canConfirm = !!campaign && !isFetching && typedTitle.trim() === title

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault()
        if (canConfirm) onConfirm(campaign.totalWithdrawn)
      }}
    >
      {isLoading && <Skeleton className="h-16 w-full" />}
      {!isLoading && !campaign && (
        <div className="flex items-center gap-3">
          <p role="alert" className="text-sm text-destructive">
            Could not load the campaign from the contract.
          </p>
          <Button
            type="button"
            variant={"outline"}
            size={"sm"}
            disabled={isFetching || !pawfundAddress}
            onClick={() => refetch()}
          >
            Try Again
          </Button>
        </div>
      )}
      {!!campaign?.totalWithdrawn && (
        <p className="rounded-2xl bg-destructive/5 p-4 text-sm">
          You withdrew{" "}
          <strong>{formatUsdc(campaign.totalWithdrawn)} USDC</strong> from this
          campaign. Your wallet must return that amount to pay the refunds, so
          you will be asked to approve it first.
        </p>
      )}

      <Field>
        <FieldLabel htmlFor={inputId} className="block font-normal">
          Type <strong>{title}</strong> to confirm.
        </FieldLabel>
        <Input
          id={inputId}
          autoComplete="off"
          value={typedTitle}
          onChange={(e) => setTypedTitle(e.target.value)}
        />
      </Field>

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant={"outline"}>
            Keep Campaign
          </Button>
        </DialogClose>
        <Button type="submit" variant={"destructive"} disabled={!canConfirm}>
          Cancel Campaign
        </Button>
      </DialogFooter>
    </form>
  )
}

export { CancelCampaignDialog }
