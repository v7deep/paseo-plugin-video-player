// A remux can move packet boundaries. Content-defined cuts let identical runs
// resynchronize after container headers, interleaving and non-contiguous seeks.
// These 32-bit keys only suggest matches. Check SHA-256 before using any of them.
export const DOWNLOAD_SIZE = 2 * 1024 * 1024;
export const MAX_KEYS = 65536;
const gear = Uint32Array.from({ length: 256 }, (_, i) => {
  const n = Math.imul(i + 1, 0x9e3779b1);
  return Math.imul(n ^ (n >>> 16), 0x85ebca6b);
});

export function splitBlocks(
  bytes: Uint8Array,
  visit: (key: number, start: number, end: number) => void,
) {
  let start = 0;
  let rolling = 0;
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    rolling = (rolling << 1) + gear[b];
    hash = Math.imul(hash ^ b, 16777619);
    const length = i + 1 - start;
    if (length < 128 || (length < 4096 && (rolling & 0x7fc00000) !== 0)) continue;
    visit(hash >>> 0, start, i + 1);
    start = i + 1;
    hash = 2166136261;
  }
  // Short tails pass through as literal bytes at the next transport boundary.
}
