"use client"

import { BackButton } from "@/components/back-button"
import { MainContainer } from "@/components/main-container"
import { H3, Text } from "@/components/typography"
import { env } from "@/lib/env"
import { Separator } from "@/shadcn-ui/separator"
import { formatDate } from "@/utils/format-date"
import { maskAddress } from "@/utils/mask-address"
import { ArrowLeftIcon, TelescopeIcon } from "lucide-react"
import Link from "next/link"
import { WithdrawalHistory } from "../../_shared/components"
import { CampaignDetailData } from "../../_shared/types"
import { CampaignImage } from "../components/campaign-image"
import { CampaignStory } from "../components/campaign-story"
import { DonationField } from "../components/donation-field"
import { Donors } from "../components/donors"
import { FloatingDonationField } from "../components/floating-donation-field"
import { Fundraiser } from "../components/fundraiser"
import { MoreCampaignsSection } from "../components/more-campaigns-section"
import { RefundNotice } from "../components/refund-notice"
import { ReportButton } from "../components/report-button"

function CampaignDetailPage({ campaign }: { campaign: CampaignDetailData }) {
  // One contract holds every campaign, so this is not specific to this one.
  const contractAddress = env.NEXT_PUBLIC_PAWFUND_ADDRESS
  const isActive = campaign.status === "active"
  const canDonate = isActive && Boolean(contractAddress)

  return (
    <MainContainer className="mt-6 px-1">
      <div className="flex items-center gap-1">
        <BackButton size={"icon"} className="-ml-3">
          <ArrowLeftIcon strokeWidth={2.5} />
        </BackButton>
        <H3>{campaign.title}</H3>
      </div>

      {!isActive && (
        <p
          role="status"
          className="mt-3 rounded-2xl bg-card px-4 py-3 text-sm font-medium"
        >
          {campaign.status === "cancelled"
            ? "This campaign has been cancelled and no longer accepts donations."
            : "This campaign has ended and no longer accepts donations."}
        </p>
      )}

      {campaign.status === "cancelled" && (
        <RefundNotice campaignId={campaign.id} />
      )}

      {isActive && !contractAddress && (
        <p
          role="status"
          className="mt-3 rounded-2xl bg-card px-4 py-3 text-sm font-medium"
        >
          Donations are not available yet.
        </p>
      )}

      <div className="relative mt-3 flex flex-col gap-6 lg:flex-row">
        {/*  */}
        <div className="flex-2 space-y-4">
          <p className="text-sm text-muted-foreground">
            Created at {formatDate(campaign.createdAt)}
          </p>

          <CampaignImage isLoading={false} imageUrl={campaign.imageUrl} />

          {contractAddress && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground sm:hidden">
                {maskAddress(contractAddress, 6)}
              </p>
              <p className="hidden text-sm text-muted-foreground sm:block">
                {contractAddress}
              </p>
              <Link
                target="_blank"
                href={`https://sepolia.basescan.org/address/${contractAddress}`}
                className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
              >
                <TelescopeIcon size={16} />
                <p className="text-sm font-medium underline">
                  View in Explorer
                </p>
              </Link>
            </div>
          )}

          <Text>{campaign.shortDescription}</Text>

          <Fundraiser
            imageUrl={campaign.fundraiser.imageUrl}
            name={campaign.fundraiser.name}
            address={maskAddress(campaign.fundraiser.address, 6)}
          />
          <Separator />
          <CampaignStory story={campaign.story} />
          <Separator />
          <Donors campaignId={campaign.id} />
          <WithdrawalHistory
            campaignId={campaign.id}
            title={
              <>
                <Separator className="mb-4" />
                <p className="font-semibold">Withdrawals</p>
              </>
            }
            hideWhenEmpty
          />
          {/* <Separator /> */}
          {/* Floating donation field for mobile */}
          <FloatingDonationField
            campaignId={campaign.id}
            raisedAmount={campaign.raisedAmount}
            donorCount={campaign.donorCount}
            goalAmount={campaign.goalAmount}
            endAt={campaign.endAt}
            disabled={!canDonate}
            className="lg:hidden"
          />
          <ReportButton
            campaignId={campaign.id}
            fundraiserAddress={campaign.fundraiser.address}
          />
        </div>
        {/*  */}
        <div className="hidden flex-[1.4] pt-8.5 lg:block">
          <DonationField
            campaignId={campaign.id}
            raisedAmount={campaign.raisedAmount}
            donorCount={campaign.donorCount}
            goalAmount={campaign.goalAmount}
            endAt={campaign.endAt}
            disabled={!canDonate}
          />
        </div>
      </div>

      <MoreCampaignsSection campaignId={campaign.id} />
    </MainContainer>
  )
}

export { CampaignDetailPage }
