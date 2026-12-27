"use client"

import { useGetAuthMe } from "@/features/auth"
import { useWalletModal } from "@/hooks/wallet-modal"
import { signOut } from "@/lib/siwe-config"
import { useSiweSessionStore } from "@/stores/siwe-session.store"
import {
  ArrowRightIcon,
  HandHeartIcon,
  LogOutIcon,
  MegaphoneIcon,
  PlusIcon,
  UserIcon,
  WalletIcon,
} from "lucide-react"
import { Button } from "./shadcn-ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "./shadcn-ui/popover"
import { Separator } from "./shadcn-ui/separator"
import { Text } from "./typography"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Route } from "next"
import { useState } from "react"
import { useDisconnect } from "wagmi"
import { usePathname } from "next/navigation"

type MenuPopoverProps = {
  trigger?: React.ReactElement
  asChildTrigger?: boolean
} & React.ComponentProps<typeof Popover>

export function MenuPopover({
  trigger,
  asChildTrigger,
  ...props
}: MenuPopoverProps) {
  const session = useSiweSessionStore((state) => state.session)
  const { data: authMe } = useGetAuthMe()
  const activeUser = authMe ?? session?.user
  const [open, setOpen] = useState<boolean | undefined>(props.open)

  return (
    <Popover open={open} onOpenChange={setOpen} {...props}>
      {trigger && (
        <PopoverTrigger asChild={asChildTrigger}>{trigger}</PopoverTrigger>
      )}
      <PopoverContent align="end" className="px-2 py-2.5">
        {activeUser?.role?.toLowerCase() === "fundraiser" && (
          <FundraiserMenuContent onNavigate={() => setOpen(false)} />
        )}
        {activeUser?.role?.toLowerCase() === "supporter" && (
          <SupporterMenuContent onNavigate={() => setOpen(false)} />
        )}
        {activeUser?.isNotRegistered && <UnregisteredMenuContent />}
      </PopoverContent>
    </Popover>
  )
}

function MyWalletButton() {
  const { open } = useWalletModal()
  return (
    <Button
      onClick={() => open()}
      variant="ghost"
      className="w-full justify-start"
    >
      <WalletIcon />
      My Wallet
    </Button>
  )
}

function LogoutButton() {
  const { connectors, disconnectAsync } = useDisconnect()
  const handleLogout = async () => {
    // The session can outlive the connection, such as while the wallet is locked.
    void signOut()
    // One wallet can be connected twice: by its own name and as browser wallet.
    for (const connector of connectors) {
      await disconnectAsync({ connector }).catch(console.error)
    }
  }
  return (
    <Button
      onClick={handleLogout}
      variant="ghost"
      className="w-full justify-start text-destructive hover:text-destructive/80"
    >
      <LogOutIcon />
      Logout
    </Button>
  )
}

function FundraiserMenuContent({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter()
  const navigate = (href: Route) => {
    onNavigate?.()
    router.push(href)
  }

  return (
    <div className="flex flex-col gap-1">
      <Button variant={"outline"} onClick={() => navigate("/create-campaign")}>
        <PlusIcon />
        Create Campaign
      </Button>
      <Button
        onClick={() => navigate("/account")}
        variant="ghost"
        className="w-full justify-start"
      >
        <UserIcon />
        Account
      </Button>
      <MyWalletButton />
      <Button
        onClick={() => navigate("/my-campaigns")}
        variant="ghost"
        className="w-full justify-start"
      >
        <MegaphoneIcon />
        My Campaigns
      </Button>
      <Separator className="bg-muted" />
      <LogoutButton />
    </div>
  )
}

function SupporterMenuContent({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter()
  const navigate = (href: Route) => {
    onNavigate?.()
    router.push(href)
  }
  return (
    <div className="flex flex-col gap-1">
      <Button
        onClick={() => navigate("/account")}
        variant="ghost"
        className="w-full justify-start"
      >
        <UserIcon />
        Account
      </Button>
      <MyWalletButton />
      <Button
        onClick={() => navigate("/my-donations")}
        variant="ghost"
        className="w-full justify-start"
      >
        <HandHeartIcon />
        My Donations
      </Button>
      <Separator className="bg-muted" />
      <LogoutButton />
    </div>
  )
}

function UnregisteredMenuContent() {
  const pathname = usePathname()
  return (
    <div className="flex flex-col gap-1">
      <Text variant={"label"} className="mt-2 mb-1 ml-2 text-muted-foreground">
        You are not registered yet.
      </Text>
      <Button asChild variant={"secondary"} className="w-full justify-start">
        <Link href={`/register?redirect=${pathname}`}>
          <UserIcon strokeWidth={2.5} />
          Register
          <ArrowRightIcon className="ml-auto" />
        </Link>
      </Button>
      <MyWalletButton />
      <Separator className="bg-muted" />
      <LogoutButton />
    </div>
  )
}
