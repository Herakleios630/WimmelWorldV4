const { generate, analyze } = require('./continent.js');

function hash(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

let fail = 0;
function check(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) fail++;
}

for (const res of [512, 1024]) {
  const a = generate(7, res);
  const b = generate(7, res);
  const s = analyze(a.mask, res);
  check(hash(a.mask) === hash(b.mask), `determinismus ${res}`, `hash=${hash(a.mask)}`);
  check(s.landFraction > 0.38 && s.landFraction < 0.43, `landanteil ${res}`,
    `${(s.landFraction * 100).toFixed(1)} %`);
  check(s.largestShare > 0.995, `kontur zusammenhaengend ${res}`,
    `groesste=${(s.largestShare * 100).toFixed(1)} %`);
  check(s.borderLand === 0, `kueste mit seerand ${res}`, `randland=${s.borderLand}`);
}

const shares = [];
const fractions = [];
for (let seed = 1; seed <= 10; seed++) {
  const out = generate(seed, 512);
  const s = analyze(out.mask, 512);
  shares.push(s.largestShare);
  fractions.push(s.landFraction);
  check(s.largestShare > 0.995, `kontur seed ${seed}`,
    `groesste=${(s.largestShare * 100).toFixed(1)} %`);
  check(s.landFraction > 0.38 && s.landFraction < 0.43, `landanteil seed ${seed}`,
    `${(s.landFraction * 100).toFixed(1)} %`);
  check(s.borderLand === 0, `seerand seed ${seed}`, `randland=${s.borderLand}`);
}
check(Math.min(...shares) > 0.995, 'kontur alle seeds',
  `min=${(Math.min(...shares) * 100).toFixed(1)} %`);
check(Math.min(...fractions) > 0.38 && Math.max(...fractions) < 0.43,
  'landanteil alle seeds',
  `${(Math.min(...fractions) * 100).toFixed(1)}-${(Math.max(...fractions) * 100).toFixed(1)} %`);

const s7 = generate(7, 512).mask;
const s8 = generate(8, 512).mask;
let diff = 0;
for (let i = 0; i < s7.length; i++) if (s7[i] !== s8[i]) diff++;
check(hash(s7) !== hash(s8) && diff / s7.length > 0.15, 'seed-varianten',
  `${((diff / s7.length) * 100).toFixed(1)} % anders`);

console.log(fail === 0 ? 'STEP1_OK' : 'STEP1_FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);
