import { MSWProvider } from "@/components/provider/msw.provider"
import { ReactQueryProvider } from "@/components/provider/react-query.provider"
import { ThemeProvider } from "@/components/provider/theme.provider"
import {
  WalletModalProvider,
  WalletProvider,
} from "@/components/provider/wallet.provider"
import { Toaster } from "@/shadcn-ui/sonner"
import { headers } from "next/headers"

export default async function RootProvider({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const headersObj = await headers()
  const cookies = headersObj.get("cookie")

  return (
    <MSWProvider>
      <WalletProvider cookies={cookies}>
        <ReactQueryProvider>
          <WalletModalProvider>
            <ThemeProvider>
              {children}
              <Toaster />
            </ThemeProvider>
          </WalletModalProvider>
        </ReactQueryProvider>
      </WalletProvider>
    </MSWProvider>
  )
}
