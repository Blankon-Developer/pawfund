"use client"

import { USDCIcon } from "@/assets/icons/usdc"
import { USDC_ADDRESS } from "@/constants/tokens"
import { useGetAuthMe } from "@/features/auth"
import { useErc20TokenBalance } from "@/hooks/erc20-token-balance"
import { useWalletModal } from "@/hooks/wallet-modal"
import { cn } from "@/utils"
import { maskAddress } from "@/utils/mask-address"
import type { Address } from "viem"
import { useAccount } from "wagmi"
import { MenuPopover } from "./menu-popover"
import { Button } from "./shadcn-ui/button"
import { Skeleton } from "./shadcn-ui/skeleton"

export function LoginButton({ className }: { className?: string }) {
  const { open, needsSignIn } = useWalletModal()
  const { address: walletAddress } = useAccount()
  const { data: user } = useGetAuthMe()
  // A locked wallet is not connected, but its owner is still signed in.
  const address = walletAddress ?? (user?.address as Address | undefined)

  const { data: balanceData, isLoading: isBalanceLoading } =
    useErc20TokenBalance({
      balanceOf: address as Address,
      tokenAddress: USDC_ADDRESS,
    })

  if (address && !needsSignIn) {
    return (
      <MenuPopover
        trigger={
          <Button
            variant={"secondary"}
            className={cn("bg-gray-200 px-1.5 dark:bg-secondary", className)}
          >
            {isBalanceLoading ? (
              <Skeleton className="hidden h-3 w-16 bg-gray-100 sm:block dark:bg-neutral-900/90" />
            ) : (
              <div className="ml-0.5 hidden items-center gap-1 sm:flex">
                <USDCIcon
                  variant="fill-cliped"
                  className="mr-0.5 size-4 text-gray-700 dark:text-neutral-300"
                />
                <span className="">{balanceData?.formatedBalance}</span>
                <span className="text-muted-foreground">
                  {balanceData?.symbol}
                </span>
              </div>
            )}

            <span className="rounded-full p-1 px-2 shadow-xs sm:bg-gray-100 sm:ring-1 sm:ring-background dark:sm:bg-neutral-900/90 dark:sm:ring-background/70">
              {maskAddress(address).toUpperCase()}
            </span>
          </Button>
        }
        asChildTrigger
      />
    )
  }

  return (
    <Button
      variant={"secondary"}
      onClick={() => open()}
      className={cn("", className)}
    >
      {needsSignIn ? "Sign In" : "Connect Wallet"}
    </Button>
  )
}
