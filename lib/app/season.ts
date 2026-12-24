/** December 1 to January 1, on the person's own clock. */
export const isFestive = (now: Date) => now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() === 1);
