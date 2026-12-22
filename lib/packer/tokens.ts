/** The only place tokens are estimated. Replace this to use a better method. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
