import { assertCredentialRef } from "./credentials.ts";

export interface GatewayQuota {
  limit: number;
  inFlight: number;
  available: number;
}

export class GatewayLeaseBusy extends Error {
  readonly normalized = {
    errorClass: "RATE_LIMITED" as const,
    httpStatus: 429,
    retryable: true,
    detail: "Local gateway concurrency quota exhausted",
  };
  constructor() {
    super("GATEWAY_LEASE_BUSY");
  }
}

/** Process-local reservations; submitted jobs require the host's durable job leases. */
export class GatewayLeasePool {
  readonly #active = new Map<string, number>();
  #limit = 4;
  #accountLimit = 1;

  configure(limit: number, accountLimit: number): void {
    if (
      ![limit, accountLimit].every(
        (value) => Number.isInteger(value) && value >= 1 && value <= 4,
      )
    )
      throw new Error("GATEWAY_CONCURRENCY_INVALID");
    this.#limit = limit;
    this.#accountLimit = accountLimit;
  }

  quota(credentialRef?: string): GatewayQuota {
    const limit = credentialRef ? this.#accountLimit : this.#limit;
    const inFlight = credentialRef
      ? (this.#active.get(credentialRef) ?? 0)
      : [...this.#active.values()].reduce((sum, count) => sum + count, 0);
    return { limit, inFlight, available: Math.max(0, limit - inFlight) };
  }

  available(ref: string): boolean {
    return this.quota().available > 0 && this.quota(ref).available > 0;
  }

  acquire(ref: string): () => void {
    assertCredentialRef(ref);
    if (!this.available(ref)) throw new GatewayLeaseBusy();
    this.#active.set(ref, (this.#active.get(ref) ?? 0) + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const remaining = (this.#active.get(ref) ?? 1) - 1;
      if (remaining) this.#active.set(ref, remaining);
      else this.#active.delete(ref);
    };
  }
}
