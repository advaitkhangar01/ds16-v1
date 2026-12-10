// server/services/calcEngine/decimal.js
// Exact decimal arithmetic for DS16 calculation engine.
// Never uses JavaScript Number floating-point arithmetic for money or area.

const Decimal = require('decimal.js');

// Configure high internal precision and ROUND_HALF_UP globally on a dedicated constructor
const ExactDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
  toExpNeg: -18,
  toExpPos: 24
});

function D(val) {
  if (val instanceof ExactDecimal) return val;
  if (val === null || val === undefined || val === '') {
    throw new Error(`Invalid decimal input: ${val}`);
  }
  const str = typeof val === 'string' ? val.trim() : String(val);
  return new ExactDecimal(str);
}

function D0(val) {
  if (val === null || val === undefined || val === '') return new ExactDecimal(0);
  const str = typeof val === 'string' ? val.trim() : String(val);
  if (str === '' || str === 'null' || str === 'undefined') return new ExactDecimal(0);
  const d = new ExactDecimal(str);
  if (!d.isFinite()) return new ExactDecimal(0);
  return d;
}

function isDecimalInput(val) {
  if (val === null || val === undefined || val === '') return false;
  try {
    const d = D(val);
    return d.isFinite();
  } catch (_) {
    return false;
  }
}

function add(a, b) {
  return D0(a).plus(D0(b));
}

function sub(a, b) {
  return D0(a).minus(D0(b));
}

function mul(a, b) {
  return D0(a).times(D0(b));
}

function div(a, b) {
  const denom = D(b);
  if (denom.isZero()) {
    throw new Error('Division by zero in exact decimal arithmetic');
  }
  return D0(a).dividedBy(denom);
}

function min(...vals) {
  if (vals.length === 0) throw new Error('min() requires at least one argument');
  return ExactDecimal.min(...vals.map(D0));
}

function max(...vals) {
  if (vals.length === 0) throw new Error('max() requires at least one argument');
  return ExactDecimal.max(...vals.map(D0));
}

function sum(arr) {
  return (arr || []).reduce((acc, v) => acc.plus(D0(v)), new ExactDecimal(0));
}

function abs(val) {
  return D0(val).abs();
}

/**
 * Round half-up to `dp` decimal places.
 * Returns an ExactDecimal (never a JS float).
 */
function roundHalfUp(val, dp = 2) {
  return D0(val).toDecimalPlaces(dp, ExactDecimal.ROUND_HALF_UP);
}

function roundMoney(val, dp = 2) {
  return roundHalfUp(val, dp);
}

function roundArea(val, dp = 6) {
  return roundHalfUp(val, dp);
}

function toFixedStr(val, dp = 2) {
  return roundHalfUp(val, dp).toFixed(dp);
}

function toExactStr(val) {
  return D0(val).toString();
}

module.exports = {
  ExactDecimal,
  D,
  D0,
  isDecimalInput,
  add,
  sub,
  mul,
  div,
  min,
  max,
  sum,
  abs,
  roundHalfUp,
  roundMoney,
  roundArea,
  toFixedStr,
  toExactStr
};
