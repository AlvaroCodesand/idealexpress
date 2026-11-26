/**
 * Límite de intentos fallidos de login. Vive en memoria del proceso: alcanza para
 * frenar adivinar PINs desde un mismo origen (la app corre en un solo contenedor).
 */
export class AttemptLimiter {
  private readonly failures = new Map<string, { count: number; first: number; lockedUntil: number }>();

  constructor(
    private readonly maxAttempts = 5,
    private readonly windowMs = 15 * 60 * 1000,
    private readonly now: () => number = Date.now
  ) {}

  /** ¿Está bloqueada esta clave? Devuelve los segundos que faltan. */
  check(key: string): { blocked: boolean; retryAfterSec: number } {
    this.sweep();
    const entry = this.failures.get(key);
    if (entry && entry.lockedUntil > this.now()) {
      return { blocked: true, retryAfterSec: Math.ceil((entry.lockedUntil - this.now()) / 1000) };
    }
    return { blocked: false, retryAfterSec: 0 };
  }

  /** Registra un intento fallido. Al llegar al máximo, bloquea durante la ventana. */
  fail(key: string): void {
    const t = this.now();
    const entry = this.failures.get(key);
    if (!entry || t - entry.first > this.windowMs) {
      this.failures.set(key, { count: 1, first: t, lockedUntil: 0 });
      if (this.maxAttempts <= 1) this.failures.get(key)!.lockedUntil = t + this.windowMs;
      return;
    }
    entry.count += 1;
    if (entry.count >= this.maxAttempts) entry.lockedUntil = t + this.windowMs;
  }

  reset(key: string): void {
    this.failures.delete(key);
  }

  private sweep(): void {
    const t = this.now();
    for (const [key, e] of this.failures) {
      if (e.lockedUntil <= t && t - e.first > this.windowMs) this.failures.delete(key);
    }
  }
}

const globalForLimiter = globalThis as unknown as { idealLoginLimiter?: AttemptLimiter };

export function getLoginLimiter(): AttemptLimiter {
  return (globalForLimiter.idealLoginLimiter ??= new AttemptLimiter());
}
