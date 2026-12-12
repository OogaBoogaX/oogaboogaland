// Public classroom examples only. Variable-time arithmetic, never for wallet secrets.
// SEC 2 §2.4.1, SEC 1 §4.1.4, BIP340 vector 0, BIP143 Native P2WPKH and BIP341 keyPathSpending.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const p = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
  const n = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  const G = {
    x: 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
    y: 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n
  };
  const mod = (v, m) => (v % m + m) % m;
  const inverse = (v, m) => {
    let a = m, b = mod(v, m), s = 0n, t = 1n;
    while (b) {
      const q = a / b;
      [a, b] = [b, a - q * b];
      [s, t] = [t, s - q * t];
    }
    if (a !== 1n) throw new RangeError("No modular inverse");
    return mod(s, m);
  };
  // null is the point at infinity. The small field and secp256k1 share this group law.
  const slope = (A, B, prime) => {
    if (A.x !== B.x) return mod((B.y - A.y) * inverse(B.x - A.x, prime), prime);
    if ((A.y + B.y) % prime === 0n) return null;
    return mod(3n * A.x * A.x * inverse(2n * A.y, prime), prime);
  };
  const add = (A, B, prime = p) => {
    if (!A) return B;
    if (!B) return A;
    const m = slope(A, B, prime);
    if (m === null) return null;
    const x = mod(m * m - A.x - B.x, prime);
    return { x, y: mod(m * (A.x - x) - A.y, prime) };
  };
  const negate = A => A && { x: A.x, y: mod(-A.y, p) };
  const multiply = (d, A = G) => {
    let sum = null;
    for (let bit = 1n; bit <= d; bit <<= 1n) {
      if (bit & d) sum = add(sum, A);
      A = add(A, A);
    }
    return sum;
  };
  const multiples = (base, prime, count) => {
    const points = [null];
    for (let i = 0; i < count; i++) points.push(add(points[i], base, prime));
    return points;
  };
  const hex = v => v.toString(16).padStart(64, "0");
  const bytes = v => Uint8Array.from(hex(v).match(/../g), pair => parseInt(pair, 16));
  const integer = data => data.reduce((a, b) => (a << 8n) + BigInt(b), 0n);
  const taggedHash = (name, ...parts) => {
    const hash = BL.lifehash.sha256, tag = hash(new TextEncoder().encode(name));
    return hash(new Uint8Array([...tag, ...tag, ...parts.flatMap(v => [...v])]));
  };
  const tagged = (name, ...parts) => taggedHash("BIP0340/" + name, ...parts);
  const challenge = (r, x, message) => integer(tagged("challenge", bytes(r), bytes(x), bytes(message))) % n;
  // The published keys below use the even root. p ≡ 3 (mod 4).
  const lift = x => {
    if (x < 0n || x >= p) return null;
    const c = (x ** 3n + 7n) % p;
    let y = 1n, factor = c;
    for (let e = (p + 1n) / 4n; e; e >>= 1n) {
      if (e & 1n) y = y * factor % p;
      factor = factor * factor % p;
    }
    if (y * y % p !== c) return null;
    return { x, y: y & 1n ? p - y : y };
  };
  const vector = () => {
    // The message and auxiliary randomness are each 32 zero bytes in this vector.
    const d = 3n, P = multiply(d), mask = tagged("aux", bytes(0n));
    const t = bytes(d).map((v, i) => v ^ mask[i]);
    const raw = integer(tagged("nonce", t, bytes(P.x), bytes(0n))) % n;
    const point = multiply(raw), k = point.y & 1n ? n - raw : raw;
    const r = point.x, e = challenge(r, P.x, 0n);
    return { P, k, r, e, s: (k + e * d) % n };
  };
  // Only the fixed public examples below call this. Both keys lift and their
  // signature fields are in range. No inputs from wallets or visitors.
  const check = (x, r, s, message) => {
    const e = challenge(r, x, message);
    const R = add(multiply(s), negate(multiply(e, lift(x))));
    return { x, r, s, message, e, R, valid: !!R && !(R.y & 1n) && R.x === r };
  };
  const schnorr = changed => {
    const x = 0xf9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9n;
    const r = 0xe907831f80848d1069a5371b402410364bdf1c5f8307b0084c55f1ce2dca8215n;
    const s = 0x25f66a4a85ea8b71e482a74f382d2ce5ebeee8fdb2172f477df4900d310536c0n;
    return check(x, r, s, changed ? 1n : 0n);
  };
  // BIP341 wallet-test-vectors.json, keyPathSpending[0], input index 3.
  // Reuse the published epoch, fixed input commitments, spend type and index.
  // Replace sha_outputs with SHA256 of both serialized outputs, no count byte.
  const decode = hex => Uint8Array.from(hex.match(/../g), pair => parseInt(pair, 16));
  const spend = changed => {
    const x = 0xe4d810fd50586274face62b8a807eb9719cef49c04177cc6b76a9a4251d5450en;
    const r = 0xff45f742a876139946a149ab4d9185574b98dc919d2eb6754f8abaa59d18b025n;
    const s = 0x637a3aa043b91817739554f4ed2026cf8022dbd83e351ce1fabc272841d2510an;
    const outputs = decode("00ca9a3b000000001976a91406afd46bcdfd22ef94ac122aa11f241244a37ecc88ac807840cb0000000020ac9a87f5594be208f8532db38cff670c450ed2fea8fcdefcc9a663f78bab962b");
    if (changed) outputs[0]++; // 1,000,000,000 sats, little endian, low byte 00.
    const committed = BL.lifehash.sha256(outputs);
    const data = decode("0001020000000065cd1de3b33bb4ef3a52ad1fffb555c0d82828eb22737036eaeb02a235d82b909c4c3f58a6964a4f5f8f0b642ded0a8a553be7622a719da71d1f5befcefcdee8e0fde6"
      + "23ad0f61ad2bca5ba6a7693f50fce988e17c3780bf2b1e720cfbb38fbdd52e2118959c7221ab5ce9e26c3cd67b22c24f8baa54bac281d8e6b05e400e6c3a957e"
      + "a2e6dab7c1f0dcd297c8d61647fd17d821541ea69c3cc37dcbad7f90d4eb4bc50003000000");
    data.set(committed, 138);
    return { ...check(x, r, s, integer(taggedHash("TapSighash", data))), outputs: integer(committed) };
  };
  // The published signature supplies r = x(R), with the even root specified
  // by BIP340. Compare both affine coordinates, even though the display rounds.
  const balance = changed => {
    const tx = spend(changed), left = multiply(tx.s), right = add(lift(tx.r), multiply(tx.e, lift(tx.x)));
    const equal = !!left && !!right && left.x === right.x && left.y === right.y;
    return { left, right, equal, valid: tx.valid };
  };
  const ecdsa = changed => {
    // Fixed, already decoded DER integers and compressed public key from the BIP143 example.
    const x = 0x5476c2e83188368da1ff3e292e7acafcdb3566bb0ad253f62fc70f07aeee6357n;
    const r = 0x3609e17b84f6a7d30c80bfa610b5b4542f32a8a0d5447a12fb1366d7f01cc44an;
    const s = 0x573a954c4518331561406f90300e8f3358f51928d43c212a8caed02de67eebeen;
    const message = 0xc37af31116d1b27caf68aae9e3ac82f1477929014d5b917657d0eb49478cb670n ^ (changed ? 1n : 0n);
    const w = inverse(s, n), u = message * w % n, v = r * w % n;
    const R = add(multiply(u), multiply(v, lift(x)));
    return { x, r, s, message, u, v, R, valid: !!R && R.x % n === r };
  };
  BL.timechainMath = { p, n, G, mod, slope, multiples, multiply, hex, vector, schnorr, spend, balance, ecdsa };
})();
