const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

export function clockTime(at: number): string {
  const time = new Date(at);
  return `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;
}

function calendarDaysBetween(earlier: number, later: number): number {
  const start = new Date(earlier).setHours(0, 0, 0, 0);
  const end = new Date(later).setHours(0, 0, 0, 0);
  // Rounded, because a day is 23 or 25 hours long when the clocks change.
  return Math.round((end - start) / DAY);
}

/** "Today, 08:30", "Yesterday", "3 days ago" or "12 Dec 2026". */
export function shortTime(at: number, now: number): string {
  const days = calendarDaysBetween(at, now);
  if (days <= 0) return `Today, ${clockTime(at)}`;
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(at);
}

/** How long ago, for something from today: "12 min ago", "2 hours ago". Earlier days are as in shortTime. */
export function timeAgo(at: number, now: number): string {
  if (calendarDaysBetween(at, now) > 0) return shortTime(at, now);
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
}

/** Like shortTime, always with the clock time. */
export function fullTime(at: number, now: number): string {
  const text = shortTime(at, now);
  return text.startsWith('Today') ? text : `${text}, ${clockTime(at)}`;
}

/** Whole hours left, or minutes in the last hour. Rounded down, so nothing looks longer than it is. */
export function timeLeft(until: number, now: number): string {
  const left = Math.max(0, until - now);
  if (left >= HOUR) {
    const hours = Math.floor(left / HOUR);
    return hours === 1 ? '1 hour' : `${hours} hours`;
  }
  const minutes = Math.floor(left / 60_000);
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

export function daysLeft(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / DAY));
}
