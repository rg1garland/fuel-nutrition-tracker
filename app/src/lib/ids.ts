let counter = 0;

/** Short unique id. Random plus a counter, so two calls in the same millisecond still differ. */
export function newId(): string {
  counter = (counter + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}${rand}${counter.toString(36)}`;
}
