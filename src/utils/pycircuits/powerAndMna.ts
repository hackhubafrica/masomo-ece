// Pure TypeScript port of PyCircuits power electronics & MNA solvers:
// - Open-loop Buck converter (`buck.py`)
// - Closed-loop sampled PID Buck converter (`closed_loop.py`)
// - Parameter sweep (`sweep.py`)
// - Modified Nodal Analysis transient circuit solver with Newton-Raphson diodes & PWL switches (`mna.py`)

import { solveReal } from './linalg';

// ============================================================================
// 1. BUCK CONVERTER (OPEN-LOOP, CLOSED-LOOP PID, PARAMETER SWEEP)
// ============================================================================

export interface BuckConfig {
  inputVoltage: number;
  dutyCycle: number;
  switchingFrequency: number;
  inductance: number;
  capacitance: number;
  loadResistance: number;
  timeStep: number;
  stopTime: number;
  initialInductorCurrent?: number;
  initialCapacitorVoltage?: number;
}

export interface BuckResult {
  time: number[];
  inductorCurrent: number[];
  outputVoltage: number[];
  dutyCycle: number[];
  switchOn: boolean[];
  steadyRippleV: number;
  finalVoltage: number;
  peakCurrentA: number;
  dcmFraction: number;
}

export interface BuckPIDControllerConfig {
  kp: number;
  ki: number;
  kd: number;
  sampleTime: number;
  dutyMin: number;
  dutyMax: number;
}

export interface BuckReferenceConfig {
  initialVoltage: number;
  finalVoltage: number;
  stepTime: number;
}

export interface ClosedLoopBuckResult {
  time: number[];
  inductorCurrent: number[];
  outputVoltage: number[];
  referenceVoltage: number[];
  dutyCycle: number[];
  controlError: number[];
  overshootPct: number;
  finalErrorV: number;
  peakCurrentA: number;
}

export type SweepParamName = 'inductance' | 'capacitance' | 'load_resistance' | 'duty_cycle';

export interface SweepCase {
  parameterValue: number;
  steadyRippleV: number;
  steadyMeanVoltage: number;
  peakInductorCurrent: number;
  time: number[];
  outputVoltage: number[];
  inductorCurrent: number[];
}

export interface BuckSweepResult {
  parameter: SweepParamName;
  cases: SweepCase[];
}

const MAX_BUCK_STEPS = 400_000;

function computeStepCount(stopTime: number, timeStep: number): number {
  if (!Number.isFinite(timeStep) || timeStep <= 0) {
    throw new Error('Time step must be finite and greater than zero.');
  }
  if (!Number.isFinite(stopTime) || stopTime <= 0) {
    throw new Error('Stop time must be finite and greater than zero.');
  }
  const steps = Math.ceil(stopTime / timeStep);
  if (steps > MAX_BUCK_STEPS) {
    throw new Error(
      `Simulation requires ${steps.toLocaleString()} steps (limit ${MAX_BUCK_STEPS.toLocaleString()}). Increase time_step or reduce stop_time.`
    );
  }
  return steps;
}

function validateBuckConfig(cfg: BuckConfig): void {
  if (cfg.inputVoltage <= 0 || cfg.switchingFrequency <= 0) {
    throw new Error('Input voltage and switching frequency must be > 0.');
  }
  if (cfg.inductance <= 0 || cfg.capacitance <= 0 || cfg.loadResistance <= 0) {
    throw new Error('Inductance, capacitance, and load resistance must be > 0.');
  }
  if (cfg.dutyCycle < 0 || cfg.dutyCycle > 1) {
    throw new Error('Duty cycle must be in [0, 1].');
  }
}

/**
 * Downsamples uniform time-series arrays for smooth charting without losing peaks.
 */
function strideIndex(totalLen: number, maxPoints = 900): number {
  return Math.max(1, Math.floor(totalLen / maxPoints));
}

export function simulateBuck(config: BuckConfig): BuckResult {
  validateBuckConfig(config);
  const stepCount = computeStepCount(config.stopTime, config.timeStep);

  let il = config.initialInductorCurrent ?? 0;
  let vc = config.initialCapacitorVoltage ?? 0;
  const period = 1 / config.switchingFrequency;

  const fullTime: number[] = [0];
  const fullIl: number[] = [il];
  const fullVc: number[] = [vc];
  const fullDuty: number[] = [config.dutyCycle];
  const fullSw: boolean[] = [config.dutyCycle > 0];

  let dcmCount = 0;
  let peakCurrent = il;

  for (let k = 0; k < stepCount; k++) {
    const t = Math.min((k + 1) * config.timeStep, config.stopTime);
    const dt = t - fullTime[fullTime.length - 1];
    const phase = (t % period) / period;
    const swOn = phase < config.dutyCycle;

    const vl = swOn ? config.inputVoltage - vc : -vc;
    let nextIl = il + (dt / config.inductance) * vl;
    if (!swOn && nextIl < 0) {
      nextIl = 0;
      dcmCount++;
    }
    const ic = il - vc / config.loadResistance;
    const nextVc = vc + (dt / config.capacitance) * ic;

    il = nextIl;
    vc = nextVc;
    if (il > peakCurrent) peakCurrent = il;

    fullTime.push(t);
    fullIl.push(il);
    fullVc.push(vc);
    fullDuty.push(config.dutyCycle);
    fullSw.push(swOn);
  }

  const tailStart = Math.floor(fullVc.length * 0.8);
  const tailV = fullVc.slice(tailStart);
  const vMin = Math.min(...tailV);
  const vMax = Math.max(...tailV);

  const stride = strideIndex(fullTime.length);
  const time: number[] = [];
  const inductorCurrent: number[] = [];
  const outputVoltage: number[] = [];
  const dutyCycle: number[] = [];
  const switchOn: boolean[] = [];

  for (let i = 0; i < fullTime.length; i += stride) {
    time.push(fullTime[i]);
    inductorCurrent.push(fullIl[i]);
    outputVoltage.push(fullVc[i]);
    dutyCycle.push(fullDuty[i]);
    switchOn.push(fullSw[i]);
  }
  if (time[time.length - 1] !== fullTime[fullTime.length - 1]) {
    const last = fullTime.length - 1;
    time.push(fullTime[last]);
    inductorCurrent.push(fullIl[last]);
    outputVoltage.push(fullVc[last]);
    dutyCycle.push(fullDuty[last]);
    switchOn.push(fullSw[last]);
  }

  return {
    time,
    inductorCurrent,
    outputVoltage,
    dutyCycle,
    switchOn,
    steadyRippleV: vMax - vMin,
    finalVoltage: fullVc[fullVc.length - 1],
    peakCurrentA: peakCurrent,
    dcmFraction: dcmCount / Math.max(1, stepCount),
  };
}

export function simulateClosedLoopBuck(
  plant: BuckConfig,
  controller: BuckPIDControllerConfig,
  reference: BuckReferenceConfig
): ClosedLoopBuckResult {
  validateBuckConfig(plant);
  const stepCount = computeStepCount(plant.stopTime, plant.timeStep);

  const ratio = controller.sampleTime / plant.timeStep;
  const controllerSteps = Math.max(1, Math.round(ratio));
  if (Math.abs(ratio - controllerSteps) > 1e-6 * controllerSteps) {
    throw new Error('Controller sample_time must be an integer multiple of plant time_step.');
  }

  let il = plant.initialInductorCurrent ?? 0;
  let vc = plant.initialCapacitorVoltage ?? 0;
  const period = 1 / plant.switchingFrequency;

  const refAt = (t: number) => (t >= reference.stepTime ? reference.finalVoltage : reference.initialVoltage);

  let duty = Math.min(controller.dutyMax, Math.max(controller.dutyMin, plant.dutyCycle));
  let integral = 0;
  let prevMeasurement = vc;

  const fullTime: number[] = [0];
  const fullIl: number[] = [il];
  const fullVc: number[] = [vc];
  const fullRef: number[] = [refAt(0)];
  const fullDuty: number[] = [duty];
  const fullErr: number[] = [refAt(0) - vc];

  let peakCurrent = il;

  for (let k = 0; k < stepCount; k++) {
    const t = Math.min((k + 1) * plant.timeStep, plant.stopTime);
    const dt = t - fullTime[fullTime.length - 1];
    const phase = (t % period) / period;
    const swOn = phase < duty;

    const vl = swOn ? plant.inputVoltage - vc : -vc;
    let nextIl = il + (dt / plant.inductance) * vl;
    if (!swOn && nextIl < 0) nextIl = 0;
    const ic = il - vc / plant.loadResistance;
    const nextVc = vc + (dt / plant.capacitance) * ic;

    il = nextIl;
    vc = nextVc;
    if (il > peakCurrent) peakCurrent = il;

    const refV = refAt(t);
    const err = refV - vc;

    if ((k + 1) % controllerSteps === 0) {
      const pTerm = controller.kp * err;
      const dTerm = -controller.kd * ((vc - prevMeasurement) / controller.sampleTime);
      const candIntegral = integral + err * controller.sampleTime;
      const unsatDuty = pTerm + controller.ki * candIntegral + dTerm;
      if (unsatDuty > controller.dutyMax) {
        duty = controller.dutyMax;
        if (err < 0) integral = candIntegral;
      } else if (unsatDuty < controller.dutyMin) {
        duty = controller.dutyMin;
        if (err > 0) integral = candIntegral;
      } else {
        duty = unsatDuty;
        integral = candIntegral;
      }
      prevMeasurement = vc;
    }

    fullTime.push(t);
    fullIl.push(il);
    fullVc.push(vc);
    fullRef.push(refV);
    fullDuty.push(duty);
    fullErr.push(err);
  }

  const stepStartIdx = fullTime.findIndex((t) => t >= reference.stepTime);
  const postStepV = stepStartIdx >= 0 ? fullVc.slice(stepStartIdx) : fullVc;
  const maxV = Math.max(...postStepV);
  const denom = Math.abs(reference.finalVoltage - reference.initialVoltage);
  const overshootPct =
    denom > 1e-9 ? Math.max(0, ((maxV - reference.finalVoltage) / denom) * 100) : 0;

  const stride = strideIndex(fullTime.length);
  const time: number[] = [];
  const inductorCurrent: number[] = [];
  const outputVoltage: number[] = [];
  const referenceVoltage: number[] = [];
  const dutyCycle: number[] = [];
  const controlError: number[] = [];

  for (let i = 0; i < fullTime.length; i += stride) {
    time.push(fullTime[i]);
    inductorCurrent.push(fullIl[i]);
    outputVoltage.push(fullVc[i]);
    referenceVoltage.push(fullRef[i]);
    dutyCycle.push(fullDuty[i]);
    controlError.push(fullErr[i]);
  }
  const last = fullTime.length - 1;
  if (time[time.length - 1] !== fullTime[last]) {
    time.push(fullTime[last]);
    inductorCurrent.push(fullIl[last]);
    outputVoltage.push(fullVc[last]);
    referenceVoltage.push(fullRef[last]);
    dutyCycle.push(fullDuty[last]);
    controlError.push(fullErr[last]);
  }

  return {
    time,
    inductorCurrent,
    outputVoltage,
    referenceVoltage,
    dutyCycle,
    controlError,
    overshootPct,
    finalErrorV: fullErr[last],
    peakCurrentA: peakCurrent,
  };
}

export function runBuckParameterSweep(
  basePlant: BuckConfig,
  parameter: SweepParamName,
  values: number[]
): BuckSweepResult {
  if (values.length < 2) {
    throw new Error('Parameter sweep requires at least 2 distinct values.');
  }
  const cases: SweepCase[] = values.map((val) => {
    const cfg: BuckConfig = { ...basePlant };
    if (parameter === 'inductance') cfg.inductance = val;
    else if (parameter === 'capacitance') cfg.capacitance = val;
    else if (parameter === 'load_resistance') cfg.loadResistance = val;
    else if (parameter === 'duty_cycle') cfg.dutyCycle = val;

    const res = simulateBuck(cfg);
    const tail = res.outputVoltage.slice(Math.floor(res.outputVoltage.length * 0.8));
    const meanV = tail.reduce((s, v) => s + v, 0) / Math.max(1, tail.length);
    return {
      parameterValue: val,
      steadyRippleV: res.steadyRippleV,
      steadyMeanVoltage: meanV,
      peakInductorCurrent: res.peakCurrentA,
      time: res.time,
      outputVoltage: res.outputVoltage,
      inductorCurrent: res.inductorCurrent,
    };
  });
  return { parameter, cases };
}

// ============================================================================
// 2. MODIFIED NODAL ANALYSIS (MNA) TRANSIENT CIRCUIT SOLVER
// ============================================================================

export type MnaComponentType =
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'diode'
  | 'switch'
  | 'voltage_source'
  | 'current_source';

export interface MnaWaveform {
  type: 'dc' | 'sine';
  offset?: number;
  amplitude?: number;
  frequency?: number;
  phase?: number;
}

export interface MnaComponentSpec {
  name: string;
  type: MnaComponentType;
  p: string;
  n: string;
  value?: number;
  initial?: number;
  waveform?: MnaWaveform;
  ron?: number;
  roff?: number;
  threshold?: number;
  control_points?: [number, number][];
  saturation_current?: number;
  ideality_factor?: number;
  thermal_voltage?: number;
}

export interface MnaNetlistConfig {
  time_step: number;
  stop_time: number;
  newton_tolerance?: number;
  newton_max_iterations?: number;
  newton_damping?: number;
  gmin?: number;
  components: MnaComponentSpec[];
}

export interface MnaSimulationResult {
  time: number[];
  nodes: string[];
  nodeTraces: Record<string, number[]>;
  currentTraces: Record<string, number[]>;
  switchTraces: Record<string, boolean[]>;
  maxNewtonIters: number;
}

const GROUND_NODES = new Set(['0', 'gnd', 'ground']);

function isGround(node: string): boolean {
  return GROUND_NODES.has(node.trim().toLowerCase());
}

function evaluateSource(comp: MnaComponentSpec, t: number): number {
  if (comp.waveform) {
    if (comp.waveform.type === 'dc') {
      return comp.waveform.offset ?? comp.value ?? 0;
    }
    const off = comp.waveform.offset ?? 0;
    const amp = comp.waveform.amplitude ?? 0;
    const freq = comp.waveform.frequency ?? 0;
    const phase = comp.waveform.phase ?? 0;
    return off + amp * Math.sin(2 * Math.PI * freq * t + phase);
  }
  return comp.value ?? 0;
}

function evaluateSwitchControl(comp: MnaComponentSpec, t: number): number {
  const pts = comp.control_points;
  if (!pts || pts.length === 0) return comp.value ?? 0;
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, v0] = pts[i];
    const [t1, v1] = pts[i + 1];
    if (t <= t1) {
      if (t1 === t0) return v1;
      const frac = (t - t0) / (t1 - t0);
      return v0 + frac * (v1 - v0);
    }
  }
  return pts[pts.length - 1][1];
}

export function simulateMna(rawConfig: MnaNetlistConfig): MnaSimulationResult {
  const timeStep = rawConfig.time_step;
  const stopTime = rawConfig.stop_time;
  const stepCount = computeStepCount(stopTime, timeStep);
  const newtonTol = rawConfig.newton_tolerance ?? 1e-8;
  const newtonMaxIter = rawConfig.newton_max_iterations ?? 100;
  const newtonDamp = rawConfig.newton_damping ?? 0.6;
  const gmin = rawConfig.gmin ?? 1e-12;

  if (!Array.isArray(rawConfig.components) || rawConfig.components.length === 0) {
    throw new Error('Netlist must include at least one component.');
  }

  const nodeNames: string[] = [];
  const nodeIndex: Record<string, number> = {};
  const seenNames = new Set<string>();

  for (const c of rawConfig.components) {
    if (!c.name || seenNames.has(c.name)) {
      throw new Error(`Duplicate or empty component name '${c.name ?? ''}'.`);
    }
    seenNames.add(c.name);
    for (const node of [c.p, c.n]) {
      const trimmed = node.trim();
      if (!isGround(trimmed) && !(trimmed in nodeIndex)) {
        nodeIndex[trimmed] = nodeNames.length;
        nodeNames.push(trimmed);
      }
    }
  }

  if (nodeNames.length === 0) {
    throw new Error('Circuit must have at least one non-ground node.');
  }

  const branchComps = rawConfig.components.filter(
    (c) => c.type === 'voltage_source' || c.type === 'inductor'
  );
  const branchIndex: Record<string, number> = {};
  branchComps.forEach((c, idx) => {
    branchIndex[c.name] = nodeNames.length + idx;
  });

  const sysSize = nodeNames.length + branchComps.length;
  const diodes = rawConfig.components.filter((c) => c.type === 'diode');

  const fullTime: number[] = [0];
  const fullNodes: Record<string, number[]> = {};
  const fullCurrents: Record<string, number[]> = {};
  const fullSwitches: Record<string, boolean[]> = {};

  for (const n of nodeNames) fullNodes[n] = [0];
  for (const c of rawConfig.components) {
    fullCurrents[c.name] = [0];
    if (c.type === 'switch') {
      const thresh = c.threshold ?? 0.5;
      fullSwitches[c.name] = [evaluateSwitchControl(c, 0) >= thresh];
    }
  }

  const capHistory: Record<string, number> = {};
  const indHistory: Record<string, number> = {};
  for (const c of rawConfig.components) {
    if (c.type === 'capacitor') capHistory[c.name] = c.initial ?? 0;
    if (c.type === 'inductor') indHistory[c.name] = c.initial ?? 0;
  }

  let prevSol = new Array<number>(sysSize).fill(0);
  let maxNewtonIters = 1;

  const nodeV = (sol: number[], node: string): number =>
    isGround(node) ? 0 : sol[nodeIndex[node.trim()]];

  for (let stepIdx = 0; stepIdx < stepCount; stepIdx++) {
    const t = Math.min((stepIdx + 1) * timeStep, stopTime);
    const dt = t - fullTime[fullTime.length - 1];

    const baseMat: number[][] = Array.from({ length: sysSize }, () =>
      new Array<number>(sysSize).fill(0)
    );
    const baseRhs = new Array<number>(sysSize).fill(0);
    const stepSwitches: Record<string, boolean> = {};

    for (let i = 0; i < nodeNames.length; i++) {
      baseMat[i][i] += gmin;
    }

    const stampCond = (mat: number[][], p: string, n: string, g: number) => {
      const gp = isGround(p);
      const gn = isGround(n);
      if (!gp) baseInc(mat, nodeIndex[p.trim()], nodeIndex[p.trim()], g);
      if (!gn) baseInc(mat, nodeIndex[n.trim()], nodeIndex[n.trim()], g);
      if (!gp && !gn) {
        const pi = nodeIndex[p.trim()];
        const ni = nodeIndex[n.trim()];
        mat[pi][ni] -= g;
        mat[ni][pi] -= g;
      }
    };

    const stampBranch = (p: string, n: string, br: number) => {
      if (!isGround(p)) {
        const pi = nodeIndex[p.trim()];
        baseMat[pi][br] += 1;
        baseMat[br][pi] += 1;
      }
      if (!isGround(n)) {
        const ni = nodeIndex[n.trim()];
        baseMat[ni][br] -= 1;
        baseMat[br][ni] -= 1;
      }
    };

    for (const c of rawConfig.components) {
      if (c.type === 'resistor') {
        const val = c.value ?? 0;
        if (val <= 0) throw new Error(`Resistor '${c.name}' must have value > 0.`);
        stampCond(baseMat, c.p, c.n, 1 / val);
      } else if (c.type === 'capacitor') {
        const cap = c.value ?? 0;
        if (cap <= 0) throw new Error(`Capacitor '${c.name}' must have value > 0.`);
        const g = cap / dt;
        stampCond(baseMat, c.p, c.n, g);
        const iHist = g * capHistory[c.name];
        if (!isGround(c.p)) baseRhs[nodeIndex[c.p.trim()]] += iHist;
        if (!isGround(c.n)) baseRhs[nodeIndex[c.n.trim()]] -= iHist;
      } else if (c.type === 'inductor') {
        const ind = c.value ?? 0;
        if (ind <= 0) throw new Error(`Inductor '${c.name}' must have value > 0.`);
        const br = branchIndex[c.name];
        stampBranch(c.p, c.n, br);
        const rComp = ind / dt;
        baseMat[br][br] -= rComp;
        baseRhs[br] -= rComp * indHistory[c.name];
      } else if (c.type === 'voltage_source') {
        const br = branchIndex[c.name];
        stampBranch(c.p, c.n, br);
        baseRhs[br] += evaluateSource(c, t);
      } else if (c.type === 'current_source') {
        const iSrc = evaluateSource(c, t);
        if (!isGround(c.p)) baseRhs[nodeIndex[c.p.trim()]] -= iSrc;
        if (!isGround(c.n)) baseRhs[nodeIndex[c.n.trim()]] += iSrc;
      } else if (c.type === 'switch') {
        const thresh = c.threshold ?? 0.5;
        const on = evaluateSwitchControl(c, t) >= thresh;
        const r = on ? c.ron ?? 1e-3 : c.roff ?? 1e6;
        stampCond(baseMat, c.p, c.n, 1 / r);
        stepSwitches[c.name] = on;
      }
    }

    let guess = [...prevSol];
    let converged = diodes.length === 0;
    let lastResidualNorm = 0;

    const evalResidual = (sol: number[], jac?: number[][]): number[] => {
      const res = new Array<number>(sysSize).fill(0);
      for (let i = 0; i < sysSize; i++) {
        let sum = -baseRhs[i];
        const row = baseMat[i];
        for (let j = 0; j < sysSize; j++) sum += row[j] * sol[j];
        res[i] = sum;
      }
      for (const d of diodes) {
        const isat = d.saturation_current ?? 1e-12;
        const vScale = (d.ideality_factor ?? 1.0) * (d.thermal_voltage ?? 0.02585);
        const vd = nodeV(sol, d.p) - nodeV(sol, d.n);
        const expArg = Math.max(-40, Math.min(40, vd / vScale));
        const expVal = Math.exp(expArg);
        const id = isat * (expVal - 1);
        if (!isGround(d.p)) res[nodeIndex[d.p.trim()]] += id;
        if (!isGround(d.n)) res[nodeIndex[d.n.trim()]] -= id;
        if (jac) {
          const gd = (isat * expVal) / vScale;
          stampCond(jac, d.p, d.n, gd);
        }
      }
      return res;
    };

    const itersAllowed = diodes.length > 0 ? newtonMaxIter : 1;
    for (let iter = 0; iter < itersAllowed; iter++) {
      maxNewtonIters = Math.max(maxNewtonIters, iter + 1);
      const jac = baseMat.map((row) => [...row]);
      const residual = evalResidual(guess, diodes.length > 0 ? jac : undefined);
      const resNorm = Math.max(...residual.map((v) => Math.abs(v)), 0);
      lastResidualNorm = resNorm;

      if (diodes.length > 0 && resNorm <= newtonTol) {
        converged = true;
        break;
      }

      let correction: number[];
      try {
        correction = solveReal(
          jac,
          residual.map((v) => -v)
        );
      } catch {
        throw new Error(
          `MNA matrix singular at t=${t.toExponential(3)} s. Check for floating nodes or voltage-source loops.`
        );
      }

      if (diodes.length === 0) {
        guess = guess.map((v, i) => v + correction[i]);
        converged = true;
        break;
      }

      let alpha = newtonDamp;
      let accepted = false;
      let candidate = guess;
      let candNorm = resNorm;

      while (alpha >= 1e-7) {
        candidate = guess.map((v, i) => v + alpha * correction[i]);
        const candRes = evalResidual(candidate);
        candNorm = Math.max(...candRes.map((v) => Math.abs(v)), 0);
        if (candNorm < resNorm || candNorm <= newtonTol) {
          accepted = true;
          break;
        }
        alpha *= 0.5;
      }

      if (!accepted) {
        if (resNorm <= newtonTol) {
          converged = true;
        }
        break;
      }

      let maxChange = 0;
      let maxSol = 0;
      for (let i = 0; i < sysSize; i++) {
        maxChange = Math.max(maxChange, Math.abs(candidate[i] - guess[i]));
        maxSol = Math.max(maxSol, Math.abs(candidate[i]));
      }
      guess = candidate;
      if (maxChange <= newtonTol * (1 + maxSol) && candNorm <= newtonTol) {
        converged = true;
        break;
      }
    }

    if (!converged) {
      throw new Error(
        `Diode Newton solver did not converge at t=${t.toExponential(3)} s (residual=${lastResidualNorm.toExponential(2)}).`
      );
    }

    prevSol = guess;
    fullTime.push(t);
    for (const n of nodeNames) {
      fullNodes[n].push(nodeV(guess, n));
    }

    for (const c of rawConfig.components) {
      const vd = nodeV(guess, c.p) - nodeV(guess, c.n);
      let cur = 0;
      if (c.type === 'resistor') {
        cur = vd / (c.value ?? 1);
      } else if (c.type === 'capacitor') {
        cur = ((c.value ?? 0) / dt) * (vd - capHistory[c.name]);
        capHistory[c.name] = vd;
      } else if (c.type === 'inductor') {
        cur = guess[branchIndex[c.name]];
        indHistory[c.name] = cur;
      } else if (c.type === 'switch') {
        const on = stepSwitches[c.name];
        fullSwitches[c.name].push(on);
        cur = vd / (on ? c.ron ?? 1e-3 : c.roff ?? 1e6);
      } else if (c.type === 'diode') {
        const isat = c.saturation_current ?? 1e-12;
        const vScale = (c.ideality_factor ?? 1.0) * (c.thermal_voltage ?? 0.02585);
        const expArg = Math.max(-40, Math.min(40, vd / vScale));
        cur = isat * (Math.exp(expArg) - 1);
      } else {
        cur = guess[branchIndex[c.name]];
      }
      fullCurrents[c.name].push(cur);
    }
  }

  const stride = strideIndex(fullTime.length);
  const time: number[] = [];
  const nodeTraces: Record<string, number[]> = {};
  const currentTraces: Record<string, number[]> = {};
  const switchTraces: Record<string, boolean[]> = {};

  for (const n of nodeNames) nodeTraces[n] = [];
  for (const c of rawConfig.components) {
    currentTraces[c.name] = [];
    if (c.type === 'switch') switchTraces[c.name] = [];
  }

  const pushAt = (idx: number) => {
    time.push(fullTime[idx]);
    for (const n of nodeNames) nodeTraces[n].push(fullNodes[n][idx]);
    for (const c of rawConfig.components) {
      currentTraces[c.name].push(fullCurrents[c.name][idx]);
      if (c.type === 'switch') switchTraces[c.name].push(fullSwitches[c.name][idx]);
    }
  };

  for (let i = 0; i < fullTime.length; i += stride) pushAt(i);
  if (time[time.length - 1] !== fullTime[fullTime.length - 1]) {
    pushAt(fullTime.length - 1);
  }

  return {
    time,
    nodes: nodeNames,
    nodeTraces,
    currentTraces,
    switchTraces,
    maxNewtonIters,
  };
}

function baseInc(mat: number[][], r: number, c: number, val: number): void {
  mat[r][c] += val;
}
