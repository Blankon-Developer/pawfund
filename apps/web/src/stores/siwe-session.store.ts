import { AuthMeData } from "@/features/auth"
import { create } from "zustand"

type SIWESessionExtended = Pick<AuthMeData, "address" | "chainId"> & {
  user?: Omit<AuthMeData, "address" | "chainId">
}

type SIWESessionStoreType = {
  session: SIWESessionExtended | null
  addSession: (session: SIWESessionExtended) => void
  getSession: () => SIWESessionExtended | null
  removeSession: () => void
}

const useSiweSessionStore = create<SIWESessionStoreType>()((set, get) => ({
  session: null,
  addSession: (session: SIWESessionExtended) => {
    set({ session })
  },
  getSession: () => {
    return get().session
  },
  removeSession: () => {
    set({ session: null })
  },
}))

export { useSiweSessionStore, type SIWESessionExtended }
