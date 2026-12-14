// Pure TypeScript linear algebra, complex arithmetic, polynomial algebra,
// Real Schur / Francis QR eigenvalue solver, and Complex Householder QR least-squares
// ported for Masomo's client-side PyCircuits simulation engines.

export interface Cplx {
  re: number;
  im: number;
}

export const C0: Cplx = { re: 0, im: 0 };
export const C1: Cplx = { re: 1, im: 0 };

export function c(re: number, im = 0): Cplx {
  return { re, im };
}

export function cAdd(a: Cplx, b: Cplx): Cplx {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function cSub(a: Cplx, b: Cplx): Cplx {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function cMul(a: Cplx, b: Cplx): Cplx {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

export function cDiv(a: Cplx, b: Cplx): Cplx {
  const r = Math.max(Math.abs(b.re), Math.abs(b.im));
  if (r === 0) return { re: NaN, im: NaN };
  const br = b.re / r;
  const bi = b.im / r;
  const denom = br * br + bi * bi;
  return {
    re: ((a.re / r) * br + (a.im / r) * bi) / denom,
    im: ((a.im / r) * br - (a.re / r) * bi) / denom,
  };
}

export function cAbs(a: Cplx): number {
  return Math.hypot(a.re, a.im);
}

export function cConj(a: Cplx): Cplx {
  return { re: a.re, im: -a.im };
}

export function cNeg(a: Cplx): Cplx {
  return { re: -a.re, im: -a.im };
}

export function cExp(a: Cplx): Cplx {
  const e = Math.exp(a.re);
  return { re: e * Math.cos(a.im), im: e * Math.sin(a.im) };
}

export function cArgDeg(a: Cplx): number {
  return (Math.atan2(a.im, a.re) * 180) / Math.PI;
}

export function formatCplx(z: Cplx, digits = 3): string {
  const re = Math.abs(z.re) < 1e-9 ? 0 : z.re;
  const im = Math.abs(z.im) < 1e-9 ? 0 : z.im;
  if (im === 0) return re.toFixed(digits);
  const sign = im >= 0 ? '+' : '−';
  return `${re.toFixed(digits)} ${sign} j${Math.abs(im).toFixed(digits)}`;
}

// ============================================================================
// REAL MATRIX UTILITIES
// ============================================================================

export function zeros(rows: number, cols: number): number[][] {
  return Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
}

export function eye(n: number): number[][] {
  const m = zeros(n, n);
  for (let i = 0; i < n; i++) m[i][i] = 1;
  return m;
}

export function cloneMat(A: number[][]): number[][] {
  return A.map((row) => [...row]);
}

export function transpose(A: number[][]): number[][] {
  const r = A.length;
  const cols = r === 0 ? 0 : A[0].length;
  const out = zeros(cols, r);
  for (let i = 0; i < r; i++) {
    for (let j = 0; j < cols; j++) out[j][i] = A[i][j];
  }
  return out;
}

export function matMul(A: number[][], B: number[][]): number[][] {
  const m = A.length;
  const k = m === 0 ? 0 : A[0].length;
  const n = B.length === 0 ? 0 : B[0].length;
  const out = zeros(m, n);
  for (let i = 0; i < m; i++) {
    for (let p = 0; p < k; p++) {
      const aip = A[i][p];
      if (aip === 0) continue;
      for (let j = 0; j < n; j++) {
        out[i][j] += aip * B[p][j];
      }
    }
  }
  return out;
}

export function matVec(A: number[][], x: number[]): number[] {
  const m = A.length;
  const out = new Array<number>(m).fill(0);
  for (let i = 0; i < m; i++) {
    let s = 0;
    const row = A[i];
    for (let j = 0; j < row.length; j++) s += row[j] * x[j];
    out[i] = s;
  }
  return out;
}

export function matAdd(A: number[][], B: number[][], scaleB = 1): number[][] {
  return A.map((row, i) => row.map((v, j) => v + scaleB * B[i][j]));
}

export function solveReal(A: number[][], b: number[]): number[] {
  const n = A.length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (!Number.isFinite(maxVal) || maxVal <= 1e-14) {
      throw new Error('Linear system is singular or ill-conditioned');
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const piv = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / piv;
      if (factor === 0) continue;
      M[r][col] = 0;
      for (let cIdx = col + 1; cIdx <= n; cIdx++) {
        M[r][cIdx] -= factor * M[col][cIdx];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let cIdx = r + 1; cIdx < n; cIdx++) {
      sum -= M[r][cIdx] * x[cIdx];
    }
    x[r] = sum / M[r][r];
  }
  return x;
}

export function solveRealMulti(A: number[][], B: number[][]): number[][] {
  const n = A.length;
  const k = B.length === 0 ? 0 : B[0].length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row, ...B[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (!Number.isFinite(maxVal) || maxVal <= 1e-14) {
      throw new Error('Matrix is singular or ill-conditioned');
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const piv = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / piv;
      if (factor === 0) continue;
      M[r][col] = 0;
      for (let cIdx = col + 1; cIdx < n + k; cIdx++) {
        M[r][cIdx] -= factor * M[col][cIdx];
      }
    }
  }

  const X = zeros(n, k);
  for (let r = n - 1; r >= 0; r--) {
    for (let j = 0; j < k; j++) {
      let sum = M[r][n + j];
      for (let cIdx = r + 1; cIdx < n; cIdx++) {
        sum -= M[r][cIdx] * X[cIdx][j];
      }
      X[r][j] = sum / M[r][r];
    }
  }
  return X;
}

export function invReal(A: number[][]): number[][] {
  return solveRealMulti(A, eye(A.length));
}

export function solveComplex(A: Cplx[][], b: Cplx[]): Cplx[] {
  const n = A.length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row.map((v) => ({ ...v })), { ...b[i] }]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = cAbs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = cAbs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (!Number.isFinite(maxVal) || maxVal <= 1e-14) {
      throw new Error('Complex linear system is singular');
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const piv = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = cDiv(M[r][col], piv);
      if (cAbs(factor) === 0) continue;
      M[r][col] = C0;
      for (let cIdx = col + 1; cIdx <= n; cIdx++) {
        M[r][cIdx] = cSub(M[r][cIdx], cMul(factor, M[col][cIdx]));
      }
    }
  }

  const x = new Array<Cplx>(n).fill(C0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let cIdx = r + 1; cIdx < n; cIdx++) {
      sum = cSub(sum, cMul(M[r][cIdx], x[cIdx]));
    }
    x[r] = cDiv(sum, M[r][r]);
  }
  return x;
}

export function solveComplexMulti(A: Cplx[][], B: Cplx[][]): Cplx[][] {
  const n = A.length;
  const k = B.length === 0 ? 0 : B[0].length;
  if (n === 0) return [];
  const M = A.map((row, i) => [
    ...row.map((v) => ({ ...v })),
    ...B[i].map((v) => ({ ...v })),
  ]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = cAbs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = cAbs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (!Number.isFinite(maxVal) || maxVal <= 1e-14) {
      throw new Error('Complex linear system is singular');
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const piv = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = cDiv(M[r][col], piv);
      if (cAbs(factor) === 0) continue;
      M[r][col] = C0;
      for (let cIdx = col + 1; cIdx < n + k; cIdx++) {
        M[r][cIdx] = cSub(M[r][cIdx], cMul(factor, M[col][cIdx]));
      }
    }
  }

  const X: Cplx[][] = Array.from({ length: n }, () => new Array<Cplx>(k).fill(C0));
  for (let r = n - 1; r >= 0; r--) {
    for (let j = 0; j < k; j++) {
      let sum = M[r][n + j];
      for (let cIdx = r + 1; cIdx < n; cIdx++) {
        sum = cSub(sum, cMul(M[r][cIdx], X[cIdx][j]));
      }
      X[r][j] = cDiv(sum, M[r][r]);
    }
  }
  return X;
}

/**
 * Computes numerical rank using one-sided Jacobi SVD on A (or A^T if rows < cols).
 * Matches numpy.linalg.matrix_rank tolerance: max(m, n) * eps * sigma_max.
 */
export function matrixRank(A: number[][]): number {
  const m = A.length;
  const n = m === 0 ? 0 : A[0].length;
  if (m === 0 || n === 0) return 0;

  const M = m >= n ? cloneMat(A) : transpose(A);
  const rows = M.length;
  const cols = M[0].length;

  // One-sided Jacobi orthogonalizes columns of M
  for (let sweep = 0; sweep < 35; sweep++) {
    let converged = true;
    for (let p = 0; p < cols - 1; p++) {
      for (let q = p + 1; q < cols; q++) {
        let app = 0;
        let aqq = 0;
        let apq = 0;
        for (let r = 0; r < rows; r++) {
          const xp = M[r][p];
          const xq = M[r][q];
          app += xp * xp;
          aqq += xq * xq;
          apq += xp * xq;
        }
        if (Math.abs(apq) <= 1e-15 * Math.sqrt(app * aqq)) continue;
        converged = false;
        const tau = (aqq - app) / (2 * apq);
        const t =
          tau >= 0
            ? 1 / (tau + Math.sqrt(1 + tau * tau))
            : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const cs = 1 / Math.sqrt(1 + t * t);
        const sn = t * cs;
        for (let r = 0; r < rows; r++) {
          const xp = M[r][p];
          const xq = M[r][q];
          M[r][p] = cs * xp - sn * xq;
          M[r][q] = sn * xp + cs * xq;
        }
      }
    }
    if (converged) break;
  }

  const sigmas: number[] = [];
  for (let j = 0; j < cols; j++) {
    let ss = 0;
    for (let r = 0; r < rows; r++) ss += M[r][j] * M[r][j];
    sigmas.push(Math.sqrt(ss));
  }
  const sigmaMax = Math.max(...sigmas, 0);
  if (sigmaMax === 0) return 0;
  const tol = Math.max(m, n) * Number.EPSILON * sigmaMax;
  return sigmas.filter((s) => s > tol).length;
}

/**
 * Solves overdetermined complex least squares min ||A x - b||_2
 * via Complex Householder QR factorization.
 */
export function lstsqComplex(A: Cplx[][], b: Cplx[]): Cplx[] {
  const m = A.length;
  const n = m === 0 ? 0 : A[0].length;
  if (n === 0) return [];
  const R = A.map((row) => row.map((v) => ({ ...v })));
  const rhs = b.map((v) => ({ ...v }));

  const cols = Math.min(m, n);
  for (let k = 0; k < cols; k++) {
    let normSq = 0;
    for (let i = k; i < m; i++) {
      const val = R[i][k];
      normSq += val.re * val.re + val.im * val.im;
    }
    const norm = Math.sqrt(normSq);
    if (norm <= 1e-15) continue;

    const x0 = R[k][k];
    const x0Abs = cAbs(x0);
    const phase = x0Abs > 1e-15 ? cDiv(x0, c(x0Abs, 0)) : C1;
    const u0 = cAdd(x0, cMul(c(norm, 0), phase));

    const v: Cplx[] = new Array<Cplx>(m - k);
    v[0] = u0;
    let vNormSq = u0.re * u0.re + u0.im * u0.im;
    for (let i = k + 1; i < m; i++) {
      v[i - k] = { ...R[i][k] };
      vNormSq += v[i - k].re * v[i - k].re + v[i - k].im * v[i - k].im;
    }
    if (vNormSq <= 1e-28) continue;

    // Apply I - 2 * v v^H / (v^H v) to R[k:, k:]
    for (let j = k; j < n; j++) {
      let dot = C0;
      for (let i = k; i < m; i++) {
        dot = cAdd(dot, cMul(cConj(v[i - k]), R[i][j]));
      }
      const scale = c(2 / vNormSq, 0);
      const factor = cMul(scale, dot);
      for (let i = k; i < m; i++) {
        R[i][j] = cSub(R[i][j], cMul(v[i - k], factor));
      }
    }

    // Apply to rhs[k:]
    let dotB = C0;
    for (let i = k; i < m; i++) {
      dotB = cAdd(dotB, cMul(cConj(v[i - k]), rhs[i]));
    }
    const factorB = cMul(c(2 / vNormSq, 0), dotB);
    for (let i = k; i < m; i++) {
      rhs[i] = cSub(rhs[i], cMul(v[i - k], factorB));
    }
  }

  const x = new Array<Cplx>(n).fill(C0);
  for (let r = Math.min(m, n) - 1; r >= 0; r--) {
    let sum = rhs[r];
    for (let j = r + 1; j < n; j++) {
      sum = cSub(sum, cMul(R[r][j], x[j]));
    }
    const diag = R[r][r];
    x[r] = cAbs(diag) > 1e-13 ? cDiv(sum, diag) : C0;
  }
  return x;
}

// ============================================================================
// REAL SCHUR DECOMPOSITION (Hessenberg + Francis Double-Shift QR) & EIGENVALUES
// ============================================================================

export interface RealSchurResult {
  T: number[][];
  Z: number[][];
  eigenvalues: Cplx[];
}

function twoByTwoEigenvalues(a: number, b: number, cVal: number, d: number): [Cplx, Cplx] {
  const tr = a + d;
  const det = a * d - b * cVal;
  const disc = tr * tr - 4 * det;
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    return [c(0.5 * (tr + s), 0), c(0.5 * (tr - s), 0)];
  }
  const im = 0.5 * Math.sqrt(-disc);
  return [c(0.5 * tr, im), c(0.5 * tr, -im)];
}

function schurEigenvaluesFromT(T: number[][]): Cplx[] {
  const n = T.length;
  const eigs: Cplx[] = [];
  let i = 0;
  while (i < n) {
    if (i === n - 1 || Math.abs(T[i + 1][i]) <= 1e-12 * (Math.abs(T[i][i]) + Math.abs(T[i + 1][i + 1]) + 1e-14)) {
      eigs.push(c(T[i][i], 0));
      i += 1;
    } else {
      const [l1, l2] = twoByTwoEigenvalues(T[i][i], T[i][i + 1], T[i + 1][i], T[i + 1][i + 1]);
      eigs.push(l1, l2);
      i += 2;
    }
  }
  return eigs;
}

/**
 * Computes Real Schur decomposition A = Z T Z^T where Z is orthogonal
 * and T is quasi-upper-triangular (1x1 and 2x2 blocks).
 */
export function realSchur(A: number[][]): RealSchurResult {
  const n = A.length;
  if (n === 0) return { T: [], Z: [], eigenvalues: [] };
  if (n === 1) {
    return { T: [[A[0][0]]], Z: [[1]], eigenvalues: [c(A[0][0], 0)] };
  }

  const H = cloneMat(A);
  const Z = eye(n);

  // 1. Reduce H to upper Hessenberg via Householder reflections
  for (let k = 0; k < n - 2; k++) {
    let normSq = 0;
    for (let i = k + 1; i < n; i++) normSq += H[i][k] * H[i][k];
    const norm = Math.sqrt(normSq);
    if (norm <= 1e-15) continue;

    const alpha = H[k + 1][k] >= 0 ? -norm : norm;
    const v = new Array<number>(n - k - 1);
    v[0] = H[k + 1][k] - alpha;
    let vNormSq = v[0] * v[0];
    for (let i = k + 2; i < n; i++) {
      v[i - (k + 1)] = H[i][k];
      vNormSq += v[i - (k + 1)] * v[i - (k + 1)];
    }
    if (vNormSq <= 1e-30) continue;

    // Left update H[k+1:, k:]
    for (let j = k; j < n; j++) {
      let dot = 0;
      for (let i = k + 1; i < n; i++) dot += v[i - (k + 1)] * H[i][j];
      const factor = (2 * dot) / vNormSq;
      for (let i = k + 1; i < n; i++) H[i][j] -= factor * v[i - (k + 1)];
    }

    // Right update H[:, k+1:]
    for (let i = 0; i < n; i++) {
      let dot = 0;
      for (let j = k + 1; j < n; j++) dot += H[i][j] * v[j - (k + 1)];
      const factor = (2 * dot) / vNormSq;
      for (let j = k + 1; j < n; j++) H[i][j] -= factor * v[j - (k + 1)];
    }

    // Accumulate Z[:, k+1:]
    for (let i = 0; i < n; i++) {
      let dot = 0;
      for (let j = k + 1; j < n; j++) dot += Z[i][j] * v[j - (k + 1)];
      const factor = (2 * dot) / vNormSq;
      for (let j = k + 1; j < n; j++) Z[i][j] -= factor * v[j - (k + 1)];
    }
  }

  for (let i = 2; i < n; i++) {
    for (let j = 0; j < i - 1; j++) H[i][j] = 0;
  }

  // 2. Francis Implicit Double-Shift QR iterations
  const eps = Number.EPSILON;
  let normH = 0;
  for (let i = 0; i < n; i++) {
    for (let j = Math.max(0, i - 1); j < n; j++) normH += Math.abs(H[i][j]);
  }
  const smallZero = eps * Math.max(normH, 1e-12);

  let q = n - 1;
  let iter = 0;
  let totalIters = 0;
  const maxTotalIters = Math.max(200, 60 * n);

  while (q > 0 && totalIters < maxTotalIters) {
    totalIters++;
    iter++;

    // Find lowest active index p
    let p = q;
    while (p > 0) {
      const tst = Math.abs(H[p - 1][p - 1]) + Math.abs(H[p][p]);
      const thresh = tst > 0 ? eps * tst : smallZero;
      if (Math.abs(H[p][p - 1]) <= thresh) {
        H[p][p - 1] = 0;
        break;
      }
      p--;
    }

    if (p === q) {
      q--;
      iter = 0;
      continue;
    }

    if (p === q - 1) {
      // Check if 2x2 block has real eigenvalues -> split via Givens rotation
      const a = H[q - 1][q - 1];
      const b = H[q - 1][q];
      const cVal = H[q][q - 1];
      const d = H[q][q];
      const tr = a + d;
      const det = a * d - b * cVal;
      const disc = tr * tr - 4 * det;
      if (disc >= 0) {
        // Real eigenvalues: apply symmetric/standard Schur split on 2x2
        const s = Math.sqrt(disc);
        const lambda1 = tr >= 0 ? 0.5 * (tr + s) : 0.5 * (tr - s);
        // Compute right eigenvector for lambda1 or angle directly
        const tau = a - d;
        let cs = 1;
        let sn = 0;
        if (Math.abs(b - cVal) > 1e-14 || Math.abs(cVal) > 1e-14) {
          // Solve (a - lambda1) u + b v = 0 or c u + (d - lambda1) v = 0
          const r1x = -b;
          const r1y = a - lambda1;
          const r2x = d - lambda1;
          const r2y = -cVal;
          const n1 = Math.hypot(r1x, r1y);
          const n2 = Math.hypot(r2x, r2y);
          const vx = n1 >= n2 ? r1x : r2x;
          const vy = n1 >= n2 ? r1y : r2y;
          const nv = Math.hypot(vx, vy);
          if (nv > 1e-15) {
            cs = vx / nv;
            sn = vy / nv;
          } else if (Math.abs(tau) > 1e-15) {
            cs = 1;
            sn = 0;
          }
        }
        // Apply G^T H G where G = [[cs, -sn], [sn, cs]]
        for (let j = q - 1; j < n; j++) {
          const t1 = H[q - 1][j];
          const t2 = H[q][j];
          H[q - 1][j] = cs * t1 + sn * t2;
          H[q][j] = -sn * t1 + cs * t2;
        }
        for (let i = 0; i <= q; i++) {
          const t1 = H[i][q - 1];
          const t2 = H[i][q];
          H[i][q - 1] = cs * t1 + sn * t2;
          H[i][q] = -sn * t1 + cs * t2;
        }
        for (let i = 0; i < n; i++) {
          const t1 = Z[i][q - 1];
          const t2 = Z[i][q];
          Z[i][q - 1] = cs * t1 + sn * t2;
          Z[i][q] = -sn * t1 + cs * t2;
        }
        H[q][q - 1] = 0;
      }
      q -= 2;
      iter = 0;
      continue;
    }

    // Double shift parameters from trailing 2x2 (with ad-hoc exceptional shift every 10 iters)
    let tr: number;
    let det: number;
    if (iter % 10 === 0) {
      const sShift = Math.abs(H[q][q - 1]) + Math.abs(H[q - 1][q - 2]);
      tr = 1.5 * sShift;
      det = sShift * sShift;
    } else {
      const h11 = H[q - 1][q - 1];
      const h12 = H[q - 1][q];
      const h21 = H[q][q - 1];
      const h22 = H[q][q];
      tr = h11 + h22;
      det = h11 * h22 - h12 * h21;
    }

    // Look for two consecutive small subdiagonals to start later (optional standard Francis start)
    let rStart = p;
    for (let m = q - 2; m >= p; m--) {
      const hmm = H[m][m];
      const hm1m1 = H[m + 1][m + 1];
      const hm1m = H[m + 1][m];
      const hmm1 = H[m][m + 1];
      const p1 = hmm * (hmm - tr) + det + hmm1 * hm1m;
      const p2 = hm1m * (hmm + hm1m1 - tr);
      const p3 = hm1m * H[m + 2][m + 1];
      const s = Math.abs(p1) + Math.abs(p2) + Math.abs(p3);
      if (m > p && Math.abs(H[m][m - 1]) * (Math.abs(p2) + Math.abs(p3)) <= eps * s * (Math.abs(hmm) + Math.abs(H[m - 1][m - 1]) + Math.abs(hm1m1))) {
        rStart = m;
        break;
      }
    }

    // First Householder vector of length 3 (or 2 at end)
    for (let k = rStart; k <= q - 1; k++) {
      const notLast = k !== q - 1;
      let x0: number;
      let x1: number;
      let x2: number;
      if (k === rStart) {
        const h00 = H[k][k];
        const h01 = H[k][k + 1];
        const h10 = H[k + 1][k];
        const h11 = H[k + 1][k + 1];
        x0 = h00 * (h00 - tr) + det + h01 * h10;
        x1 = h10 * (h00 + h11 - tr);
        x2 = notLast ? h10 * H[k + 2][k + 1] : 0;
      } else {
        x0 = H[k][k - 1];
        x1 = H[k + 1][k - 1];
        x2 = notLast ? H[k + 2][k - 1] : 0;
      }

      const vec = notLast ? [x0, x1, x2] : [x0, x1];
      const normV = Math.hypot(...vec);
      if (normV === 0) continue;
      const alpha = vec[0] >= 0 ? -normV : normV;
      vec[0] -= alpha;
      let vSq = 0;
      for (const el of vec) vSq += el * el;
      if (vSq === 0) continue;

      if (k > rStart) {
        H[k][k - 1] = alpha;
        H[k + 1][k - 1] = 0;
        if (notLast) H[k + 2][k - 1] = 0;
      } else if (rStart > p) {
        H[k][k - 1] = -H[k][k - 1];
      }

      // Left update H[k : k+len, k..n-1]
      const len = vec.length;
      const colStart = k === rStart ? k : k;
      for (let j = colStart; j < n; j++) {
        let dot = 0;
        for (let r = 0; r < len; r++) dot += vec[r] * H[k + r][j];
        const f = (2 * dot) / vSq;
        for (let r = 0; r < len; r++) H[k + r][j] -= f * vec[r];
      }

      // Right update H[0..min(q, k+3), k : k+len]
      const rowEnd = Math.min(n - 1, k + len);
      for (let i = 0; i <= rowEnd; i++) {
        let dot = 0;
        for (let cIdx = 0; cIdx < len; cIdx++) dot += H[i][k + cIdx] * vec[cIdx];
        const f = (2 * dot) / vSq;
        for (let cIdx = 0; cIdx < len; cIdx++) H[i][k + cIdx] -= f * vec[cIdx];
      }

      // Accumulate Z[:, k : k+len]
      for (let i = 0; i < n; i++) {
        let dot = 0;
        for (let cIdx = 0; cIdx < len; cIdx++) dot += Z[i][k + cIdx] * vec[cIdx];
        const f = (2 * dot) / vSq;
        for (let cIdx = 0; cIdx < len; cIdx++) Z[i][k + cIdx] -= f * vec[cIdx];
      }
    }
  }

  return {
    T: H,
    Z,
    eigenvalues: schurEigenvaluesFromT(H),
  };
}

/**
 * Diagonal balancing (Parlett-Reinsch) for better companion-matrix / LQR conditioning,
 * returning eigenvalues only.
 */
export function matrixEigenvalues(A: number[][]): Cplx[] {
  const n = A.length;
  if (n === 0) return [];
  const M = cloneMat(A);

  // Simple Parlett-Reinsch scaling
  for (let pass = 0; pass < 8; pass++) {
    let converged = true;
    for (let i = 0; i < n; i++) {
      let r = 0;
      let cSum = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        r += Math.abs(M[i][j]);
        cSum += Math.abs(M[j][i]);
      }
      if (r === 0 || cSum === 0) continue;
      let f = 1;
      let g = r / 2;
      const s = cSum + r;
      while (cSum < g) {
        f *= 2;
        cSum *= 4;
      }
      g = r * 2;
      while (cSum > g) {
        f /= 2;
        cSum /= 4;
      }
      if ((cSum + r) / f < 0.95 * s) {
        converged = false;
        const gInv = 1 / f;
        for (let j = 0; j < n; j++) M[i][j] *= gInv;
        for (let j = 0; j < n; j++) M[j][i] *= f;
      }
    }
    if (converged) break;
  }

  return realSchur(M).eigenvalues;
}

/**
 * Swap adjacent diagonal blocks at index k of sizes (n1 in {1,2}) and (n2 in {1,2})
 * in Real Schur form (T, Z) by solving the small Sylvester equation T11 X - X T22 = scale * T12
 * and QR-reducing [X; -I] to orthonormal similarity.
 */
function swapSchurBlocks(T: number[][], Z: number[][], k: number, n1: number, n2: number): void {
  const n = T.length;
  const m = n1 + n2;

  // Build Sylvester linear system for X (n1 x n2) of size (n1*n2)
  const dim = n1 * n2;
  const S = zeros(dim, dim);
  const rhs = new Array<number>(dim).fill(0);

  for (let i = 0; i < n1; i++) {
    for (let j = 0; j < n2; j++) {
      const rowIdx = i * n2 + j;
      rhs[rowIdx] = T[k + i][k + n1 + j];
      for (let p = 0; p < n1; p++) {
        S[rowIdx][p * n2 + j] += T[k + i][k + p];
      }
      for (let q = 0; q < n2; q++) {
        S[rowIdx][i * n2 + q] -= T[k + n1 + q][k + n1 + j];
      }
    }
  }

  const xVec = solveReal(S, rhs);

  // Build (m x n2) matrix Y = [X; -I_n2] and orthonormalize its m rows via Householder QR of Y
  // Wait: the orthogonal Q whose first n2 columns span range([X; -I_n2]) moves T22 into top-left!
  const Y = zeros(m, n2);
  for (let i = 0; i < n1; i++) {
    for (let j = 0; j < n2; j++) Y[i][j] = xVec[i * n2 + j];
  }
  for (let j = 0; j < n2; j++) Y[n1 + j][j] = -1;

  // Compute m x m orthogonal Q via full Householder QR of Y
  const Q = eye(m);
  const R = cloneMat(Y);
  for (let col = 0; col < n2; col++) {
    let normSq = 0;
    for (let r = col; r < m; r++) normSq += R[r][col] * R[r][col];
    const norm = Math.sqrt(normSq);
    if (norm <= 1e-15) continue;
    const alpha = R[col][col] >= 0 ? -norm : norm;
    const v = new Array<number>(m - col);
    v[0] = R[col][col] - alpha;
    let vSq = v[0] * v[0];
    for (let r = col + 1; r < m; r++) {
      v[r - col] = R[r][col];
      vSq += v[r - col] * v[r - col];
    }
    if (vSq <= 1e-30) continue;
    for (let j = col; j < n2; j++) {
      let dot = 0;
      for (let r = col; r < m; r++) dot += v[r - col] * R[r][j];
      const f = (2 * dot) / vSq;
      for (let r = col; r < m; r++) R[r][j] -= f * v[r - col];
    }
    for (let i = 0; i < m; i++) {
      let dot = 0;
      for (let cIdx = col; cIdx < m; cIdx++) dot += Q[i][cIdx] * v[cIdx - col];
      const f = (2 * dot) / vSq;
      for (let cIdx = col; cIdx < m; cIdx++) Q[i][cIdx] -= f * v[cIdx - col];
    }
  }

  // Update T_sub = Q^T T_sub Q and Z[:, k..k+m] *= Q
  // Left multiply T[k..k+m, k..n-1] by Q^T
  const tRows = zeros(m, n - k);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n - k; j++) {
      let sum = 0;
      for (let r = 0; r < m; r++) sum += Q[r][i] * T[k + r][k + j];
      tRows[i][j] = sum;
    }
  }
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n - k; j++) T[k + i][k + j] = tRows[i][j];
  }

  // Right multiply T[0..k+m-1, k..k+m-1] by Q
  const tCols = zeros(k + m, m);
  for (let i = 0; i < k + m; i++) {
    for (let j = 0; j < m; j++) {
      let sum = 0;
      for (let cIdx = 0; cIdx < m; cIdx++) sum += T[i][k + cIdx] * Q[cIdx][j];
      tCols[i][j] = sum;
    }
  }
  for (let i = 0; i < k + m; i++) {
    for (let j = 0; j < m; j++) T[i][k + j] = tCols[i][j];
  }

  // Right multiply Z[0..n-1, k..k+m-1] by Q
  const zCols = zeros(n, m);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      let sum = 0;
      for (let cIdx = 0; cIdx < m; cIdx++) sum += Z[i][k + cIdx] * Q[cIdx][j];
      zCols[i][j] = sum;
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) Z[i][k + j] = zCols[i][j];
  }

  // Zero out subdiagonal entries below the swapped blocks
  for (let r = n2; r < m; r++) {
    for (let cIdx = 0; cIdx < n2; cIdx++) {
      T[k + r][k + cIdx] = 0;
    }
  }
}

/**
 * Reorders Real Schur form (T, Z) so every diagonal block with Re(lambda) < -tol
 * appears first. Returns how many scalar eigenvalues are in the selected leading subspace.
 */
export function orderRealSchurStableFirst(
  T: number[][],
  Z: number[][],
  tol = 1e-10
): { stableDim: number } {
  const n = T.length;
  interface Block {
    start: number;
    size: number;
    stable: boolean;
  }

  const readBlocks = (): Block[] => {
    const blocks: Block[] = [];
    let i = 0;
    while (i < n) {
      const is2 =
        i < n - 1 &&
        Math.abs(T[i + 1][i]) >
          1e-11 * (Math.abs(T[i][i]) + Math.abs(T[i + 1][i + 1]) + 1e-13);
      if (!is2) {
        blocks.push({ start: i, size: 1, stable: T[i][i] < -tol });
        i += 1;
      } else {
        const [l1] = twoByTwoEigenvalues(T[i][i], T[i][i + 1], T[i + 1][i], T[i + 1][i + 1]);
        blocks.push({ start: i, size: 2, stable: l1.re < -tol });
        i += 2;
      }
    }
    return blocks;
  };

  let stableDim = 0;
  let bIdx = 0;
  while (true) {
    const blocks = readBlocks();
    if (bIdx >= blocks.length) break;
    if (blocks[bIdx].stable) {
      stableDim += blocks[bIdx].size;
      bIdx++;
      continue;
    }
    // Find next stable block and bubble it left to bIdx
    let nextStable = -1;
    for (let j = bIdx + 1; j < blocks.length; j++) {
      if (blocks[j].stable) {
        nextStable = j;
        break;
      }
    }
    if (nextStable === -1) break;
    // Bubble block `nextStable` left step by step
    let cur = nextStable;
    while (cur > bIdx) {
      const currBlocks = readBlocks();
      const left = currBlocks[cur - 1];
      const right = currBlocks[cur];
      swapSchurBlocks(T, Z, left.start, left.size, right.size);
      cur--;
    }
  }

  return { stableDim };
}

// ============================================================================
// POLYNOMIAL ALGEBRA (Descending powers of s)
// ============================================================================

export function polyTrim(coeffs: number[], relTol = 1e-12): number[] {
  if (coeffs.length === 0) return [0];
  const scale = Math.max(...coeffs.map((v) => Math.abs(v)), 0);
  const res = [...coeffs];
  while (res.length > 1 && Math.abs(res[0]) <= relTol * (scale || 1)) {
    res.shift();
  }
  return res;
}

export function polyMul(a: number[], b: number[]): number[] {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      out[i + j] += a[i] * b[j];
    }
  }
  return out;
}

export function polyAdd(a: number[], b: number[]): number[] {
  const len = Math.max(a.length, b.length);
  const out = new Array<number>(len).fill(0);
  const offA = len - a.length;
  const offB = len - b.length;
  for (let i = 0; i < a.length; i++) out[offA + i] += a[i];
  for (let i = 0; i < b.length; i++) out[offB + i] += b[i];
  return out;
}

export function polyEvalComplex(coeffs: number[], s: Cplx): Cplx {
  let acc = C0;
  for (const coeff of coeffs) {
    acc = cAdd(cMul(acc, s), c(coeff, 0));
  }
  return acc;
}

export function polyFromRoots(roots: Cplx[]): number[] {
  let poly: Cplx[] = [C1];
  for (const r of roots) {
    const next = new Array<Cplx>(poly.length + 1).fill(C0);
    for (let i = 0; i < poly.length; i++) {
      next[i] = cAdd(next[i], poly[i]);
      next[i + 1] = cSub(next[i + 1], cMul(poly[i], r));
    }
    poly = next;
  }
  return poly.map((v) => (Math.abs(v.re) < 1e-14 ? 0 : v.re));
}

export function polyRoots(coeffs: number[]): Cplx[] {
  const p = polyTrim(coeffs);
  if (p.length <= 1) return [];
  // Strip trailing zeros (roots at s = 0) first for exact conditioning
  const roots: Cplx[] = [];
  const trimmed = [...p];
  while (trimmed.length > 1 && Math.abs(trimmed[trimmed.length - 1]) <= 1e-15 * Math.abs(trimmed[0])) {
    roots.push(c(0, 0));
    trimmed.pop();
  }
  if (trimmed.length <= 1) return roots;
  const lead = trimmed[0];
  if (Math.abs(lead) <= 1e-15) return roots;
  const monic = trimmed.map((v) => v / lead);
  const deg = monic.length - 1;
  if (deg === 1) {
    roots.push(c(-monic[1], 0));
    return roots;
  }
  if (deg === 2) {
    const disc = monic[1] * monic[1] - 4 * monic[2];
    if (disc >= 0) {
      const s = Math.sqrt(disc);
      roots.push(c(0.5 * (-monic[1] + s), 0), c(0.5 * (-monic[1] - s), 0));
    } else {
      const im = 0.5 * Math.sqrt(-disc);
      roots.push(c(-0.5 * monic[1], im), c(-0.5 * monic[1], -im));
    }
    return roots;
  }
  const comp = zeros(deg, deg);
  for (let j = 0; j < deg; j++) comp[0][j] = -monic[j + 1];
  for (let i = 1; i < deg; i++) comp[i][i - 1] = 1;
  roots.push(...matrixEigenvalues(comp));
  return roots;
}
