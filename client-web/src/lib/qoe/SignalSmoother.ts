/**
 * Exponentially-weighted moving average smoothing.
 *
 * smoothed = alpha * current + (1 - alpha) * previous
 *
 * A fresh EwmaSmoother has no previous value, so its first `next()` call
 * seeds the smoothed value directly from the input (alpha=1 for that single
 * call only) rather than blending against 0, which would bias every metric
 * toward zero on startup.
 */
export class EwmaSmoother {
  private readonly alpha: number;
  private value: number | null = null;

  constructor(alpha: number) {
    if (alpha <= 0 || alpha > 1) {
      throw new Error(`EwmaSmoother alpha must be in (0, 1], got ${alpha}`);
    }
    this.alpha = alpha;
  }

  /** Feed one new raw sample, return the updated smoothed value. */
  next(current: number): number {
    if (this.value === null) {
      this.value = current;
    } else {
      this.value = this.alpha * current + (1 - this.alpha) * this.value;
    }
    return this.value;
  }

  get current(): number | null {
    return this.value;
  }

  reset(seed: number | null = null): void {
    this.value = seed;
  }
}

/** Convenience: smooth several independent named signals together, each
 * with its own EwmaSmoother instance, sharing one alpha. */
export class MultiSignalSmoother<TKeys extends string> {
  private readonly smoothers: Record<TKeys, EwmaSmoother>;

  constructor(keys: readonly TKeys[], alpha: number) {
    this.smoothers = Object.fromEntries(keys.map((k) => [k, new EwmaSmoother(alpha)])) as Record<
      TKeys,
      EwmaSmoother
    >;
  }

  next(sample: Record<TKeys, number>): Record<TKeys, number> {
    const out = {} as Record<TKeys, number>;
    for (const key of Object.keys(this.smoothers) as TKeys[]) {
      out[key] = this.smoothers[key].next(sample[key]);
    }
    return out;
  }

  reset(): void {
    for (const key of Object.keys(this.smoothers) as TKeys[]) {
      this.smoothers[key].reset();
    }
  }
}
