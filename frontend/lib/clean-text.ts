const BREAKS_AND_TABS = /[\t\n\v\f\r\u0085]+/g;
const WINDOWS_BREAK = /\r\n?/g;
const DISALLOWED = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;
const DISALLOWED_IN_MULTILINE =
  /(?![\t\n])[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;

export function cleanLine(text: string): string {
  return text.replace(BREAKS_AND_TABS, " ").replace(DISALLOWED, "").trim();
}

export function cleanText(text: string): string {
  return text
    .replace(WINDOWS_BREAK, "\n")
    .replace(DISALLOWED_IN_MULTILINE, "")
    .trim();
}
