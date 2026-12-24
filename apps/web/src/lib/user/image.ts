/** Keyed by wallet because the image is uploaded before the user row exists. */
export function getProfileImagePrefix(walletAddress: string) {
  return `profiles/${walletAddress}`
}
