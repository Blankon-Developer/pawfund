import { campaignsHandlers } from "./campaigns"
import { supporterHandlers } from "./supporter"

export const handlers = [...campaignsHandlers, ...supporterHandlers]
