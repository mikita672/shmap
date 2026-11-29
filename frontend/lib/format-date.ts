const monthYearFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
});

const dayMonthYearFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatMonthYear(isoDate: string) {
  return monthYearFormat.format(new Date(isoDate));
}

export function formatDayMonthYear(isoDate: string) {
  return dayMonthYearFormat.format(new Date(isoDate));
}
