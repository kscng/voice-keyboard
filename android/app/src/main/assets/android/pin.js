// The parent PIN's rules. `lock` is what is stored: { pin, wrong, until }. Five wrong tries mean a wait, longer each time.
export const START = { pin: null, wrong: 0, until: 0 };
export const waiting = (lock, now) => Math.min(Math.max(0, Math.ceil((lock.until - now) / 1000)), 600);
export function attempt(lock, typed, now) {
  if (waiting(lock, now)) return { open: false, lock };
  if (typed === lock.pin) return { open: true, lock: { ...lock, wrong: 0, until: 0 } };
  const wrong = lock.wrong + 1, round = wrong / 5;
  return { open: false, lock: { ...lock, wrong, until: Number.isInteger(round) ? now + Math.min(600, 30 * 2 ** (round - 1)) * 1000 : 0 } };
}
