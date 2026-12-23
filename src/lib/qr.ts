/*
 * A small QR code maker, for the one code the admin shows: the authenticator
 * app's link. One size only (version 5, error correction L: up to 106
 * characters), so the app needs no extra package and the key is never sent to
 * a website that draws QR codes.
 */

const SIZE = 37;
const DATA = 108;
const CHECK = 26;

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x = x & 128 ? (x << 1) ^ 0x11d : x << 1;
}
const times = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** The Reed-Solomon check bytes: what lets a phone read a code that is partly covered. */
function checkBytes(data: number[]): number[] {
  let gen = [1];
  for (let i = 0; i < CHECK; i++) {
    const next = [...gen, 0];
    gen.forEach((g, j) => (next[j + 1] ^= times(g, EXP[i])));
    gen = next;
  }
  const rest = [...data, ...Array<number>(CHECK).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i];
    if (lead) gen.forEach((g, j) => (rest[i + j] ^= times(g, lead)));
  }
  return rest.slice(data.length);
}

/** Rows of dark (true) and light squares; null when the text doesn't fit. */
export function qrSquares(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > DATA - 2) return null;

  // What it says: "bytes", how many, the bytes, then filler.
  const bits: number[] = [];
  const put = (value: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  put(4, 4);
  put(bytes.length, 8);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, DATA * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let filler = 0xec; data.length < DATA; filler ^= 0xec ^ 0x11) data.push(filler);
  const all = [...data, ...checkBytes(data)];

  const dark = Array.from({ length: SIZE }, () => Array<boolean>(SIZE).fill(false));
  const fixed = Array.from({ length: SIZE }, () => Array<boolean>(SIZE).fill(false));
  const set = (row: number, col: number, on: boolean) => {
    if (row < 0 || col < 0 || row >= SIZE || col >= SIZE) return;
    dark[row][col] = on;
    fixed[row][col] = true;
  };

  // The lines between the corners, the three big corners and the small one.
  for (let i = 0; i < SIZE; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const target = (row: number, col: number, reach: number) => {
    for (let r = -reach; r <= reach; r++) {
      for (let c = -reach; c <= reach; c++) {
        const ring = Math.max(Math.abs(r), Math.abs(c));
        set(row + r, col + c, reach === 4 ? ring !== 2 && ring !== 4 : ring !== 1);
      }
    }
  };
  target(3, 3, 4);
  target(3, SIZE - 4, 4);
  target(SIZE - 4, 3, 4);
  target(SIZE - 7, SIZE - 7, 2);

  // Which kind of code this is (level L, pattern 0), twice.
  const kind = 0b111011111000100;
  const bit = (i: number) => ((kind >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) set(i, 8, bit(i));
  set(7, 8, bit(6));
  set(8, 8, bit(7));
  set(8, 7, bit(8));
  for (let i = 9; i < 15; i++) set(8, 14 - i, bit(i));
  for (let i = 0; i < 8; i++) set(8, SIZE - 1 - i, bit(i));
  for (let i = 8; i < 15; i++) set(SIZE - 15 + i, 8, bit(i));
  set(SIZE - 8, 8, true);

  // The bytes, in pairs of columns from the right, up and down in turn.
  let at = 0;
  let up = true;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let n = 0; n < SIZE; n++) {
      const row = up ? SIZE - 1 - n : n;
      for (const col of [right, right - 1]) {
        if (fixed[row][col]) continue;
        const on = at < all.length * 8 && ((all[at >> 3] >> (7 - (at & 7))) & 1) === 1;
        dark[row][col] = on !== ((row + col) % 2 === 0);
        at++;
      }
    }
    up = !up;
  }
  return dark;
}
