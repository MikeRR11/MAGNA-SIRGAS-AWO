// Inversa de una matriz cuadrada por Gauss-Jordan con pivoteo parcial.
// Sustituye a math.js, que se descargaba de un CDN solo para esta operación
// (ajuste por mínimos cuadrados de Nivelación GNSS). Expone math.inv con la
// misma firma, para no tocar el código que la llama.
(function (global) {
  function inv(M) {
    var n = M.length;
    var A = M.map(function (fila, i) {
      var f = fila.map(Number);
      for (var j = 0; j < n; j++) f.push(i === j ? 1 : 0);
      return f;
    });
    for (var c = 0; c < n; c++) {
      var p = c;
      for (var r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-300) throw new Error('La matriz no se puede invertir (es singular).');
      var tmp = A[c]; A[c] = A[p]; A[p] = tmp;
      var piv = A[c][c];
      for (var j2 = 0; j2 < 2 * n; j2++) A[c][j2] /= piv;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === c) continue;
        var f2 = A[r2][c];
        if (f2 === 0) continue;
        for (var j3 = 0; j3 < 2 * n; j3++) A[r2][j3] -= f2 * A[c][j3];
      }
    }
    return A.map(function (fila) { return fila.slice(n); });
  }
  global.math = global.math || {};
  if (typeof global.math.inv !== 'function') global.math.inv = inv;
  if (typeof module !== 'undefined' && module.exports) module.exports = { inv: inv };
})(typeof window !== 'undefined' ? window : globalThis);
