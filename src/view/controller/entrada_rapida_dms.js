/*
 * Entrada rápida para coordenadas sexagesimales.
 * Acepta, por ejemplo: "43556,7 N", "4 35 56,7 N", "4°35′56,7″N"
 * o "4:35:56.7 N". En el formato compacto, los últimos cuatro dígitos
 * enteros son MMSS y los anteriores son los grados.
 */
(function (root) {
  'use strict';

  function parseDmsQuick(value) {
    var original = String(value == null ? '' : value).trim();
    if (!original) return { empty: true };

    var directions = original.toUpperCase().match(/[NSEWO]/g) || [];
    if (directions.length > 1) {
      return { error: 'Use solo un hemisferio: N, S, E u O/W.' };
    }

    // Se acepta O como Oeste para la interfaz en español.
    var hemisphere = directions.length ? directions[0].replace('W', 'O') : null;
    var withoutDirection = original.replace(/[NSEWO]/gi, ' ').trim();
    var compact = withoutDirection.match(/^([+-]?)(\d{5,})(?:[.,](\d+))?$/);
    if (compact) {
      if (compact[1] === '-' && hemisphere) {
        return { error: 'No combine un signo negativo con un hemisferio.' };
      }
      var integerPart = compact[2];
      var compactDegrees = Number(integerPart.slice(0, -4));
      var compactMinutes = Number(integerPart.slice(-4, -2));
      var compactSeconds = Number(integerPart.slice(-2) + (compact[3] ? '.' + compact[3] : ''));
      if (compactMinutes >= 60 || compactSeconds >= 60) {
        return { error: 'En formato compacto, los minutos y segundos deben estar entre 0 y 59,999…' };
      }
      return {
        degrees: compactDegrees,
        minutes: compactMinutes,
        seconds: compactSeconds,
        hemisphere: hemisphere,
        components: 3,
        negative: compact[1] === '-'
      };
    }
    var matches = withoutDirection.match(/[+-]?\d+(?:[.,]\d+)?/g) || [];
    if (!matches.length) {
      return { error: 'Ingrese grados, minutos y segundos numéricos.' };
    }
    if (matches.length > 3) {
      return { error: 'Use máximo tres componentes: grados, minutos y segundos.' };
    }

    var numbers = matches.map(function (item) {
      return Number(item.replace(',', '.'));
    });
    if (numbers.some(function (number) { return !Number.isFinite(number); })) {
      return { error: 'La coordenada contiene un valor no válido.' };
    }

    var degrees = numbers[0];
    var minutes = numbers.length > 1 ? numbers[1] : 0;
    var seconds = numbers.length > 2 ? numbers[2] : 0;
    if (degrees < 0 && hemisphere) {
      return { error: 'No combine un signo negativo con un hemisferio.' };
    }
    if (minutes < 0 || minutes >= 60 || seconds < 0 || seconds >= 60) {
      return { error: 'Los minutos y los segundos deben estar entre 0 y 59,999…' };
    }

    return {
      degrees: Math.abs(degrees),
      minutes: minutes,
      seconds: seconds,
      hemisphere: hemisphere,
      components: numbers.length,
      negative: degrees < 0
    };
  }

  root.MagnaDmsQuick = { parse: parseDmsQuick };
})(window);
