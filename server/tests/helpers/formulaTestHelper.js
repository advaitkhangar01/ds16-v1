// Deterministic seeded PRNG & property-based test runner for DS16 formula validation

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randBetween(rng, min, max, decimals = 2) {
  const val = min + rng() * (max - min);
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

/**
 * Runs a deterministic property-based check for `iterations` generated cases.
 * On failure, throws an Error with the exact seed, iteration index, and generated input.
 */
function forAll(seed, iterations, generatorFn, propertyFn) {
  const rng = mulberry32(seed);
  for (let i = 0; i < iterations; i++) {
    const sample = generatorFn(rng, i);
    try {
      propertyFn(sample, i);
    } catch (err) {
      err.message = `[Property Failure | seed=${seed}, iteration=${i}, sample=${JSON.stringify(sample)}] ${err.message}`;
      throw err;
    }
  }
}

module.exports = {
  mulberry32,
  randBetween,
  randInt,
  pick,
  forAll
};
