// Token-bucket rate limiting (§16): bound room creation, action spam and guessing
// room codes without rejecting normal play. One SocketLimiter per connected
// socket; one WrongCodeLimiter for the whole server.

export class TokenBucket {
  private tokens: number;
  private last = Date.now();

  constructor(
    private readonly capacity: number,
    private readonly refillPerSec: number,
  ) {
    this.tokens = capacity;
  }

  private refill(): number {
    const now = Date.now();
    this.tokens = Math.min(
      this.capacity,
      this.tokens + ((now - this.last) / 1000) * this.refillPerSec,
    );
    this.last = now;
    return this.tokens;
  }

  isEmpty(): boolean {
    return this.refill() < 1;
  }

  isFull(): boolean {
    return this.refill() >= this.capacity;
  }

  /** Consume one token; false when the bucket is empty (caller -> RATE_LIMITED). */
  take(): boolean {
    if (this.isEmpty()) return false;
    this.tokens -= 1;
    return true;
  }
}

export class SocketLimiter {
  /** Room creation: small burst, slow refill (prevents room flooding). */
  readonly create = new TokenBucket(3, 0.3);
  /** Gameplay actions (bid/play/resolve): only catches pathological floods —
   *  far above any human or fast scripted pace, so legit play never trips it. */
  readonly action = new TokenBucket(120, 100);
}

/**
 * Limits guessing room codes: 10 wrong codes, then one more every 6 seconds.
 * Counted per network address, because a new connection is free. Only wrong codes
 * count, so a group behind one Wi-Fi can all join; mistyping costs a short wait.
 */
export class WrongCodeLimiter {
  private readonly buckets = new Map<string, TokenBucket>();

  isBlocked(address: string): boolean {
    return this.buckets.get(address)?.isEmpty() ?? false;
  }

  countWrongCode(address: string): void {
    if (this.buckets.size >= 1000) {
      for (const [key, b] of this.buckets) if (b.isFull()) this.buckets.delete(key);
    }
    let bucket = this.buckets.get(address);
    if (!bucket) this.buckets.set(address, (bucket = new TokenBucket(10, 1 / 6)));
    bucket.take();
  }
}

/** The player's own address. Behind Render's proxy the socket only shows the
 *  proxy, so use the header it adds. Good enough for a speed limit, not for
 *  anything that needs proof. */
export function clientAddress(handshake: {
  headers: Record<string, string | string[] | undefined>;
  address: string;
}): string {
  const header = handshake.headers['cf-connecting-ip'] ?? handshake.headers['x-forwarded-for'];
  const first = (Array.isArray(header) ? header[0] : header)?.split(',')[0]?.trim();
  return first?.slice(0, 64) || handshake.address;
}
