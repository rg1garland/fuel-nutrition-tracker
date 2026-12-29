/** Above this text size three rings no longer fit side by side. */
const WRAP_FROM = 1.3;
export const RING_TEXT_MAX = 1.6;

/** How big the Today rings are: they grow with the person's text size, and go two to a row when it is large. */
export function ringLayout(width: number, fontScale: number): { size: number; wrap: boolean } {
  // The screen and card padding on both sides, their borders, and the gaps between rings.
  const room = width - 74;
  const wrap = fontScale > WRAP_FROM;
  const size = Math.min(104 * Math.min(Math.max(fontScale, 1), RING_TEXT_MAX), room / (wrap ? 2 : 3));
  return { size: Math.floor(size), wrap };
}
