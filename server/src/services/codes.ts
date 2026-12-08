/** Small deterministic PRNG (mulberry32) so seeded demo data is stable between cold starts. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// No 0/O/1/I so codes are easy to type from a phone screen.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeCode(prefix: string, rand: () => number = Math.random): string {
  const pick = (n: number) => Array.from({ length: n }, () => ALPHABET[Math.floor(rand() * ALPHABET.length)]).join('');
  const body = `${pick(4)}${pick(2)}`;
  return `${prefix}-${body.slice(0, 4)}-${body.slice(4)}-${checksum(prefix + body)}`;
}

/** One check character, so a mistyped code is caught before it is looked up. */
export function checksum(s: string): string {
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum = (sum * 31 + s.charCodeAt(i)) % 9973;
  return ALPHABET[sum % ALPHABET.length];
}

export function normaliseCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^([A-Z]{3})(\w{4})(\w{2})(\w)$/, '$1-$2-$3-$4');
}

export function hasValidChecksum(code: string): boolean {
  const m = /^([A-Z]{3})-(\w{4})-(\w{2})-(\w)$/.exec(code);
  if (!m) return false;
  return checksum(m[1] + m[2] + m[3]) === m[4];
}
