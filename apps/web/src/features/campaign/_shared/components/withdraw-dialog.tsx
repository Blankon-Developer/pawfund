"use client"

import { USDCIcon } from "@/assets/icons/usdc"
import { pawfundAbi, pawfundAddress, toContractCampaignId } from "@/lib/pawfund"
import { useHookForm } from "@/lib/hook-form"
import { pawfundChainId } from "@/lib/pawfund/transaction"
import { Button } from "@/shadcn-ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn-ui/dialog"
import { Field, FieldError, FieldLabel } from "@/shadcn-ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/shadcn-ui/input-group"
import { Skeleton } from "@/shadcn-ui/skeleton"
import {
  formatUsdc,
  isAmountInput,
  toUsdcBaseUnits,
  usdcAmountSchema,
} from "@/utils/usdc-amount"
import { USDC_DECIMALS } from "@/constants/tokens"
import { Controller } from "react-hook-form"
import { formatUnits } from "viem"
import { useReadContract } from "wagmi"
import { z } from "zod"
import { WithdrawalHistory } from "./withdrawal-history"

const withdrawFormSchema = (available: bigint) =>
  z.object({
    amount: usdcAmountSchema("Enter the amount you want to withdraw.")
      .refine((amount) => toUsdcBaseUnits(amount) > BigInt(0), {
        error: "Enter an amount higher than 0.",
        abort: true,
      })
      .refine(
        (amount) => toUsdcBaseUnits(amount) <= available,
        `You can withdraw up to ${formatUsdc(available)} USDC.`
      ),
  })

type WithdrawDialogProps = {
  campaignId: string
  title: string
  /** Shows only the history when the funds cannot be withdrawn. */
  canWithdraw: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with a valid amount in USDC base units. */
  onWithdraw: (amount: bigint) => void
}

/** Asks how much of the balance to withdraw, and lists earlier withdrawals. */
function WithdrawDialog({
  campaignId,
  title,
  canWithdraw,
  open,
  onOpenChange,
  onWithdraw,
}: WithdrawDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {canWithdraw ? "Withdraw Funds" : "Withdrawals"}
          </DialogTitle>
          <DialogDescription className="line-clamp-2">
            {title}
          </DialogDescription>
        </DialogHeader>
        {canWithdraw && (
          <WithdrawForm
            campaignId={campaignId}
            onSubmit={(amount) => {
              // The wallet window cannot be used while this dialog is open.
              onOpenChange(false)
              onWithdraw(amount)
            }}
          />
        )}
        <div className="-mr-3 max-h-60 overflow-y-auto pr-3">
          <WithdrawalHistory
            campaignId={campaignId}
            title={
              canWithdraw && (
                <p className="text-sm font-medium">Withdrawal history</p>
              )
            }
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}

function WithdrawForm({
  campaignId,
  onSubmit,
}: {
  campaignId: string
  onSubmit: (amount: bigint) => void
}) {
  const {
    data: available,
    isLoading,
    isFetching,
    refetch,
  } = useReadContract({
    chainId: pawfundChainId,
    address: pawfundAddress,
    abi: pawfundAbi,
    functionName: "withdrawableBalance",
    args: [toContractCampaignId(campaignId)],
    // Donations arrive in the background.
    query: { staleTime: 0 },
  })
  const isEmpty = available === BigInt(0)

  const form = useHookForm({
    schema: withdrawFormSchema(available ?? BigInt(0)),
    defaultValues: { amount: "" },
  })
  const formId = `withdraw-form-${campaignId}`

  return (
    <>
      <div>
        <p className="text-sm text-muted-foreground">Available balance</p>
        {isLoading && <Skeleton className="mt-1 h-7 w-32" />}
        {available !== undefined && (
          <p className="text-xl font-medium">{formatUsdc(available)} USDC</p>
        )}
        {!isLoading && available === undefined && (
          <div className="mt-1 flex items-center gap-3">
            <p role="alert" className="text-sm text-destructive">
              Could not load the balance.
            </p>
            <Button
              variant={"outline"}
              size={"sm"}
              disabled={isFetching || !pawfundAddress}
              onClick={() => refetch()}
            >
              Try Again
            </Button>
          </div>
        )}
        {isEmpty && (
          <p className="mt-1 text-sm text-muted-foreground">
            There is nothing to withdraw right now.
          </p>
        )}
      </div>

      <form
        id={formId}
        onSubmit={form.handleSubmit(({ amount }) =>
          onSubmit(toUsdcBaseUnits(amount))
        )}
      >
        <Controller
          control={form.control}
          name="amount"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${formId}-amount`}>Amount</FieldLabel>
              <InputGroup className="h-12 gap-0.5 rounded-full bg-transparent px-1 shadow-none">
                <InputGroupAddon align={"inline-start"}>
                  <USDCIcon className="size-5 opacity-60 dark:text-secondary" />
                </InputGroupAddon>
                <InputGroupInput
                  {...field}
                  id={`${formId}-amount`}
                  aria-invalid={fieldState.invalid}
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  autoComplete="off"
                  disabled={!available}
                  onChange={(e) => {
                    if (isAmountInput(e.target.value)) field.onChange(e)
                  }}
                />
                <InputGroupAddon align={"inline-end"}>
                  <InputGroupButton
                    disabled={!available}
                    onClick={() =>
                      form.setValue(
                        "amount",
                        formatUnits(available!, USDC_DECIMALS),
                        { shouldDirty: true, shouldValidate: true }
                      )
                    }
                  >
                    Max
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </form>

      <DialogFooter>
        <Button type="submit" form={formId} disabled={!available}>
          Withdraw
        </Button>
      </DialogFooter>
    </>
  )
}

export { WithdrawDialog }
