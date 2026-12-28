import type { RouteStopResponse } from "@/lib/types/api";

export type NextStop = {
  stop: RouteStopResponse;
  number: number;
};

export function getNextStop(
  stops: RouteStopResponse[],
  passedStopIds: number[],
): NextStop | null {
  const index = stops.findIndex(({ id }) => !passedStopIds.includes(id));
  return index === -1 ? null : { stop: stops[index], number: index + 1 };
}
