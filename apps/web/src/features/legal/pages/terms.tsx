import Link from "next/link"
import { LegalPage, LegalSection, Placeholder } from "../components/legal-page"

function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <LegalSection title="1. About Pawfund">
        <p>
          Pawfund is a website for raising and donating USDC for animal welfare.
          It is run by <Placeholder>legal entity name and address</Placeholder>{" "}
          (&quot;we&quot;). By registering, creating a campaign or donating, you
          agree to these terms.
        </p>
        <p>
          Pawfund currently runs on Base Sepolia, a test network. Tokens on a
          test network have no monetary value.
        </p>
      </LegalSection>

      <LegalSection title="2. Your wallet and account">
        <ul>
          <li>You sign in with your own crypto wallet.</li>
          <li>
            You are responsible for your wallet and its keys. We never hold them
            and cannot recover them.
          </li>
          <li>
            The information you register with must be correct and up to date.
          </li>
          <li>
            You must be at least <Placeholder>minimum age</Placeholder> years
            old.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="3. The smart contract">
        <ul>
          <li>
            Donations are held by a smart contract on the blockchain, not by us.
          </li>
          <li>
            Transactions cannot be reversed once the network confirms them.
          </li>
          <li>
            You pay the network fee of every transaction. The contract charges
            no platform fee.
          </li>
          <li>
            We can pause new campaigns and donations. A pause does not stop
            withdrawals, cancellations or refunds.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="4. Donations">
        <ul>
          <li>A campaign accepts donations until its end date.</li>
          <li>
            The goal is a target, not a condition. The fundraiser can withdraw
            donations at any time, also when the goal is not reached.
          </li>
          <li>
            Donations can only be refunded when the fundraiser cancels the
            campaign.
          </li>
          <li>
            We do not check campaigns before they are published, and we do not
            guarantee how a fundraiser uses the funds. Decide for yourself
            whether you trust a campaign.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="5. Refunds">
        <p>
          When a campaign is cancelled, you can claim back everything your
          wallet gave to it. You must claim the refund yourself, with the wallet
          that made the donation.
        </p>
      </LegalSection>

      <LegalSection title="6. Fundraisers">
        <ul>
          <li>
            Describe your campaign truthfully, and use the funds for the purpose
            you describe.
          </li>
          <li>
            Only upload text and images that you have the right to publish.
          </li>
          <li>
            Withdrawals are public, with their amount, time and transaction.
          </li>
          <li>
            Cancelling a campaign is permanent. You must first return everything
            that you withdrew from it.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="7. What is not allowed">
        <ul>
          <li>Fraud, or pretending to be someone else.</li>
          <li>Content that is illegal, or that promotes harm to animals.</li>
          <li>Money laundering or avoiding sanctions.</li>
          <li>Attacking or disrupting the website or the contract.</li>
        </ul>
      </LegalSection>

      <LegalSection title="8. Liability">
        <p>
          <Placeholder>
            warranty disclaimer and limits of liability, to be written by a
            lawyer
          </Placeholder>
        </p>
      </LegalSection>

      <LegalSection title="9. Governing law">
        <p>
          These terms are governed by the law of{" "}
          <Placeholder>jurisdiction</Placeholder>.
        </p>
      </LegalSection>

      <LegalSection title="10. Changes and contact">
        <p>
          We may change these terms and will publish the new version on this
          page. Questions: <Placeholder>contact email</Placeholder>. See also
          our{" "}
          <Link href="/privacy" className="underline">
            Privacy Policy
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  )
}

export { TermsPage }
