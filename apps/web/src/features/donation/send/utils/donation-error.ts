/** What to tell the donor for each error of the contract. */
export const DONATION_REVERT_MESSAGES: Record<string, string> = {
  CampaignNotFound: "This campaign is not registered on the contract yet.",
  CampaignClosed: "This campaign has ended and no longer accepts donations.",
  CampaignIsCancelled:
    "This campaign has been cancelled and no longer accepts donations.",
  DonationBelowMinimum: "The amount is below the minimum donation.",
  EnforcedPause: "Donations are paused right now. Please try again later.",
}
