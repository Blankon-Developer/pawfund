import { TermsPage } from "@/features/legal"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Terms of Service",
  // Remove once the text is final.
  robots: { index: false },
}

export default function Page() {
  return <TermsPage />
}
