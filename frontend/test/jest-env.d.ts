// TypeScript 6 no longer adds every @types/* package to the program by default.
// Make the Jest globals (describe, it, expect, jest) known to test files.
/// <reference types="jest" />

// Matchers registered at runtime by expo-router/testing-library (see test/router.ts),
// which ships no type declarations for them.
declare namespace jest {
  interface Matchers<R> {
    toHavePathname(pathname: string): R;
    toHavePathnameWithParams(pathnameWithParams: string): R;
    toHaveSegments(segments: string[]): R;
    toHaveSearchParams(params: Record<string, string | string[]>): R;
    toHaveRouterState(state: unknown): R;
  }
}
