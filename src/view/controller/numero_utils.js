'use strict';

function parseNumeroFlexible(value) {
  if (value === undefined || value === null) return NaN;
  let s = String(value).trim();
  if (!s) return NaN;

  // Conserva la notación científica cuando el valor ya es inequívoco (7.0.1).
  // Es frecuente en exportaciones técnicas y no debe confundirse con texto.
  if (/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(s)) {
    return Number(s.replace(',', '.'));
  }

  s = s
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, '')
    .replace(/[^\d.,+-]/g, '');

  if (!s || s === '-' || s === '+') return NaN;

  const sign = s.startsWith('-') ? '-' : '';
  s = s.replace(/^[+-]/, '');

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');

  if (lastComma >= 0 && lastDot >= 0) {
    const decimalSep = lastComma > lastDot ? ',' : '.';
    const decimalIdx = decimalSep === ',' ? lastComma : lastDot;
    const entero = s.slice(0, decimalIdx).replace(/[.,]/g, '');
    const decimal = s.slice(decimalIdx + 1).replace(/[.,]/g, '');
    return Number(`${sign}${entero || '0'}.${decimal}`);
  }

  if (lastComma >= 0) {
    const parts = s.split(',');
    if (parts.length > 2) {
      return Number(sign + parts.join(''));
    }
    return Number(sign + s.replace(',', '.'));
  }

  if (lastDot >= 0) {
    const parts = s.split('.');
    if (parts.length > 2) {
      return Number(sign + parts.join(''));
    }
    return Number(sign + s);
  }

  return Number(sign + s);
}

// Para captura manual (7.0.1 del 1-dic-2026): conserva un signo inicial y un
// único separador decimal. No se usa al importar archivos ni al pegar, donde sí
// se admiten separadores de miles (ver src/js/pegado.js).
function normalizarEntradaDecimal(value) {
  const text = String(value == null ? '' : value);
  let result = '';
  let hasSign = false;
  let hasDecimalSeparator = false;

  for (const char of text) {
    if (/\d/.test(char)) {
      result += char;
      continue;
    }
    if ((char === '-' || char === '+') && !hasSign && !result) {
      result += char;
      hasSign = true;
      continue;
    }
    if ((char === '.' || char === ',') && !hasDecimalSeparator) {
      result += char;
      hasDecimalSeparator = true;
    }
  }

  return result;
}

function parseAnguloFlexible(value) {
  const text = String(value || '').trim();
  if (!/[°'"]|[NSEW]/i.test(text)) return parseNumeroFlexible(text);

  const hemi = (text.match(/[NSEW]/i) || [''])[0].toUpperCase();
  const nums = text.match(/-?\d+(?:[\s.,]\d+)*/g);
  if (!nums || nums.length === 0) return NaN;

  const deg = Math.abs(parseNumeroFlexible(nums[0]));
  const min = nums[1] ? parseNumeroFlexible(nums[1]) : 0;
  const sec = nums[2] ? parseNumeroFlexible(nums[2]) : 0;
  let result = deg + min / 60 + sec / 3600;
  if (text.trim().startsWith('-') || hemi === 'S' || hemi === 'W') result *= -1;
  return result;
}

module.exports = { parseNumeroFlexible, parseAnguloFlexible, normalizarEntradaDecimal };
