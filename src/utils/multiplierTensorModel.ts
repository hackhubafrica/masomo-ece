export type BinaryBit = 0 | 1;

export type MultiplierStageId =
  | 'cells_adders'
  | 'array_multiplier'
  | 'wallace_pipeline'
  | 'tensor_core'
  | 'exaflop_cluster';

export type MultiplierArchMode =
  | 'array'
  | 'carry_save'
  | 'wallace_tree'
  | 'pipelined_wallace';

export interface SixTransistorAndResult {
  a: BinaryBit;
  b: BinaryBit;
  nandOut: BinaryBit;
  output: BinaryBit;
  pmosAConducting: boolean;
  pmosBConducting: boolean;
  nmosAConducting: boolean;
  nmosBConducting: boolean;
  invPmosConducting: boolean;
  invNmosConducting: boolean;
  outputRail: '1V Rail (VDD)' | '0V Rail (GND)';
  delayPs: number;
  transistorCount: 6;
}

export interface HalfAdderResult {
  a: BinaryBit;
  b: BinaryBit;
  sum: BinaryBit;
  carry: BinaryBit;
  criticalPathGates: number;
  delayPs: number;
}

export interface FullAdderResult {
  a: BinaryBit;
  b: BinaryBit;
  cIn: BinaryBit;
  ha1Sum: BinaryBit;
  ha1Carry: BinaryBit;
  ha2Carry: BinaryBit;
  sum: BinaryBit;
  cOut: BinaryBit;
  criticalPathGates: number;
  delayPs: number;
}

export interface ArrayRowResult {
  rowIndex: number;
  multiplierBit: BinaryBit;
  partialProductBits: BinaryBit[]; // LSB -> MSB (length N)
  shiftedPartialValue: number;
  adderInputsA: BinaryBit[]; // N bits from previous sum (or shifted row 0)
  adderInputsB: BinaryBit[]; // N bits from partial product row
  adderCarries: BinaryBit[]; // carry out of each bit column (length N)
  adderSums: BinaryBit[]; // sum out of each bit column (length N)
}

export interface ArrayScalingMetrics {
  bitWidth: 4 | 8 | 16 | 32;
  partialBlocks: number;
  additionBlocks: number;
  andGates: number;
  halfAdders: number;
  fullAdders: number;
  totalLogicGates: number;
  transistorCount: number;
  criticalPathGates: number;
  criticalPathPs: number;
  clockPeriodPs: number;
  cyclesPerMultiply: number;
  multipliesPerSecond: number;
}

export interface ArrayMultiplierResult {
  bitWidth: 4 | 8;
  a: number;
  b: number;
  product: number;
  aBits: BinaryBit[]; // LSB -> MSB
  bBits: BinaryBit[]; // LSB -> MSB
  productBits: BinaryBit[]; // LSB -> MSB (length 2*N)
  rows: ArrayRowResult[];
  metrics: ArrayScalingMetrics;
  scalingComparison: ArrayScalingMetrics[];
}

export interface WallaceDotItem {
  id: string;
  roundIndex: number;
  weight: number;
  slotIndex: number;
  bit: BinaryBit;
  source: string;
  reducedBy?: 'fa' | 'ha' | 'pass';
  producedByGateId?: string;
  consumedByGateId?: string;
}

export interface WallaceCompressorNode {
  id: string;
  roundIndex: number; // output round index (>= 1)
  weight: number; // column w consumed in (roundIndex - 1)
  type: 'fa' | 'ha' | 'pass';
  inputDotIds: string[];
  inputBits: BinaryBit[];
  inputSources: string[];
  sumBit: BinaryBit;
  carryBit: BinaryBit;
  sumTargetDotId: string;
  carryTargetDotId: string | null;
  bracketSlotStart: number;
  bracketSlotEnd: number;
}

export interface WallaceRound {
  roundIndex: number;
  label: string;
  totalBits: number;
  maxColumnHeight: number;
  fullAddersUsed: number;
  halfAddersUsed: number;
  columns: WallaceDotItem[][]; // indexed by bit weight 0 .. 2*N-1
  compressors: WallaceCompressorNode[]; // gates bridging (roundIndex - 1) -> roundIndex
}

export interface PipelineQueueEntry {
  id: string;
  label: string;
  a: number;
  b: number;
  product: number;
}

export interface PipelineCycleSnapshot {
  cycle: number;
  stageSlots: (PipelineQueueEntry | null)[]; // 5 stages: [S1_PP, S2_W1, S3_W2, S4_CSA, S5_CPA]
  completedThisCycle: PipelineQueueEntry | null;
  totalCompleted: number;
}

export interface WallacePipelineComparison {
  mode: MultiplierArchMode;
  bitWidth: 4 | 8;
  boothEnabled: boolean;
  claEnabled: boolean;
  effectivePartialRows: number;
  stageCount: number;
  criticalPathGates: number;
  stageDelayPs: number;
  totalLatencyPs: number;
  clockPeriodPs: number;
  latencyCycles: number;
  throughputOpsPerCycle: number;
  multipliesPerSecond: number;
  wallaceRounds: WallaceRound[];
  finalCsaSumBits: BinaryBit[];
  finalCsaCarryBits: BinaryBit[];
  finalSumValue: number;
  finalCarryValue: number;
  finalProduct: number;
  pipelineTimeline: PipelineCycleSnapshot[];
}

export interface TensorCore4x4Result {
  a: number[][]; // 4x4
  b: number[][]; // 4x4
  c: number[][]; // 4x4
  d: number[][]; // 4x4 = A*B + C
  cubes: number[][][]; // [row][col][k] = A[row][k]*B[k][col]
  scalarMultiplyCount: number;
  scalarAddCount: number;
  totalOps: number;
}

export type TensorPrecisionMode = 'fp8_sparse' | 'fp16' | 'bf16' | 'fp32';

export interface ClusterScalingResult {
  precision: TensorPrecisionMode;
  opsPerTensorCorePerCycle: number;
  tensorCoreTflopsPerChip: number;
  tensorCorePflopsPerChip: number;
  cudaCoreTflopsPerChip: number;
  cudaSharePercent: number;
  totalChipPflops: number;
  clusterExaflops: number;
  clusterPflops: number;
  totalClusterTransistorsB: number;
  totalClusterCostUsd: number;
  manhattanBlanketMultiple: number;
  towerHeightMeters: number;
}

export function toBitsLSB(value: number, width: number): BinaryBit[] {
  const masked = value & ((1 << width) - 1);
  const out: BinaryBit[] = [];
  for (let i = 0; i < width; i += 1) {
    out.push(((masked >> i) & 1) === 1 ? 1 : 0);
  }
  return out;
}

export function formatBitsMSB(bitsLSB: BinaryBit[]): string {
  return [...bitsLSB].reverse().join('');
}

export function solveSixTransistorAndCell(
  a: BinaryBit,
  b: BinaryBit,
  gateDelayPs = 20
): SixTransistorAndResult {
  const pmosAConducting = a === 0;
  const pmosBConducting = b === 0;
  const nmosAConducting = a === 1;
  const nmosBConducting = b === 1;
  const nandOut: BinaryBit = a === 1 && b === 1 ? 0 : 1;
  const invPmosConducting = nandOut === 0;
  const invNmosConducting = nandOut === 1;
  const output: BinaryBit = a === 1 && b === 1 ? 1 : 0;

  return {
    a,
    b,
    nandOut,
    output,
    pmosAConducting,
    pmosBConducting,
    nmosAConducting,
    nmosBConducting,
    invPmosConducting,
    invNmosConducting,
    outputRail: output === 1 ? '1V Rail (VDD)' : '0V Rail (GND)',
    delayPs: gateDelayPs,
    transistorCount: 6,
  };
}

export function solveHalfAdder(
  a: BinaryBit,
  b: BinaryBit,
  gateDelayPs = 20
): HalfAdderResult {
  const sum: BinaryBit = a ^ b ? 1 : 0;
  const carry: BinaryBit = a === 1 && b === 1 ? 1 : 0;
  return {
    a,
    b,
    sum,
    carry,
    criticalPathGates: 1,
    delayPs: gateDelayPs,
  };
}

export function solveFullAdder(
  a: BinaryBit,
  b: BinaryBit,
  cIn: BinaryBit,
  gateDelayPs = 20
): FullAdderResult {
  const ha1Sum: BinaryBit = a ^ b ? 1 : 0;
  const ha1Carry: BinaryBit = a === 1 && b === 1 ? 1 : 0;
  const sum: BinaryBit = ha1Sum ^ cIn ? 1 : 0;
  const ha2Carry: BinaryBit = ha1Sum === 1 && cIn === 1 ? 1 : 0;
  const cOut: BinaryBit = ha1Carry === 1 || ha2Carry === 1 ? 1 : 0;
  return {
    a,
    b,
    cIn,
    ha1Sum,
    ha1Carry,
    ha2Carry,
    sum,
    cOut,
    criticalPathGates: 3,
    delayPs: 3 * gateDelayPs,
  };
}

export function computeArrayScalingMetrics(
  bitWidth: 4 | 8 | 16 | 32,
  gateDelayPs = 20,
  clockGhz = 2.0
): ArrayScalingMetrics {
  const partialBlocks = bitWidth;
  const additionBlocks = bitWidth - 1;
  const ppAndGates = bitWidth * bitWidth;
  const halfAdders = additionBlocks;
  const fullAdders = additionBlocks * (bitWidth - 1);

  // Standard cell counts: HA = 1 XOR + 1 AND (2 gates); FA = 2 XOR + 2 AND + 1 OR (5 gates)
  const andGates = ppAndGates + halfAdders + fullAdders * 2;
  const xorGates = halfAdders + fullAdders * 2;
  const orGates = fullAdders;
  const totalLogicGates = andGates + xorGates + orGates;

  // FinFET standard cells: AND = 6T, OR = 6T, XOR = 10T (matches 8-bit 2,358T & 32-bit 43,158T)
  const transistorCount = andGates * 6 + orGates * 6 + xorGates * 10;

  // Zigzag critical path: 6*N - 7 gates (4-bit: 17, 8-bit: 41, 16-bit: 89, 32-bit: 185)
  const criticalPathGates = 6 * bitWidth - 7;
  const criticalPathPs = criticalPathGates * gateDelayPs;
  const clockPeriodPs = 1000 / Math.max(0.1, clockGhz);
  const cyclesPerMultiply = Math.max(1, Math.ceil(criticalPathPs / clockPeriodPs));
  const multipliesPerSecond = (clockGhz * 1e9) / cyclesPerMultiply;

  return {
    bitWidth,
    partialBlocks,
    additionBlocks,
    andGates,
    halfAdders,
    fullAdders,
    totalLogicGates,
    transistorCount,
    criticalPathGates,
    criticalPathPs,
    clockPeriodPs,
    cyclesPerMultiply,
    multipliesPerSecond,
  };
}

export function solveArrayMultiplier(
  rawA: number,
  rawB: number,
  bitWidth: 4 | 8,
  gateDelayPs = 20,
  clockGhz = 2.0
): ArrayMultiplierResult {
  const mask = (1 << bitWidth) - 1;
  const a = rawA & mask;
  const b = rawB & mask;
  const aBits = toBitsLSB(a, bitWidth);
  const bBits = toBitsLSB(b, bitWidth);

  const rows: ArrayRowResult[] = [];
  let runningSumBits: BinaryBit[] = new Array<BinaryBit>(bitWidth).fill(0);

  for (let rowIdx = 0; rowIdx < bitWidth; rowIdx += 1) {
    const bBit = bBits[rowIdx];
    const ppBits: BinaryBit[] = aBits.map((aBit) => (aBit === 1 && bBit === 1 ? 1 : 0));
    const ppVal = ppBits.reduce<number>((acc, bit, col) => acc + (bit << col), 0);

    if (rowIdx === 0) {
      runningSumBits = [...ppBits];
      rows.push({
        rowIndex: rowIdx,
        multiplierBit: bBit,
        partialProductBits: ppBits,
        shiftedPartialValue: ppVal,
        adderInputsA: new Array<BinaryBit>(bitWidth).fill(0),
        adderInputsB: ppBits,
        adderCarries: new Array<BinaryBit>(bitWidth).fill(0),
        adderSums: ppBits,
      });
    } else {
      // Shift previous sum right by 1 (bringing in 0 at MSB? Wait: previous row had carryOut as MSB!)
      const prevRow = rows[rowIdx - 1];
      const prevCarryOut: BinaryBit = prevRow.adderCarries[bitWidth - 1] ?? 0;
      const adderA: BinaryBit[] = [
        ...runningSumBits.slice(1),
        rowIdx === 1 ? 0 : prevCarryOut,
      ];
      const adderB: BinaryBit[] = [...ppBits];
      const carries: BinaryBit[] = [];
      const sums: BinaryBit[] = [];

      let carry: BinaryBit = 0;
      for (let col = 0; col < bitWidth; col += 1) {
        if (col === 0) {
          const ha = solveHalfAdder(adderA[col], adderB[col], gateDelayPs);
          sums.push(ha.sum);
          carries.push(ha.carry);
          carry = ha.carry;
        } else {
          const fa = solveFullAdder(adderA[col], adderB[col], carry, gateDelayPs);
          sums.push(fa.sum);
          carries.push(fa.cOut);
          carry = fa.cOut;
        }
      }

      runningSumBits = sums;
      rows.push({
        rowIndex: rowIdx,
        multiplierBit: bBit,
        partialProductBits: ppBits,
        shiftedPartialValue: ppVal << rowIdx,
        adderInputsA: adderA,
        adderInputsB: adderB,
        adderCarries: carries,
        adderSums: sums,
      });
    }
  }

  const product = a * b;
  const productBits = toBitsLSB(product, bitWidth * 2);

  return {
    bitWidth,
    a,
    b,
    product,
    aBits,
    bBits,
    productBits,
    rows,
    metrics: computeArrayScalingMetrics(bitWidth, gateDelayPs, clockGhz),
    scalingComparison: ([4, 8, 16, 32] as const).map((w) =>
      computeArrayScalingMetrics(w, gateDelayPs, clockGhz)
    ),
  };
}

export function buildWallaceReductionRounds(
  rawA: number,
  rawB: number,
  bitWidth: 4 | 8
): {
  rounds: WallaceRound[];
  finalSumBits: BinaryBit[];
  finalCarryBits: BinaryBit[];
  finalSumValue: number;
  finalCarryValue: number;
  finalProduct: number;
} {
  const mask = (1 << bitWidth) - 1;
  const a = rawA & mask;
  const b = rawB & mask;
  const aBits = toBitsLSB(a, bitWidth);
  const bBits = toBitsLSB(b, bitWidth);
  const totalCols = bitWidth * 2;

  let cols: WallaceDotItem[][] = Array.from({ length: totalCols }, () => []);
  for (let r = 0; r < bitWidth; r += 1) {
    for (let c = 0; c < bitWidth; c += 1) {
      const bit: BinaryBit = aBits[c] === 1 && bBits[r] === 1 ? 1 : 0;
      const w = r + c;
      cols[w].push({
        id: `pp-r${r}-c${c}`,
        roundIndex: 0,
        weight: w,
        slotIndex: cols[w].length,
        bit,
        source: `a${c}·b${r}`,
      });
    }
  }

  const countDots = (cList: WallaceDotItem[][]) =>
    cList.reduce((acc, col) => acc + col.length, 0);
  const maxColHeight = (cList: WallaceDotItem[][]) =>
    cList.reduce((maxH, col) => Math.max(maxH, col.length), 0);

  const rounds: WallaceRound[] = [
    {
      roundIndex: 0,
      label: 'Stage 0 · Partial Product Matrix',
      totalBits: countDots(cols),
      maxColumnHeight: maxColHeight(cols),
      fullAddersUsed: 0,
      halfAddersUsed: 0,
      columns: cols.map((col) => col.map((d) => ({ ...d }))),
      compressors: [],
    },
  ];

  let roundIdx = 1;
  while (cols.some((col) => col.length > 2) && roundIdx < 8) {
    const nextCols: WallaceDotItem[][] = Array.from({ length: totalCols }, () => []);
    const compressors: WallaceCompressorNode[] = [];
    let faUsed = 0;
    let haUsed = 0;
    let passUsed = 0;

    for (let w = 0; w < totalCols; w += 1) {
      const col = cols[w];
      let idx = 0;

      while (col.length - idx >= 3) {
        const d1 = col[idx];
        const d2 = col[idx + 1];
        const d3 = col[idx + 2];
        const startSlot = idx;
        const endSlot = idx + 2;
        idx += 3;
        faUsed += 1;
        const fa = solveFullAdder(d1.bit, d2.bit, d3.bit);
        const gateId = `gate-r${roundIdx}-w${w}-fa${faUsed}`;
        const sumDotId = `r${roundIdx}-w${w}-fa-s-${faUsed}`;
        const carryDotId = w + 1 < totalCols ? `r${roundIdx}-w${w + 1}-fa-c-${faUsed}` : null;

        d1.consumedByGateId = gateId;
        d2.consumedByGateId = gateId;
        d3.consumedByGateId = gateId;

        nextCols[w].push({
          id: sumDotId,
          roundIndex: roundIdx,
          weight: w,
          slotIndex: nextCols[w].length,
          bit: fa.sum,
          source: `FA(${d1.bit},${d2.bit},${d3.bit}) Sum`,
          reducedBy: 'fa',
          producedByGateId: gateId,
        });

        if (carryDotId) {
          nextCols[w + 1].push({
            id: carryDotId,
            roundIndex: roundIdx,
            weight: w + 1,
            slotIndex: nextCols[w + 1].length,
            bit: fa.cOut,
            source: `FA(2^${w}) Carry`,
            reducedBy: 'fa',
            producedByGateId: gateId,
          });
        }

        compressors.push({
          id: gateId,
          roundIndex: roundIdx,
          weight: w,
          type: 'fa',
          inputDotIds: [d1.id, d2.id, d3.id],
          inputBits: [d1.bit, d2.bit, d3.bit],
          inputSources: [d1.source, d2.source, d3.source],
          sumBit: fa.sum,
          carryBit: fa.cOut,
          sumTargetDotId: sumDotId,
          carryTargetDotId: carryDotId,
          bracketSlotStart: startSlot,
          bracketSlotEnd: endSlot,
        });
      }

      if (col.length - idx === 2 && nextCols[w].length > 0) {
        const d1 = col[idx];
        const d2 = col[idx + 1];
        const startSlot = idx;
        const endSlot = idx + 1;
        idx += 2;
        haUsed += 1;
        const ha = solveHalfAdder(d1.bit, d2.bit);
        const gateId = `gate-r${roundIdx}-w${w}-ha${haUsed}`;
        const sumDotId = `r${roundIdx}-w${w}-ha-s-${haUsed}`;
        const carryDotId = w + 1 < totalCols ? `r${roundIdx}-w${w + 1}-ha-c-${haUsed}` : null;

        d1.consumedByGateId = gateId;
        d2.consumedByGateId = gateId;

        nextCols[w].push({
          id: sumDotId,
          roundIndex: roundIdx,
          weight: w,
          slotIndex: nextCols[w].length,
          bit: ha.sum,
          source: `HA(${d1.bit},${d2.bit}) Sum`,
          reducedBy: 'ha',
          producedByGateId: gateId,
        });

        if (carryDotId) {
          nextCols[w + 1].push({
            id: carryDotId,
            roundIndex: roundIdx,
            weight: w + 1,
            slotIndex: nextCols[w + 1].length,
            bit: ha.carry,
            source: `HA(2^${w}) Carry`,
            reducedBy: 'ha',
            producedByGateId: gateId,
          });
        }

        compressors.push({
          id: gateId,
          roundIndex: roundIdx,
          weight: w,
          type: 'ha',
          inputDotIds: [d1.id, d2.id],
          inputBits: [d1.bit, d2.bit],
          inputSources: [d1.source, d2.source],
          sumBit: ha.sum,
          carryBit: ha.carry,
          sumTargetDotId: sumDotId,
          carryTargetDotId: carryDotId,
          bracketSlotStart: startSlot,
          bracketSlotEnd: endSlot,
        });
      }

      while (idx < col.length) {
        const passItem = col[idx];
        const slot = idx;
        idx += 1;
        passUsed += 1;
        const gateId = `gate-r${roundIdx}-w${w}-pass${passUsed}`;
        const targetDotId = `r${roundIdx}-w${w}-pass-${idx}`;
        passItem.consumedByGateId = gateId;

        nextCols[w].push({
          ...passItem,
          id: targetDotId,
          roundIndex: roundIdx,
          weight: w,
          slotIndex: nextCols[w].length,
          reducedBy: 'pass',
          producedByGateId: gateId,
          consumedByGateId: undefined,
        });

        compressors.push({
          id: gateId,
          roundIndex: roundIdx,
          weight: w,
          type: 'pass',
          inputDotIds: [passItem.id],
          inputBits: [passItem.bit],
          inputSources: [passItem.source],
          sumBit: passItem.bit,
          carryBit: 0,
          sumTargetDotId: targetDotId,
          carryTargetDotId: null,
          bracketSlotStart: slot,
          bracketSlotEnd: slot,
        });
      }
    }

    rounds.push({
      roundIndex: roundIdx,
      label: `Stage ${roundIdx} · 3:2 Compression`,
      totalBits: countDots(nextCols),
      maxColumnHeight: maxColHeight(nextCols),
      fullAddersUsed: faUsed,
      halfAddersUsed: haUsed,
      columns: nextCols.map((col) => col.map((d) => ({ ...d }))),
      compressors,
    });

    cols = nextCols;
    roundIdx += 1;
  }

  for (let r = 1; r < rounds.length; r += 1) {
    const gateByInputDot = new Map<string, string>();
    for (const comp of rounds[r].compressors) {
      for (const dotId of comp.inputDotIds) {
        gateByInputDot.set(dotId, comp.id);
      }
    }
    for (const col of rounds[r - 1].columns) {
      for (const dot of col) {
        dot.consumedByGateId = gateByInputDot.get(dot.id);
      }
    }
  }

  const finalSumBits: BinaryBit[] = [];
  const finalCarryBits: BinaryBit[] = [];
  let finalSumValue = 0;
  let finalCarryValue = 0;
  for (let w = 0; w < totalCols; w += 1) {
    const sBit: BinaryBit = cols[w][0]?.bit ?? 0;
    const cBit: BinaryBit = cols[w][1]?.bit ?? 0;
    finalSumBits.push(sBit);
    finalCarryBits.push(cBit);
    finalSumValue += sBit << w;
    finalCarryValue += cBit << w;
  }

  return {
    rounds,
    finalSumBits,
    finalCarryBits,
    finalSumValue,
    finalCarryValue,
    finalProduct: a * b,
  };
}

export function solveWallaceAndPipeline(
  rawA: number,
  rawB: number,
  bitWidth: 4 | 8,
  mode: MultiplierArchMode,
  gateDelayPs = 20,
  clockGhz = 2.0,
  boothEnabled = false,
  claEnabled = false,
  queue: PipelineQueueEntry[]
): WallacePipelineComparison {
  const {
    rounds,
    finalSumBits,
    finalCarryBits,
    finalSumValue,
    finalCarryValue,
    finalProduct,
  } = buildWallaceReductionRounds(rawA, rawB, bitWidth);

  const effectivePartialRows = boothEnabled ? Math.ceil(bitWidth / 2) : bitWidth;
  const baseArrayMetrics = computeArrayScalingMetrics(bitWidth, gateDelayPs, clockGhz);

  let criticalPathGates = baseArrayMetrics.criticalPathGates;
  let stageCount = 1;

  if (mode === 'carry_save') {
    // Diagonal carries skip internal ripples until final CPA
    const reductionGates = (effectivePartialRows - 1) * 3;
    const cpaGates = claEnabled
      ? Math.max(4, Math.ceil(Math.log2(bitWidth * 2)) * 2 + 2)
      : bitWidth * 2 + 2;
    criticalPathGates = 1 + reductionGates + cpaGates;
    stageCount = 1;
  } else if (mode === 'wallace_tree') {
    const treeDepth = Math.max(2, Math.ceil(Math.log(effectivePartialRows) / Math.log(1.5)));
    const cpaGates = claEnabled
      ? Math.max(4, Math.ceil(Math.log2(bitWidth * 2)) * 2 + 2)
      : bitWidth * 2;
    criticalPathGates = 1 + treeDepth * 3 + cpaGates;
    stageCount = 1;
  } else if (mode === 'pipelined_wallace') {
    const treeDepth = Math.max(2, Math.ceil(Math.log(effectivePartialRows) / Math.log(1.5)));
    const cpaGates = claEnabled
      ? Math.max(4, Math.ceil(Math.log2(bitWidth * 2)) * 2 + 2)
      : bitWidth * 2;
    criticalPathGates = 1 + treeDepth * 3 + cpaGates;
    stageCount = 5;
  }

  const clockPeriodPs = 1000 / Math.max(0.1, clockGhz);
  const totalLatencyPs = criticalPathGates * gateDelayPs;
  const stageDelayPs =
    mode === 'pipelined_wallace' ? totalLatencyPs / stageCount : totalLatencyPs;
  const latencyCycles =
    mode === 'pipelined_wallace'
      ? stageCount
      : Math.max(1, Math.ceil(totalLatencyPs / clockPeriodPs));
  const throughputOpsPerCycle =
    mode === 'pipelined_wallace' ? 1 : Number((1 / latencyCycles).toFixed(3));
  const multipliesPerSecond =
    mode === 'pipelined_wallace'
      ? clockGhz * 1e9
      : (clockGhz * 1e9) / latencyCycles;

  // Simulate up to 10 clock cycles for the 5-stage pipeline timeline
  const totalCycles = Math.max(8, queue.length + 5);
  const pipelineTimeline: PipelineCycleSnapshot[] = [];
  let completedCount = 0;

  if (mode === 'pipelined_wallace') {
    const slots: (PipelineQueueEntry | null)[] = [null, null, null, null, null];
    for (let cycle = 1; cycle <= totalCycles; cycle += 1) {
      const completed = slots[4];
      if (completed) completedCount += 1;
      for (let s = 4; s >= 1; s -= 1) {
        slots[s] = slots[s - 1];
      }
      slots[0] = queue[cycle - 1] ?? null;
      pipelineTimeline.push({
        cycle,
        stageSlots: [...slots],
        completedThisCycle: completed,
        totalCompleted: completedCount,
      });
    }
  } else {
    // Non-pipelined: each item occupies the combinational circuit for `latencyCycles` cycles
    let itemIdx = 0;
    let remainingForCurrent = queue.length > 0 ? latencyCycles : 0;
    for (let cycle = 1; cycle <= totalCycles; cycle += 1) {
      const currentItem = queue[itemIdx] ?? null;
      let completed: PipelineQueueEntry | null = null;
      if (currentItem) {
        remainingForCurrent -= 1;
        if (remainingForCurrent <= 0) {
          completed = currentItem;
          completedCount += 1;
          itemIdx += 1;
          remainingForCurrent = queue[itemIdx] ? latencyCycles : 0;
        }
      }
      pipelineTimeline.push({
        cycle,
        stageSlots: [currentItem, null, null, null, null],
        completedThisCycle: completed,
        totalCompleted: completedCount,
      });
    }
  }

  return {
    mode,
    bitWidth,
    boothEnabled,
    claEnabled,
    effectivePartialRows,
    stageCount,
    criticalPathGates,
    stageDelayPs,
    totalLatencyPs,
    clockPeriodPs,
    latencyCycles,
    throughputOpsPerCycle,
    multipliesPerSecond,
    wallaceRounds: rounds,
    finalCsaSumBits: finalSumBits,
    finalCsaCarryBits: finalCarryBits,
    finalSumValue,
    finalCarryValue,
    finalProduct,
    pipelineTimeline,
  };
}

export function solveTensorCore4x4(
  a: number[][],
  b: number[][],
  c: number[][]
): TensorCore4x4Result {
  const cubes: number[][][] = [];
  const d: number[][] = [];

  for (let r = 0; r < 4; r += 1) {
    const dRow: number[] = [];
    const cubeRow: number[][] = [];
    for (let col = 0; col < 4; col += 1) {
      const products: number[] = [];
      let sum = c[r]?.[col] ?? 0;
      for (let k = 0; k < 4; k += 1) {
        const prod = (a[r]?.[k] ?? 0) * (b[k]?.[col] ?? 0);
        products.push(prod);
        sum += prod;
      }
      cubeRow.push(products);
      dRow.push(sum);
    }
    cubes.push(cubeRow);
    d.push(dRow);
  }

  return {
    a,
    b,
    c,
    d,
    cubes,
    scalarMultiplyCount: 64,
    scalarAddCount: 64,
    totalOps: 128,
  };
}

export function computeClusterScaling(params: {
  precision: TensorPrecisionMode;
  tensorCoresPerChip: number;
  cudaCoresPerChip: number;
  clockGhz: number;
  chipsInCluster: number;
  transistorsPerChipB: number;
  chipCostUsd: number;
}): ClusterScalingResult {
  const {
    precision,
    tensorCoresPerChip,
    cudaCoresPerChip,
    clockGhz,
    chipsInCluster,
    transistorsPerChipB,
    chipCostUsd,
  } = params;

  // Baseline FP16 16x16x8 MAC = 4,096 ops/cycle; FP8 sparse = 2x (8,192? Wait: transcript states 4,096 ops/cycle * 528 * 1.82GHz ~= 3.93 PFLOPS ~= 4 PFLOPS FP8 sparse, and half at FP16!)
  // Let's preserve exact transcript math: 4,096 ops/cycle at FP8 sparse (~3.93 PFLOPS), 2,048 ops/cycle at FP16/BF16 (~1.97 PFLOPS), 1,024 ops/cycle at TF32/FP32 (~0.98 PFLOPS).
  const opsPerTensorCorePerCycle =
    precision === 'fp8_sparse'
      ? 4096
      : precision === 'fp16' || precision === 'bf16'
      ? 2048
      : 1024;

  const tensorOpsPerSec = tensorCoresPerChip * opsPerTensorCorePerCycle * clockGhz * 1e9;
  const tensorCoreTflopsPerChip = tensorOpsPerSec / 1e12;
  const tensorCorePflopsPerChip = tensorOpsPerSec / 1e15;

  // CUDA cores: 2 FLOPs (1 mul + 1 add) per cycle at FP32
  const cudaOpsPerSec = cudaCoresPerChip * 2 * clockGhz * 1e9;
  const cudaCoreTflopsPerChip = cudaOpsPerSec / 1e12;
  const cudaCorePflopsPerChip = cudaOpsPerSec / 1e15;

  const totalChipPflops = tensorCorePflopsPerChip + cudaCorePflopsPerChip;
  const cudaSharePercent =
    totalChipPflops > 0 ? (cudaCorePflopsPerChip / totalChipPflops) * 100 : 0;

  const clusterPflops = totalChipPflops * chipsInCluster;
  const clusterExaflops = clusterPflops / 1000;

  // Paper volume benchmark from transcript:
  // 1 ExaFLOP (1e18 ops) at 100 problems/page = 1e16 pages.
  // Manhattan area ~= 59.1 km^2; 1 ExaFLOP blankets Manhattan at 2x tallest skyscraper (~1,082 m).
  const manhattanBlanketMultiple = clusterExaflops * 2;
  const towerHeightMeters = clusterExaflops * 1082;

  return {
    precision,
    opsPerTensorCorePerCycle,
    tensorCoreTflopsPerChip,
    tensorCorePflopsPerChip,
    cudaCoreTflopsPerChip,
    cudaSharePercent,
    totalChipPflops,
    clusterExaflops,
    clusterPflops,
    totalClusterTransistorsB: transistorsPerChipB * chipsInCluster,
    totalClusterCostUsd: chipCostUsd * chipsInCluster,
    manhattanBlanketMultiple,
    towerHeightMeters,
  };
}
