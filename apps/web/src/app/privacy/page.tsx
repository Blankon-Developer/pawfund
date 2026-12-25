import { PrivacyPage } from "@/features/legal"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Privacy Policy",
  // Remove once the text is final.
  robots: { index: false },
}

export default function Page() {
  return <PrivacyPage />
}
