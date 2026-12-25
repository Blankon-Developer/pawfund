import Link from "next/link"
import { LegalPage, LegalSection, Placeholder } from "../components/legal-page"

function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <LegalSection title="1. Who is responsible">
        <p>
          <Placeholder>legal entity name and address</Placeholder>{" "}
          (&quot;we&quot;) runs Pawfund and is responsible for your data.
          Contact: <Placeholder>contact email</Placeholder>.
        </p>
      </LegalSection>

      <LegalSection title="2. What we store">
        <ul>
          <li>
            <strong>Everyone who signs in:</strong> your wallet address, and the
            sign-in message that your wallet signs.
          </li>
          <li>
            <strong>Supporters:</strong> your name, email address and optional
            profile image.
          </li>
          <li>
            <strong>Fundraisers:</strong> your name, email address, optional
            profile image and website or social media link, the name and phone
            number of a contact person, and your country and zip code.
          </li>
          <li>
            <strong>Campaigns:</strong> the text, image, location, goal and end
            date that the fundraiser enters.
          </li>
          <li>
            <strong>Blockchain activity:</strong> donations, withdrawals,
            cancellations and refunds that the Pawfund contract publishes.
          </li>
          <li>
            <strong>Reports:</strong> the campaign you report, your reason and
            details, and your account. Only we can see reports.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="3. What everyone can see">
        <ul>
          <li>
            Campaigns, with the name, profile image and wallet address of the
            fundraiser.
          </li>
          <li>
            Donations and withdrawals, with their amount, time and transaction,
            and the wallet address of the donor.
          </li>
        </ul>
        <p>
          We do not show email addresses, contact persons or phone numbers, and
          we do not show the names of donors.
        </p>
      </LegalSection>

      <LegalSection title="4. The blockchain is public and permanent">
        <p>
          Every transaction and wallet address is public on the blockchain.
          Nobody, including us, can change or delete it there.
        </p>
      </LegalSection>

      <LegalSection title="5. Why we use your data">
        <ul>
          <li>To sign you in and show your account.</li>
          <li>To publish campaigns, donations and withdrawals.</li>
          <li>To look into reported campaigns.</li>
          <li>To contact you about your account or campaign.</li>
        </ul>
        <p>
          Legal basis: <Placeholder>legal basis for each purpose</Placeholder>.
        </p>
      </LegalSection>

      <LegalSection title="6. Cookies and browser storage">
        <p>
          We set one cookie that keeps you signed in for up to 7 days. The
          wallet connection and your theme choice are also remembered in your
          browser.
        </p>
      </LegalSection>

      <LegalSection title="7. Other services">
        <ul>
          <li>
            <strong>Your wallet provider</strong>, such as MetaMask or Base
            Account, connects your wallet under its own privacy policy.
          </li>
          <li>
            <strong>Alchemy</strong> reports the activity of the contract to us.
          </li>
          <li>
            <strong>Blockchain network providers</strong> receive the requests
            of your wallet and browser.
          </li>
          <li>
            <strong>Hosting, database and image storage:</strong>{" "}
            <Placeholder>providers and countries</Placeholder>.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="8. How long we keep it">
        <p>
          <Placeholder>retention period of account data</Placeholder>
        </p>
      </LegalSection>

      <LegalSection title="9. Your rights">
        <p>
          You can change your profile on the account page. To get a copy of your
          data or have it deleted, write to{" "}
          <Placeholder>contact email</Placeholder>. Data on the blockchain
          cannot be deleted. Further rights:{" "}
          <Placeholder>rights under the applicable law</Placeholder>.
        </p>
      </LegalSection>

      <LegalSection title="10. Changes">
        <p>
          We publish changes to this policy on this page. See also our{" "}
          <Link href="/terms" className="underline">
            Terms of Service
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  )
}

export { PrivacyPage }
