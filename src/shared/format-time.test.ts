import { describe, expect, it } from 'vitest';
import { daysLeft, fullTime, shortTime, timeAgo, timeLeft } from './format-time';

const at = (day: number, hours: number, minutes = 0) => new Date(2026, 11, day, hours, minutes).getTime();
const now = at(28, 12);

describe('times on screen', () => {
  it('go by calendar day, not by hours passed', () => {
    expect(shortTime(at(28, 0, 5), now)).toBe('Today, 00:05');
    expect(shortTime(at(27, 23, 59), now)).toBe('Yesterday');
    expect(shortTime(at(25, 15), now)).toBe('3 days ago');
    expect(shortTime(new Date(2026, 9, 3).getTime(), now)).toBe('3 Oct 2026');
    expect(fullTime(at(27, 9, 2), now)).toBe('Yesterday, 09:02');
  });

  it('count minutes and hours today only', () => {
    expect(timeAgo(now - 59_000, now)).toBe('Just now');
    expect(timeAgo(now + 60_000, now)).toBe('Just now');
    expect(timeAgo(at(28, 11, 48), now)).toBe('12 min ago');
    expect(timeAgo(at(28, 11), now)).toBe('1 hour ago');
    expect(timeAgo(at(28, 0, 5), now)).toBe('11 hours ago');
    expect(timeAgo(at(27, 23, 59), now)).toBe('Yesterday');
  });

  it('never show more time left than there is', () => {
    expect(timeLeft(at(29, 11, 59), now)).toBe('23 hours');
    expect(timeLeft(at(28, 13), now)).toBe('1 hour');
    expect(timeLeft(at(28, 12, 59), now)).toBe('59 minutes');
    expect(timeLeft(at(28, 11), now)).toBe('0 minutes');
    expect(daysLeft(at(29, 11), now)).toBe(1);
    expect(daysLeft(at(28, 11), now)).toBe(0);
  });
});
