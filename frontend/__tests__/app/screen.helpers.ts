/**
 * Small helpers shared by the area's screen tests.
 */

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, (char) => `\\${char}`);
}

/**
 * Matches an accessible name that ends with the label. Buttons that show an icon before
 * their label include the icon's glyph (a private-use character) in their accessible name.
 */
export function endsWith(label: string): RegExp {
  return new RegExp(`${escapeRegExp(label)}$`);
}

/** Matches an accessible name that contains the label, e.g. between two icons. */
export function including(label: string): RegExp {
  return new RegExp(escapeRegExp(label));
}

/** A promise with its resolve / reject functions, to hold a request in flight. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
