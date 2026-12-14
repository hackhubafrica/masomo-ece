// Newton-Raphson AC Power Flow Solver for Multi-Node Transmission Grids
// Polar formulation (|V|, delta) with PV reactive limit switching (PV -> PQ),
// off-nominal transformer taps, pi-model line charging, and branch loss telemetry.

import { solveReal } from './pycircuits/linalg';

export type PowerBusType = 'Slack' | 'PV' | 'PQ';

export interface AcBusInput {
  id: number;
  name: string;
  type: PowerBusType;
  vSetPu: number;
  angleSetDeg: number;
  pGenMw: number;
  qGenMvar: number;
  pLoadMw: number;
  qLoadMvar: number;
  qMinMvar: number;
  qMaxMvar: number;
  shuntMvar: number; // + capacitive injection at 1.0 pu
  xPos: number; // normalized 0..100 for schematic layout
  yPos: number;
}

export interface AcBranchInput {
  id: string;
  fromBusId: number;
  toBusId: number;
  rPu: number;
  xPu: number;
  bHalfPu: number;
  tapRatio: number; // off-nominal tap on fromBus side (default 1.0)
  ratingMva: number;
  inService: boolean;
}

export interface AcGridPreset {
  id: string;
  label: string;
  subtitle: string;
  sBaseMva: number;
  vBaseKv: number;
  buses: AcBusInput[];
  branches: AcBranchInput[];
}

export interface NrIterationRecord {
  iter: number;
  maxMismatchPu: number;
  maxDeltaPPu: number;
  maxDeltaQPu: number;
  log10Mismatch: number;
  voltagesPu: number[];
  anglesDeg: number[];
  note: string;
}

export interface SolvedBusResult {
  id: number;
  name: string;
  configuredType: PowerBusType;
  effectiveType: PowerBusType;
  qClamped: boolean;
  vMagPu: number;
  vKv: number;
  angleDeg: number;
  pGenMw: number;
  qGenMvar: number;
  pLoadMw: number;
  qLoadMvar: number;
  pNetPu: number;
  qNetPu: number;
  status: 'nominal' | 'low' | 'high';
}

export interface SolvedBranchResult {
  id: string;
  fromBusId: number;
  toBusId: number;
  fromName: string;
  toName: string;
  inService: boolean;
  pFromToMw: number;
  qFromToMvar: number;
  pToFromMw: number;
  qToFromMvar: number;
  pLossMw: number;
  qLossMvar: number;
  sFlowMva: number;
  loadingPct: number;
}

export interface AcPowerFlowResult {
  converged: boolean;
  iterations: number;
  errorMessage: string | null;
  sBaseMva: number;
  vBaseKv: number;
  buses: SolvedBusResult[];
  branches: SolvedBranchResult[];
  iterationTrace: NrIterationRecord[];
  yBusReal: number[][];
  yBusImag: number[][];
  finalJacobian: number[][];
  jacobianLabels: string[];
  totalGenMw: number;
  totalGenMvar: number;
  totalLoadMw: number;
  totalLoadMvar: number;
  totalLossMw: number;
  totalLossMvar: number;
  minVoltagePu: number;
  minVoltageBusName: string;
  maxVoltagePu: number;
  maxAngleSpreadDeg: number;
}

export const AC_GRID_PRESETS: AcGridPreset[] = [
  {
    id: 'ieee_5bus',
    label: '5-Bus Stagg & El-Abiad Grid',
    subtitle: '2 generators (Slack + PV), 3 load buses, 7 meshed 132 kV π-lines',
    sBaseMva: 100,
    vBaseKv: 132,
    buses: [
      { id: 1, name: 'Bus 1 North', type: 'Slack', vSetPu: 1.06, angleSetDeg: 0, pGenMw: 0, qGenMvar: 0, pLoadMw: 0, qLoadMvar: 0, qMinMvar: -150, qMaxMvar: 200, shuntMvar: 0, xPos: 15, yPos: 26 },
      { id: 2, name: 'Bus 2 South', type: 'PV', vSetPu: 1.0, angleSetDeg: 0, pGenMw: 40, qGenMvar: 0, pLoadMw: 20, qLoadMvar: 10, qMinMvar: -30, qMaxMvar: 80, shuntMvar: 0, xPos: 15, yPos: 76 },
      { id: 3, name: 'Bus 3 Lake', type: 'PQ', vSetPu: 1.0, angleSetDeg: 0, pGenMw: 0, qGenMvar: 0, pLoadMw: 45, qLoadMvar: 15, qMinMvar: 0, qMaxMvar: 0, shuntMvar: 0, xPos: 54, yPos: 22 },
      { id: 4, name: 'Bus 4 Main', type: 'PQ', vSetPu: 1.0, angleSetDeg: 0, pGenMw: 0, qGenMvar: 0, pLoadMw: 40, qLoadMvar: 5, qMinMvar: 0, qMaxMvar: 0, shuntMvar: 0, xPos: 54, yPos: 76 },
      { id: 5, name: 'Bus 5 Elm', type: 'PQ', vSetPu: 1.0, angleSetDeg: 0, pGenMw: 0, qGenMvar: 0, pLoadMw: 60, qLoadMvar: 10, qMinMvar: 0, qMaxMvar: 0, shuntMvar: 0, xPos: 86, yPos: 50 },
    ],
    branches: [
      { id: 'L1-2', fromBusId: 1, toBusId: 2, rPu: 0.02, xPu: 0.06, bHalfPu: 0.03, tapRatio: 1.0, ratingMva: 140, inService: true },
      { id: 'L1-3', fromBusId: 1, toBusId: 3, rPu: 0.08, xPu: 0.24, bHalfPu: 0.025, tapRatio: 1.0, ratingMva: 90, inService: true },
      { id: 'L2-3', fromBusId: 2, toBusId: 3, rPu: 0.06, xPu: 0.18, bHalfPu: 0.02, tapRatio: 1.0, ratingMva: 90, inService: true },
      { id: 'L2-4', fromBusId: 2, toBusId: 4, rPu: 0.06, xPu: 0.18, bHalfPu: 0.02, tapRatio: 1.0, ratingMva: 90, inService: true },
      { id: 'L2-5', fromBusId: 2, toBusId: 5, rPu: 0.04, xPu: 0.12, bHalfPu: 0.015, tapRatio: 1.0, ratingMva: 100, inService: true },
      { id: 'L3-4', fromBusId: 3, toBusId: 4, rPu: 0.01, xPu: 0.03, bHalfPu: 0.01, tapRatio: 1.0, ratingMva: 110, inService: true },
      { id: 'L4-5', fromBusId: 4, toBusId: 5, rPu: 0.08, xPu: 0.24, bHalfPu: 0.025, tapRatio: 1.0, ratingMva: 90, inService: true },
    ],
  },
  {
    id: 'saadat_3bus',
    label: '3-Bus Exam Benchmark (Saadat)',
    subtitle: 'Compact 3×3 Jacobian grid for verifying hand-worked δ₂, δ₃ & |V₂| iterations',
    sBaseMva: 100,
    vBaseKv: 220,
    buses: [
      { id: 1, name: 'Bus 1 Slack', type: 'Slack', vSetPu: 1.05, angleSetDeg: 0, pGenMw: 0, qGenMvar: 0, pLoadMw: 0, qLoadMvar: 0, qMinMvar: -300, qMaxMvar: 300, shuntMvar: 0, xPos: 18, yPos: 26 },
      { id: 2, name: 'Bus 2 Load', type: 'PQ', vSetPu: 1.0, angleSetDeg: 0, pGenMw: 0, qGenMvar: 0, pLoadMw: 400, qLoadMvar: 250, qMinMvar: 0, qMaxMvar: 0, shuntMvar: 0, xPos: 82, yPos: 50 },
      { id: 3, name: 'Bus 3 Gen', type: 'PV', vSetPu: 1.04, angleSetDeg: 0, pGenMw: 200, qGenMvar: 0, pLoadMw: 0, qLoadMvar: 0, qMinMvar: -100, qMaxMvar: 180, shuntMvar: 0, xPos: 18, yPos: 76 },
    ],
    branches: [
      { id: 'L1-2', fromBusId: 1, toBusId: 2, rPu: 0.02, xPu: 0.04, bHalfPu: 0.0, tapRatio: 1.0, ratingMva: 350, inService: true },
      { id: 'L1-3', fromBusId: 1, toBusId: 3, rPu: 0.01, xPu: 0.03, bHalfPu: 0.0, tapRatio: 1.0, ratingMva: 350, inService: true },
      { id: 'L2-3', fromBusId: 2, toBusId: 3, rPu: 0.0125, xPu: 0.025, bHalfPu: 0.0, tapRatio: 1.0, ratingMva: 350, inService: true },
    ],
  },
  {
    id: 'ring_6bus_tx',
    label: '6-Bus Transmission Ring & Tap TX',
    subtitle: '3 generators, off-nominal tap transformer (1.03 pu) & heavy industrial corridor',
    sBaseMva: 100,
    vBaseKv: 220,
    buses: [
      { id: 1, name: 'Bus 1 Hydro', type: 'Slack', vSetPu: 1.05, angleSetDeg: 0, pGenMw: 0, qGenMvar: 0, pLoadMw: 0, qLoadMvar: 0, qMinMvar: -250, qMaxMvar: 300, shuntMvar: 0, xPos: 14, yPos: 22 },
      { id: 2, name: 'Bus 2 Gas', type: 'PV', vSetPu: 1.03, angleSetDeg: 0, pGenMw: 110, qGenMvar: 0, pLoadMw: 25, qLoadMvar: 10, qMinMvar: -60, qMaxMvar: 120, shuntMvar: 0, xPos: 50, yPos: 18 },
      { id: 3, name: 'Bus 3 Wind', type: 'PV', vSetPu: 1.02, angleSetDeg: 0, pGenMw: 75, qGenMvar: 0, pLoadMw: 20, qLoadMvar: 8, qMinMvar: -50, qMaxMvar: 90, shuntMvar: 0, xPos: 86, yPos: 22 },
      { id: 4, name: 'Bus 4 Metro', type: 'PQ', vSetPu: 1.0, angleSetDeg: 0, pGenMw: 0, qGenMvar: 0, pLoadMw: 95, qLoadMvar: 42, qMinMvar: 0, qMaxMvar: 0, shuntMvar: 15, xPos: 14, yPos: 78 },
      { id: 5, name: 'Bus 5 Steel', type: 'PQ', vSetPu: 1.0, angleSetDeg: 0, pGenMw: 0, qGenMvar: 0, pLoadMw: 120, qLoadMvar: 55, qMinMvar: 0, qMaxMvar: 0, shuntMvar: 0, xPos: 50, yPos: 80 },
      { id: 6, name: 'Bus 6 Port', type: 'PQ', vSetPu: 1.0, angleSetDeg: 0, pGenMw: 0, qGenMvar: 0, pLoadMw: 85, qLoadMvar: 36, qMinMvar: 0, qMaxMvar: 0, shuntMvar: 10, xPos: 86, yPos: 78 },
    ],
    branches: [
      { id: 'L1-2', fromBusId: 1, toBusId: 2, rPu: 0.018, xPu: 0.085, bHalfPu: 0.02, tapRatio: 1.0, ratingMva: 180, inService: true },
      { id: 'L2-3', fromBusId: 2, toBusId: 3, rPu: 0.022, xPu: 0.11, bHalfPu: 0.025, tapRatio: 1.0, ratingMva: 160, inService: true },
      { id: 'TX1-4', fromBusId: 1, toBusId: 4, rPu: 0.008, xPu: 0.065, bHalfPu: 0.0, tapRatio: 1.03, ratingMva: 180, inService: true },
      { id: 'L2-5', fromBusId: 2, toBusId: 5, rPu: 0.025, xPu: 0.125, bHalfPu: 0.02, tapRatio: 1.0, ratingMva: 150, inService: true },
      { id: 'L3-6', fromBusId: 3, toBusId: 6, rPu: 0.024, xPu: 0.12, bHalfPu: 0.02, tapRatio: 1.0, ratingMva: 150, inService: true },
      { id: 'L4-5', fromBusId: 4, toBusId: 5, rPu: 0.016, xPu: 0.08, bHalfPu: 0.015, tapRatio: 1.0, ratingMva: 140, inService: true },
      { id: 'L5-6', fromBusId: 5, toBusId: 6, rPu: 0.02, xPu: 0.095, bHalfPu: 0.015, tapRatio: 1.0, ratingMva: 140, inService: true },
    ],
  },
];

export function solveNewtonRaphsonAcPowerFlow(params: {
  buses: AcBusInput[];
  branches: AcBranchInput[];
  sBaseMva?: number;
  vBaseKv?: number;
  loadScale?: number;
  enforceQLimits?: boolean;
  tolerance?: number;
  maxIterations?: number;
}): AcPowerFlowResult {
  const sBaseMva = params.sBaseMva ?? 100;
  const vBaseKv = params.vBaseKv ?? 132;
  const loadScale = params.loadScale ?? 1.0;
  const enforceQLimits = params.enforceQLimits ?? false;
  const tolerance = params.tolerance ?? 1e-6;
  const maxIterations = params.maxIterations ?? 25;

  const buses = params.buses;
  const n = buses.length;
  const idToIdx = new Map<number, number>();
  buses.forEach((b, idx) => idToIdx.set(b.id, idx));

  const G = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const B = Array.from({ length: n }, () => new Array<number>(n).fill(0));

  // Stamp bus shunts (+ capacitive susceptance in pu)
  buses.forEach((b, i) => {
    B[i][i] += b.shuntMvar / sBaseMva;
  });

  // Stamp active branches into Y_bus = G + jB
  for (const br of params.branches) {
    if (!br.inService) continue;
    const i = idToIdx.get(br.fromBusId);
    const j = idToIdx.get(br.toBusId);
    if (i === undefined || j === undefined || i === j) continue;

    const denom = br.rPu * br.rPu + br.xPu * br.xPu;
    if (denom < 1e-12) continue;

    const gSeries = br.rPu / denom;
    const bSeries = -br.xPu / denom;
    const a = br.tapRatio > 0.1 ? br.tapRatio : 1.0;

    G[i][i] += gSeries / (a * a);
    B[i][i] += bSeries / (a * a) + br.bHalfPu;
    G[j][j] += gSeries;
    B[j][j] += bSeries + br.bHalfPu;

    G[i][j] -= gSeries / a;
    B[i][j] -= bSeries / a;
    G[j][i] -= gSeries / a;
    B[j][i] -= bSeries / a;
  }

  const slackCount = buses.filter((b) => b.type === 'Slack').length;
  if (slackCount !== 1) {
    return {
      converged: false,
      iterations: 0,
      errorMessage: `Network must have exactly 1 Slack bus (currently ${slackCount}).`,
      sBaseMva,
      vBaseKv,
      buses: [],
      branches: [],
      iterationTrace: [],
      yBusReal: G,
      yBusImag: B,
      finalJacobian: [],
      jacobianLabels: [],
      totalGenMw: 0,
      totalGenMvar: 0,
      totalLoadMw: 0,
      totalLoadMvar: 0,
      totalLossMw: 0,
      totalLossMvar: 0,
      minVoltagePu: 1,
      minVoltageBusName: '',
      maxVoltagePu: 1,
      maxAngleSpreadDeg: 0,
    };
  }

  // Initial voltage state (flat start for PQ, setpoint for PV/Slack)
  const vMag = buses.map((b) => (b.type === 'PQ' ? 1.0 : Math.max(0.5, b.vSetPu)));
  const deltaRad = buses.map((b) =>
    b.type === 'Slack' ? (b.angleSetDeg * Math.PI) / 180 : 0
  );

  // Effective bus types (may switch PV -> PQ if reactive limit violated)
  const effTypes: PowerBusType[] = buses.map((b) => b.type);
  const qClamped = buses.map(() => false);
  const qSpecPu = buses.map((b) => (b.qGenMvar - b.qLoadMvar * loadScale) / sBaseMva);
  const pSpecPu = buses.map((b) => (b.pGenMw - b.pLoadMw * loadScale) / sBaseMva);

  const computePQ = (): { pCalc: number[]; qCalc: number[] } => {
    const pCalc = new Array<number>(n).fill(0);
    const qCalc = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) {
      let pSum = 0;
      let qSum = 0;
      for (let k = 0; k < n; k++) {
        const th = deltaRad[i] - deltaRad[k];
        const cosTh = Math.cos(th);
        const sinTh = Math.sin(th);
        pSum += vMag[k] * (G[i][k] * cosTh + B[i][k] * sinTh);
        qSum += vMag[k] * (G[i][k] * sinTh - B[i][k] * cosTh);
      }
      pCalc[i] = vMag[i] * pSum;
      qCalc[i] = vMag[i] * qSum;
    }
    return { pCalc, qCalc };
  };

  const trace: NrIterationRecord[] = [];
  let converged = false;
  let finalJacobian: number[][] = [];
  let jacobianLabels: string[] = [];
  let errorMessage: string | null = null;

  for (let iter = 0; iter <= maxIterations; iter++) {
    const { pCalc, qCalc } = computePQ();

    // Optional PV -> PQ reactive limit check after initial iteration
    let switchedNote = '';
    if (enforceQLimits && iter >= 1) {
      const switchedNames: string[] = [];
      for (let i = 0; i < n; i++) {
        if (effTypes[i] === 'PV') {
          const qGenMvar = qCalc[i] * sBaseMva + buses[i].qLoadMvar * loadScale;
          if (qGenMvar > buses[i].qMaxMvar) {
            effTypes[i] = 'PQ';
            qClamped[i] = true;
            qSpecPu[i] = (buses[i].qMaxMvar - buses[i].qLoadMvar * loadScale) / sBaseMva;
            switchedNames.push(`Bus ${buses[i].id} (Q_max)`);
          } else if (qGenMvar < buses[i].qMinMvar) {
            effTypes[i] = 'PQ';
            qClamped[i] = true;
            qSpecPu[i] = (buses[i].qMinMvar - buses[i].qLoadMvar * loadScale) / sBaseMva;
            switchedNames.push(`Bus ${buses[i].id} (Q_min)`);
          }
        }
      }
      if (switchedNames.length > 0) {
        switchedNote = `PV→PQ clamped: ${switchedNames.join(', ')}`;
      }
    }

    const angleBusIndices: number[] = [];
    const magBusIndices: number[] = [];
    for (let i = 0; i < n; i++) {
      if (effTypes[i] !== 'Slack') angleBusIndices.push(i);
      if (effTypes[i] === 'PQ') magBusIndices.push(i);
    }

    const dP = angleBusIndices.map((i) => pSpecPu[i] - pCalc[i]);
    const dQ = magBusIndices.map((i) => qSpecPu[i] - qCalc[i]);
    const maxDeltaP = dP.length > 0 ? Math.max(...dP.map((v) => Math.abs(v))) : 0;
    const maxDeltaQ = dQ.length > 0 ? Math.max(...dQ.map((v) => Math.abs(v))) : 0;
    const maxMismatch = Math.max(maxDeltaP, maxDeltaQ);

    trace.push({
      iter,
      maxMismatchPu: maxMismatch,
      maxDeltaPPu: maxDeltaP,
      maxDeltaQPu: maxDeltaQ,
      log10Mismatch: Math.log10(Math.max(maxMismatch, 1e-12)),
      voltagesPu: [...vMag],
      anglesDeg: deltaRad.map((r) => (r * 180) / Math.PI),
      note:
        switchedNote ||
        (maxMismatch <= tolerance ? 'Converged below tolerance' : iter === 0 ? 'Initial mismatch' : 'Newton step'),
    });

    // Build exact Jacobian at current operating point
    const nAng = angleBusIndices.length;
    const nMag = magBusIndices.length;
    const dim = nAng + nMag;
    const J = Array.from({ length: dim }, () => new Array<number>(dim).fill(0));
    jacobianLabels = [
      ...angleBusIndices.map((i) => `δ${buses[i].id}`),
      ...magBusIndices.map((i) => `|V${buses[i].id}|`),
    ];

    // J1: dP/ddelta
    for (let r = 0; r < nAng; r++) {
      const i = angleBusIndices[r];
      for (let c = 0; c < nAng; c++) {
        const j = angleBusIndices[c];
        if (i === j) {
          J[r][c] = -qCalc[i] - B[i][i] * vMag[i] * vMag[i];
        } else {
          const th = deltaRad[i] - deltaRad[j];
          J[r][c] = vMag[i] * vMag[j] * (G[i][j] * Math.sin(th) - B[i][j] * Math.cos(th));
        }
      }
    }

    // J2: dP/d|V|
    for (let r = 0; r < nAng; r++) {
      const i = angleBusIndices[r];
      for (let c = 0; c < nMag; c++) {
        const j = magBusIndices[c];
        if (i === j) {
          J[r][nAng + c] = pCalc[i] / Math.max(1e-6, vMag[i]) + G[i][i] * vMag[i];
        } else {
          const th = deltaRad[i] - deltaRad[j];
          J[r][nAng + c] = vMag[i] * (G[i][j] * Math.cos(th) + B[i][j] * Math.sin(th));
        }
      }
    }

    // J3: dQ/ddelta
    for (let r = 0; r < nMag; r++) {
      const i = magBusIndices[r];
      for (let c = 0; c < nAng; c++) {
        const j = angleBusIndices[c];
        if (i === j) {
          J[nAng + r][c] = pCalc[i] - G[i][i] * vMag[i] * vMag[i];
        } else {
          const th = deltaRad[i] - deltaRad[j];
          J[nAng + r][c] = -vMag[i] * vMag[j] * (G[i][j] * Math.cos(th) + B[i][j] * Math.sin(th));
        }
      }
    }

    // J4: dQ/d|V|
    for (let r = 0; r < nMag; r++) {
      const i = magBusIndices[r];
      for (let c = 0; c < nMag; c++) {
        const j = magBusIndices[c];
        if (i === j) {
          J[nAng + r][nAng + c] = qCalc[i] / Math.max(1e-6, vMag[i]) - B[i][i] * vMag[i];
        } else {
          const th = deltaRad[i] - deltaRad[j];
          J[nAng + r][nAng + c] = vMag[i] * (G[i][j] * Math.sin(th) - B[i][j] * Math.cos(th));
        }
      }
    }

    finalJacobian = J;

    if (maxMismatch <= tolerance && !switchedNote) {
      converged = true;
      break;
    }

    if (iter === maxIterations) {
      errorMessage = `Did not converge within ${maxIterations} iterations (final mismatch = ${maxMismatch.toExponential(2)} pu).`;
      break;
    }

    const rhs = [...dP, ...dQ];
    let step: number[];
    try {
      step = solveReal(J, rhs);
    } catch {
      errorMessage = 'Jacobian matrix became singular (check for an islanded bus or voltage collapse).';
      break;
    }

    if (step.some((v) => !Number.isFinite(v) || Math.abs(v) > 2.5)) {
      errorMessage = 'Newton-Raphson step diverged (load exceeds steady-state nose / stability limit).';
      break;
    }

    for (let r = 0; r < nAng; r++) {
      deltaRad[angleBusIndices[r]] += step[r];
    }
    for (let r = 0; r < nMag; r++) {
      vMag[magBusIndices[r]] = Math.max(0.2, vMag[magBusIndices[r]] + step[nAng + r]);
    }
  }

  const { pCalc, qCalc } = computePQ();

  const solvedBuses: SolvedBusResult[] = buses.map((b, i) => {
    const pLoad = b.pLoadMw * loadScale;
    const qLoad = b.qLoadMvar * loadScale;
    const pGen = b.type === 'Slack' ? pCalc[i] * sBaseMva + pLoad : b.pGenMw;
    const qGen =
      b.type === 'Slack' || effTypes[i] === 'PV'
        ? qCalc[i] * sBaseMva + qLoad
        : qClamped[i]
        ? qSpecPu[i] * sBaseMva + qLoad
        : b.qGenMvar;
    const vm = vMag[i];
    const status: SolvedBusResult['status'] =
      vm < 0.95 ? 'low' : vm > 1.05 ? 'high' : 'nominal';

    return {
      id: b.id,
      name: b.name,
      configuredType: b.type,
      effectiveType: effTypes[i],
      qClamped: qClamped[i],
      vMagPu: vm,
      vKv: vm * vBaseKv,
      angleDeg: (deltaRad[i] * 180) / Math.PI,
      pGenMw: pGen,
      qGenMvar: qGen,
      pLoadMw: pLoad,
      qLoadMvar: qLoad,
      pNetPu: pCalc[i],
      qNetPu: qCalc[i],
      status,
    };
  });

  const solvedBranches: SolvedBranchResult[] = params.branches.map((br) => {
    const i = idToIdx.get(br.fromBusId);
    const j = idToIdx.get(br.toBusId);
    const fromName = i !== undefined ? buses[i].name : `Bus ${br.fromBusId}`;
    const toName = j !== undefined ? buses[j].name : `Bus ${br.toBusId}`;

    if (!br.inService || i === undefined || j === undefined) {
      return {
        id: br.id,
        fromBusId: br.fromBusId,
        toBusId: br.toBusId,
        fromName,
        toName,
        inService: false,
        pFromToMw: 0,
        qFromToMvar: 0,
        pToFromMw: 0,
        qToFromMvar: 0,
        pLossMw: 0,
        qLossMvar: 0,
        sFlowMva: 0,
        loadingPct: 0,
      };
    }

    const denom = br.rPu * br.rPu + br.xPu * br.xPu;
    const g = br.rPu / Math.max(1e-12, denom);
    const b = -br.xPu / Math.max(1e-12, denom);
    const a = br.tapRatio > 0.1 ? br.tapRatio : 1.0;

    // Complex voltage phasors Vi and Vj
    const vir = vMag[i] * Math.cos(deltaRad[i]);
    const vii = vMag[i] * Math.sin(deltaRad[i]);
    const vjr = vMag[j] * Math.cos(deltaRad[j]);
    const vji = vMag[j] * Math.sin(deltaRad[j]);

    // Branch admittances with tap ratio on i side:
    // I_ij = (Vi/a - Vj)*(y/a) + Vi*(j*bHalf)
    const diffR = vir / a - vjr;
    const diffI = vii / a - vji;
    const iSeriesFromR = (diffR * g - diffI * b) / a;
    const iSeriesFromI = (diffR * b + diffI * g) / a;
    const iFromR = iSeriesFromR - vii * br.bHalfPu;
    const iFromI = iSeriesFromI + vir * br.bHalfPu;

    // S_ij = Vi * conj(I_ij)
    const pFromPu = vir * iFromR + vii * iFromI;
    const qFromPu = vii * iFromR - vir * iFromI;

    // I_ji = (Vj - Vi/a)*y + Vj*(j*bHalf)
    const iSeriesToR = -diffR * g + diffI * b;
    const iSeriesToI = -diffR * b - diffI * g;
    const iToR = iSeriesToR - vji * br.bHalfPu;
    const iToI = iSeriesToI + vjr * br.bHalfPu;

    const pToPu = vjr * iToR + vji * iToI;
    const qToPu = vji * iToR - vjr * iToI;

    const pFromToMw = pFromPu * sBaseMva;
    const qFromToMvar = qFromPu * sBaseMva;
    const pToFromMw = pToPu * sBaseMva;
    const qToFromMvar = qToPu * sBaseMva;
    const pLossMw = pFromToMw + pToFromMw;
    const qLossMvar = qFromToMvar + qToFromMvar;
    const sFlowMva = Math.max(
      Math.hypot(pFromToMw, qFromToMvar),
      Math.hypot(pToFromMw, qToFromMvar)
    );

    return {
      id: br.id,
      fromBusId: br.fromBusId,
      toBusId: br.toBusId,
      fromName,
      toName,
      inService: true,
      pFromToMw,
      qFromToMvar,
      pToFromMw,
      qToFromMvar,
      pLossMw,
      qLossMvar,
      sFlowMva,
      loadingPct: (sFlowMva / Math.max(1, br.ratingMva)) * 100,
    };
  });

  const totalGenMw = solvedBuses.reduce((s, b) => s + b.pGenMw, 0);
  const totalGenMvar = solvedBuses.reduce((s, b) => s + b.qGenMvar, 0);
  const totalLoadMw = solvedBuses.reduce((s, b) => s + b.pLoadMw, 0);
  const totalLoadMvar = solvedBuses.reduce((s, b) => s + b.qLoadMvar, 0);
  const totalLossMw = solvedBranches.reduce((s, br) => s + br.pLossMw, 0);
  const totalLossMvar = solvedBranches.reduce((s, br) => s + br.qLossMvar, 0);

  let minBus = solvedBuses[0];
  let maxV = solvedBuses[0]?.vMagPu ?? 1;
  let minAng = solvedBuses[0]?.angleDeg ?? 0;
  let maxAng = solvedBuses[0]?.angleDeg ?? 0;
  for (const b of solvedBuses) {
    if (b.vMagPu < minBus.vMagPu) minBus = b;
    if (b.vMagPu > maxV) maxV = b.vMagPu;
    if (b.angleDeg < minAng) minAng = b.angleDeg;
    if (b.angleDeg > maxAng) maxAng = b.angleDeg;
  }

  return {
    converged,
    iterations: Math.max(0, trace.length - 1),
    errorMessage,
    sBaseMva,
    vBaseKv,
    buses: solvedBuses,
    branches: solvedBranches,
    iterationTrace: trace,
    yBusReal: G,
    yBusImag: B,
    finalJacobian,
    jacobianLabels,
    totalGenMw,
    totalGenMvar,
    totalLoadMw,
    totalLoadMvar,
    totalLossMw,
    totalLossMvar,
    minVoltagePu: minBus?.vMagPu ?? 1,
    minVoltageBusName: minBus?.name ?? '',
    maxVoltagePu: maxV,
    maxAngleSpreadDeg: maxAng - minAng,
  };
}
