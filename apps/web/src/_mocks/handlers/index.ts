import { campaignsHandlers } from "./campaigns"
import { fundraiserHandlers } from "./fundraiser"
import { supporterHandlers } from "./supporter"

export const handlers = [
  ...campaignsHandlers,
  ...fundraiserHandlers,
  ...supporterHandlers,
]
