const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function ordinalSuffix(day: number): string {
  if (day >= 11 && day <= 13) return "th";
  switch (day % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

export function weekdayForDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "long" });
}

// Builds a phrase like "Wednesday, December 16th at 10:30 AM" from an ISO date
// (YYYY-MM-DD) and a time string. The weekday is always computed here, never typed by
// hand in a scenario file, so it can't silently drift from the calendar date.
export function formatOpeningPhrase(isoDate: string, time: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  const weekday = d.toLocaleDateString("en-US", { weekday: "long" });
  const month = d.toLocaleDateString("en-US", { month: "long" });
  const day = d.getDate();
  return `${weekday}, ${month} ${day}${ordinalSuffix(day)} at ${time}`;
}

// Human date without a weekday - for things like date of birth, where nobody states or
// checks a day of the week.
export function formatHumanDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  const month = d.toLocaleDateString("en-US", { month: "long" });
  const day = d.getDate();
  const year = d.getFullYear();
  return `${month} ${day}${ordinalSuffix(day)}, ${year}`;
}

// Looks for a weekday name inside free text (e.g. the clinic's own quote) and returns the
// first one found, if any.
export function extractWeekdayMention(text: string): string | undefined {
  return WEEKDAYS.find((w) => text.includes(w));
}

function toIsoDateString(d: Date): string {
  // Local calendar-date components, not toISOString() (which is UTC) - this codebase treats
  // dates as naive/local throughout (e.g. formatHumanDate parses "T00:00:00" in local time),
  // so staying consistent with that rather than introducing a UTC/local mismatch here.
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Adds `n` business days (Mon-Fri) to a date, skipping weekends entirely - used by the web
// demo's presets (lib/demoScripts.ts) to compute "a few days from today" so an opening date
// is never stale relative to whenever a case is actually created, and never lands on a
// weekend. Resolved fresh on every call - must NOT be cached at module load, since a
// long-lived serverless instance computing "today" once and reusing it is exactly the bug
// this exists to prevent.
export function isoDateNBusinessDaysFromNow(n: number): string {
  const result = new Date();
  let remaining = n;
  while (remaining > 0) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay(); // 0 = Sunday, 6 = Saturday
    if (day !== 0 && day !== 6) remaining--;
  }
  return toIsoDateString(result);
}

export interface WeekdayCheck {
  pass: boolean;
  expected: string;
  found?: string;
}

// Confirms the weekday mentioned in some free text actually matches the calendar date it's
// supposed to be describing - catches the case where a model (or a person) states a date
// and the wrong day of the week for it.
export function checkWeekdayMatchesDate(text: string, isoDate: string): WeekdayCheck {
  const expected = weekdayForDate(isoDate);
  const found = extractWeekdayMention(text);
  return { pass: found === expected, expected, found };
}
