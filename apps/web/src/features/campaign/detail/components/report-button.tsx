"use client"

import {
  campaignReportSchema,
  MAX_REPORT_DETAILS,
  REPORT_REASONS,
} from "@/constants/campaign-report"
import { useGetAuthMe } from "@/features/auth"
import { useWalletModal } from "@/hooks/wallet-modal"
import { useHookForm } from "@/lib/hook-form"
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
import { NativeSelect, NativeSelectOption } from "@/shadcn-ui/native-select"
import { Spinner } from "@/shadcn-ui/spinner"
import { Textarea } from "@/shadcn-ui/textarea"
import { FlagIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Controller } from "react-hook-form"
import { useReportCampaign } from "../../_shared/hooks"

const REASON_LABELS: Record<(typeof REPORT_REASONS)[number], string> = {
  scam: "It looks like a scam",
  misleading: "The information is false or misleading",
  inappropriate: "The content is inappropriate",
  other: "Something else",
}

type ReportButtonProps = {
  campaignId: string
  fundraiserAddress: string
}

/** Lets registered users report a campaign that is not their own. */
export function ReportButton({
  campaignId,
  fundraiserAddress,
}: ReportButtonProps) {
  const [open, setOpen] = useState(false)
  const { data: user, isLoading, isRegistered } = useGetAuthMe()
  const { open: openWallet } = useWalletModal()
  const router = useRouter()

  if (user?.address.toLowerCase() === fundraiserAddress.toLowerCase()) {
    return null
  }

  const handleClick = () => {
    if (!user) {
      void openWallet()
    } else if (!isRegistered) {
      router.push(`/register?redirect=/campaign/${campaignId}`)
    } else {
      setOpen(true)
    }
  }

  return (
    <>
      <Button variant={"ghost"} disabled={isLoading} onClick={handleClick}>
        <FlagIcon /> Report This Campaign
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report This Campaign</DialogTitle>
            <DialogDescription>
              Tell us what is wrong. The fundraiser does not see your report.
            </DialogDescription>
          </DialogHeader>
          <ReportForm campaignId={campaignId} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

function ReportForm({
  campaignId,
  onDone,
}: {
  campaignId: string
  onDone: () => void
}) {
  const { mutate, isPending } = useReportCampaign({ onDone })
  const form = useHookForm({
    schema: campaignReportSchema,
    defaultValues: { reason: "scam", details: "" },
  })

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((values) =>
        mutate({ campaignId, ...values })
      )}
    >
      <Controller
        control={form.control}
        name="reason"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="report-reason">Reason</FieldLabel>
            <NativeSelect
              {...field}
              id="report-reason"
              className="w-full"
              aria-invalid={fieldState.invalid}
            >
              {REPORT_REASONS.map((reason) => (
                <NativeSelectOption key={reason} value={reason}>
                  {REASON_LABELS[reason]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="details"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="report-details">Details</FieldLabel>
            <Textarea
              {...field}
              id="report-details"
              rows={4}
              maxLength={MAX_REPORT_DETAILS}
              placeholder="What should we look at?"
              aria-invalid={fieldState.invalid}
            />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
      <DialogFooter>
        <Button type="submit" disabled={isPending}>
          {isPending && <Spinner />}
          Send Report
        </Button>
      </DialogFooter>
    </form>
  )
}
