const collator = new Intl.Collator('zh-CN', { numeric: true });

// Drivers often return NUMERIC, DECIMAL and BIGINT as strings. Compare their
// exact significant digits, preserving differences below Number precision.
function decimal(text: string) {
  const match = /^([+-]?)(\d+(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match) return;
  const [, sign, mantissa, exponent = '0'] = match;
  const [integer, fraction = ''] = mantissa.split('.');
  const digits = (integer + fraction).replace(/^0+/, '');
  if (!digits) return { sign: 0, power: 0, digits: '' };
  const power = digits.length - fraction.length + Number(exponent);
  if (!Number.isSafeInteger(power)) return;
  return { sign: sign === '-' ? -1 : 1, power, digits };
}

export function compareResultText(left: string, right: string) {
  const a = decimal(left), b = decimal(right);
  if (!a && !b) return collator.compare(left, right);
  if (!a || !b) return a ? -1 : 1;
  if (a.sign !== b.sign) return a.sign - b.sign;
  if (a.power !== b.power) return a.sign * (a.power - b.power);
  const x = a.digits.padEnd(b.digits.length, '0'), y = b.digits.padEnd(a.digits.length, '0');
  return x === y ? 0 : x < y ? -a.sign : a.sign;
}
