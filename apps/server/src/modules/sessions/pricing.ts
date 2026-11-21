/**
 * Price table used to ESTIMATE what a session cost. It is not a bill: the real price depends on
 * the plan and can change. USD per million tokens, per model family.
 */
export interface ModelPrice {
  input: number;
  output: number;
}

const PRICES: [RegExp, ModelPrice][] = [
  [/fable/i, { input: 8, output: 40 }],
  [/opus/i, { input: 4, output: 20 }],
  [/sonnet/i, { input: 2, output: 10 }],
  [/haiku/i, { input: 0.1, output: 0.5 }],
];

/** Cache reads cost 10% of the input price, cache writes 125%. */
const CACHE_READ_FACTOR = 0.1;
const CACHE_WRITE_FACTOR = 1.25;
const MILLION = 1_000_000;

export interface TokenUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export function priceOf(model: string | null | undefined): ModelPrice | null {
  if (!model) return null;
  return PRICES.find(([pattern]) => pattern.test(model))?.[1] ?? null;
}

/** Estimated cost in USD; 0 for a model that is not in the table. */
export function estimateCostUsd(model: string | null | undefined, usage: TokenUsage): number {
  const price = priceOf(model);
  if (!price) return 0;
  return (
    (usage.input * price.input +
      usage.output * price.output +
      usage.cacheRead * price.input * CACHE_READ_FACTOR +
      usage.cacheWrite * price.input * CACHE_WRITE_FACTOR) /
    MILLION
  );
}
