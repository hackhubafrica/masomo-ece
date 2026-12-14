// Bundled JSON presets matching upstream https://github.com/hackhubafrica/PyCircuits/tree/master/examples

import { BuckConfig, BuckPIDControllerConfig, BuckReferenceConfig, MnaNetlistConfig } from './powerAndMna';

export interface MnaPresetItem {
  id: string;
  label: string;
  subtitle: string;
  config: MnaNetlistConfig;
}

export const MNA_PRESETS: MnaPresetItem[] = [
  {
    id: 'mna_switched_rc',
    label: 'Switched RC Discharge',
    subtitle: '12V source, 1kΩ / 1μF with step-on switch at 1 ms',
    config: {
      time_step: 0.00001,
      stop_time: 0.002,
      components: [
        { name: 'V1', type: 'voltage_source', p: 'supply', n: '0', value: 12.0 },
        { name: 'R1', type: 'resistor', p: 'supply', n: 'out', value: 1000.0 },
        { name: 'C1', type: 'capacitor', p: 'out', n: '0', value: 0.000001 },
        {
          name: 'S1',
          type: 'switch',
          p: 'out',
          n: '0',
          ron: 0.1,
          roff: 1000000.0,
          threshold: 0.5,
          control_points: [
            [0.0, 0.0],
            [0.001, 0.0],
            [0.00101, 1.0],
            [0.002, 1.0],
          ],
        },
      ],
    },
  },
  {
    id: 'half_wave_rectifier',
    label: 'Half-Wave Rectifier + RC Filter',
    subtitle: '12V 50Hz AC + Shockley diode D1 + 100Ω // 1mF load',
    config: {
      time_step: 0.00004,
      stop_time: 0.04,
      newton_tolerance: 1e-8,
      newton_max_iterations: 100,
      newton_damping: 0.6,
      gmin: 1e-9,
      components: [
        {
          name: 'VAC',
          type: 'voltage_source',
          p: 'ac',
          n: '0',
          waveform: { type: 'sine', offset: 0.0, amplitude: 12.0, frequency: 50.0 },
        },
        {
          name: 'D1',
          type: 'diode',
          p: 'ac',
          n: 'out',
          saturation_current: 1e-12,
          ideality_factor: 1.0,
          thermal_voltage: 0.02585,
        },
        { name: 'RLOAD', type: 'resistor', p: 'out', n: '0', value: 100.0 },
        { name: 'CFILTER', type: 'capacitor', p: 'out', n: '0', value: 0.001 },
      ],
    },
  },
  {
    id: 'bridge_rectifier',
    label: '4-Diode Full-Wave Bridge Rectifier',
    subtitle: '50Hz AC into D1–D4 bridge feeding 100Ω // 1mF DC bus',
    config: {
      time_step: 0.00005,
      stop_time: 0.06,
      newton_tolerance: 1e-8,
      newton_max_iterations: 100,
      newton_damping: 0.6,
      gmin: 1e-9,
      components: [
        {
          name: 'VAC',
          type: 'voltage_source',
          p: 'ac_a',
          n: '0',
          waveform: { type: 'sine', offset: 0.0, amplitude: 12.0, frequency: 50.0 },
        },
        { name: 'D1', type: 'diode', p: 'ac_a', n: 'dc_pos' },
        { name: 'D2', type: 'diode', p: '0', n: 'dc_pos' },
        { name: 'D3', type: 'diode', p: 'dc_neg', n: 'ac_a' },
        { name: 'D4', type: 'diode', p: 'dc_neg', n: '0' },
        { name: 'RLOAD', type: 'resistor', p: 'dc_pos', n: 'dc_neg', value: 100.0 },
        { name: 'CFILTER', type: 'capacitor', p: 'dc_pos', n: 'dc_neg', value: 0.001 },
      ],
    },
  },
  {
    id: 'rlc_step_underdamped',
    label: 'Series RLC Step Transient',
    subtitle: '10V DC step into 2Ω, 10mH inductor & 100μF capacitor',
    config: {
      time_step: 0.00002,
      stop_time: 0.015,
      components: [
        { name: 'VIN', type: 'voltage_source', p: 'src', n: '0', value: 10.0 },
        { name: 'R1', type: 'resistor', p: 'src', n: 'mid', value: 2.0 },
        { name: 'L1', type: 'inductor', p: 'mid', n: 'vout', value: 0.01 },
        { name: 'C1', type: 'capacitor', p: 'vout', n: '0', value: 0.0001 },
      ],
    },
  },
];

export const DEFAULT_BUCK_PLANT: BuckConfig = {
  inputVoltage: 12.0,
  dutyCycle: 0.5,
  switchingFrequency: 10000.0,
  inductance: 0.001,
  capacitance: 0.0001,
  loadResistance: 10.0,
  timeStep: 0.000002,
  stopTime: 0.005,
};

export const DEFAULT_CLOSED_LOOP_BUCK: {
  plant: BuckConfig;
  controller: BuckPIDControllerConfig;
  reference: BuckReferenceConfig;
} = {
  plant: {
    inputVoltage: 12.0,
    dutyCycle: 0.3,
    switchingFrequency: 10000.0,
    inductance: 0.001,
    capacitance: 0.0001,
    loadResistance: 10.0,
    timeStep: 0.000002,
    stopTime: 0.02,
  },
  controller: {
    kp: 0.12,
    ki: 50.0,
    kd: 0.00005,
    sampleTime: 0.0001,
    dutyMin: 0.0,
    dutyMax: 0.95,
  },
  reference: {
    initialVoltage: 0.0,
    finalVoltage: 5.0,
    stepTime: 0.002,
  },
};

export interface InterconnectPresetItem {
  id: string;
  label: string;
  subtitle: string;
  spec: {
    blocks: (
      | { id: string; kind: 'tf'; num: number[]; den: number[] }
      | { id: string; kind: 'ss'; A: number[][]; B: number[][]; C: number[][]; D: number[][] }
      | { id: string; kind: 'pid'; kp: number; ki: number; kd: number; derivativeFilter?: number }
      | { id: string; kind: 'gain'; k: number }
    )[];
    forward: string[];
    parallel: string[];
    feedback: 'unity' | 'none' | string[];
    stopTime: number;
  };
}

export const INTERCONNECT_PRESETS: InterconnectPresetItem[] = [
  {
    id: 'interconnect_pid_loop',
    label: 'PID + 2nd-Order Motor Loop',
    subtitle: 'PyCircuits example: PID(1.2, 0.4, 0.2) -> 4/(s²+12s) unity feedback',
    spec: {
      blocks: [
        { id: 'c', kind: 'pid', kp: 1.2, ki: 0.4, kd: 0.2, derivativeFilter: 20 },
        { id: 'g', kind: 'tf', num: [4.0], den: [1.0, 12.0, 0.0] },
      ],
      forward: ['c', 'g'],
      parallel: [],
      feedback: 'unity',
      stopTime: 25.0,
    },
  },
  {
    id: 'analysis_third_order',
    label: 'Third-Order Open-Loop Plant',
    subtitle: '1 / ((s+1)(s+2)(s+3)) = 1 / (s³+6s²+11s+6)',
    spec: {
      blocks: [
        { id: 'g', kind: 'tf', num: [1.0], den: [1.0, 6.0, 11.0, 6.0] },
      ],
      forward: ['g'],
      parallel: [],
      feedback: 'none',
      stopTime: 10.0,
    },
  },
  {
    id: 'non_unity_sensor_loop',
    label: 'Gain + Plant + Sensor Feedback',
    subtitle: 'Forward K=5 · G=2/(s²+3s+2) with sensor H=1/(0.2s+1)',
    spec: {
      blocks: [
        { id: 'k', kind: 'gain', k: 5.0 },
        { id: 'g', kind: 'tf', num: [2.0], den: [1.0, 3.0, 2.0] },
        { id: 'h', kind: 'tf', num: [1.0], den: [0.2, 1.0] },
      ],
      forward: ['k', 'g'],
      parallel: [],
      feedback: ['h'],
      stopTime: 12.0,
    },
  },
  {
    id: 'feedforward_parallel',
    label: 'Feedforward Parallel + Unity Loop',
    subtitle: '(G + FF) in forward path with unity feedback',
    spec: {
      blocks: [
        { id: 'g', kind: 'tf', num: [3.0], den: [1.0, 4.0, 3.0] },
        { id: 'ff', kind: 'tf', num: [0.6], den: [0.25, 1.0] },
      ],
      forward: ['g'],
      parallel: ['ff'],
      feedback: 'unity',
      stopTime: 8.0,
    },
  },
];

export interface StateSpacePresetItem {
  id: string;
  label: string;
  subtitle: string;
  A: number[][];
  B: number[][];
  C: number[][];
  D: number[][];
  desiredPoles: string;
  qDiag: number[];
  rWeight: number;
}

export const STATE_FEEDBACK_PRESETS: StateSpacePresetItem[] = [
  {
    id: 'third_order_ccf',
    label: '3rd-Order Plant (s³+6s²+11s+6)',
    subtitle: 'PyCircuits example: CCF plant with poles at -1, -2, -3',
    A: [
      [0, 1, 0],
      [0, 0, 1],
      [-6, -11, -6],
    ],
    B: [[0], [0], [1]],
    C: [[1, 0, 0]],
    D: [[0]],
    desiredPoles: '-4, -3+2j, -3-2j',
    qDiag: [10, 2, 0.5],
    rWeight: 0.5,
  },
  {
    id: 'double_integrator',
    label: 'Double Integrator (Position Servo)',
    subtitle: 'x₁=pos, x₂=vel; open-loop poles at 0, 0',
    A: [
      [0, 1],
      [0, 0],
    ],
    B: [[0], [1]],
    C: [[1, 0]],
    D: [[0]],
    desiredPoles: '-2+2j, -2-2j',
    qDiag: [8, 1],
    rWeight: 0.5,
  },
  {
    id: 'inverted_pendulum_lin',
    label: 'Linearized Inverted Pendulum',
    subtitle: 'Unstable open-loop poles at +3.16, -3.16 stabilized by Ackermann/LQR',
    A: [
      [0, 1],
      [10, 0],
    ],
    B: [[0], [1]],
    C: [[1, 0]],
    D: [[0]],
    desiredPoles: '-4, -5',
    qDiag: [20, 4],
    rWeight: 1.0,
  },
];
