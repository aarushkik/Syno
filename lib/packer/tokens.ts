/**
 * The only place tokens are estimated. Replace this to use a better method.
 * English and other Latin text is about four characters for one token. Other alphabets, like Russian or Arabic, are about two.
 * Chinese, Japanese, and Korean are about one. Every AI counts a little differently, so these are rough guesses.
 */
export function estimateTokens(text: string): number {
  let halves = 0;
  let wholes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x370) continue;
    if (c < 0x1e00) halves++;
    // From here up to 0x2e80 it is more Latin letters, curly quotes, dashes, and signs. An emoji is two characters, so it counts as two.
    else if (c >= 0x2e80) wholes++;
  }
  return Math.ceil((text.length - halves - wholes) / 4 + halves / 2 + wholes);
}
