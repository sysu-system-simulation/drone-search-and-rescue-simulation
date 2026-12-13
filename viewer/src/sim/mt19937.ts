/**
 * MATLAB-compatible Mersenne Twister stream.
 *
 * Reproduces MATLAB's `rng(seed, 'twister')` draws bit-for-bit, so the web
 * model generates the same maps, targets and missions as the frozen SE5207
 * MATLAB code:
 *   rand()        -> genrand_res53 (53-bit double in (0,1))
 *   randi([a b])  -> a + floor(rand() * (b - a + 1))
 * MATLAB maps seed 0 to the reference seed 5489.
 */
export class MatlabTwister {
  private readonly mt = new Uint32Array(624);
  private mti = 625;

  constructor(seed: number) {
    this.seed(seed);
  }

  /** Equivalent of rng(seed, 'twister'). */
  seed(seed: number): void {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
      throw new Error('Seed must be a whole number between 0 and 4294967295.');
    }
    const s = seed === 0 ? 5489 : seed;
    const mt = this.mt;
    mt[0] = s >>> 0;
    for (let i = 1; i < 624; i++) {
      const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      // 1812433253 * prev + i, kept to 32 bits without losing precision
      mt[i] = ((((prev & 0xffff0000) >>> 16) * 1812433253) << 16) + (prev & 0x0000ffff) * 1812433253 + i;
    }
    this.mti = 624;
  }

  private nextUint32(): number {
    const mt = this.mt;
    if (this.mti >= 624) {
      for (let k = 0; k < 624; k++) {
        const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff);
        mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      this.mti = 0;
    }
    let y = mt[this.mti++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }

  /** MATLAB rand(). */
  rand(): number {
    const a = this.nextUint32() >>> 5;
    const b = this.nextUint32() >>> 6;
    return (a * 67108864 + b) / 9007199254740992;
  }

  /** MATLAB randi([lo hi]). */
  randi(lo: number, hi: number): number {
    return lo + Math.floor(this.rand() * (hi - lo + 1));
  }
}
