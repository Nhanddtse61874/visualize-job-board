/** Source of the current time. Demo mode freezes it at the moment the design depicts. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

/** Friday 20/11/2026 10:15 local time: "Bây giờ 10:15" in design/prototype/Main.dc.html. */
export const DEMO_NOW = new Date(2026, 10, 20, 10, 15, 0);

export function fixedClock(at: Date): Clock {
  return { now: () => new Date(at) };
}
