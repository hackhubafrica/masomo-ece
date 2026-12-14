import { DSA_MODULE_META, DSA_SYLLABUS_TOPICS } from './coe362SyllabusData';
import { OOP_MODULE_META, OOP_SYLLABUS_TOPICS } from './coe363SyllabusData';
import { EM_MODULE_META, EM_SYLLABUS_TOPICS } from './ece341SyllabusData';
import { CONTROL_MODULE_META, CONTROL_SYLLABUS_TOPICS } from './ece433SyllabusData';
import { POWER_MODULE_META, POWER_SYLLABUS_TOPICS } from './ece471SyllabusData';
import { COURSE_CATALOG_MAP } from './courseCatalog';
import { MATH_MODULE_META, MATH_SYLLABUS_TOPICS } from './tec101SyllabusData';
import { MATH2_MODULE_META, MATH2_SYLLABUS_TOPICS } from './tec103SyllabusData';
import { MPU_MODULE_META, MPU_SYLLABUS_TOPICS } from './mpuSyllabusData';
import { MODULE_META, SYLLABUS_TOPICS } from './syllabusData';
import { DsaLabType } from '../types/coe362';
import { OopLabType } from '../types/coe363';
import { EmLabType } from '../types/ece341';
import { LabType } from '../types/ece423';
import { ControlLabType, CourseId } from '../types/ece433';
import { PowerLabType } from '../types/ece471';
import { MpuLabType } from '../types/microprocessor';
import { MathLabType } from '../types/tec101';
import { Math2LabType } from '../types/tec103';

export type GlobalSearchCategory = 'topic' | 'lab' | 'solver';

export interface GlobalSearchItem {
  id: string;
  targetId: string;
  category: GlobalSearchCategory;
  course: CourseId;
  courseCode: string;
  courseTitle: string;
  title: string;
  subtitle: string;
  formula?: string;
  keywords: string;
  /** For ECE 471 labs that live inside PowerBenchView rather than PowerLabsView */
  benchSimId?: string;
}

export const COURSE_SEARCH_META: Record<
  CourseId,
  { code: string; title: string; accentClass: string }
> = {
  ece423: {
    code: 'ECE 423',
    title: 'Digital Communication Systems',
    accentClass: 'text-sky-700 dark:text-sky-400',
  },
  ece433: {
    code: 'ECE 433',
    title: 'Control System II',
    accentClass: 'text-sky-700 dark:text-sky-400',
  },
  ece471: {
    code: 'ECE 471',
    title: 'Electric Power Systems II',
    accentClass: 'text-emerald-700 dark:text-emerald-400',
  },
  ece382: {
    code: 'ECE 382',
    title: 'Microprocessor Systems',
    accentClass: 'text-indigo-700 dark:text-indigo-400',
  },
  ece481: {
    code: 'ECE 481',
    title: 'Microprocessor Interfacing',
    accentClass: 'text-amber-700 dark:text-amber-400',
  },
  coe362: {
    code: 'COE 362',
    title: 'Data Structures & Algorithms',
    accentClass: 'text-violet-700 dark:text-violet-400',
  },
  coe363: {
    code: 'COE 363',
    title: 'Object-Oriented Programming',
    accentClass: 'text-cyan-700 dark:text-cyan-400',
  },
  ece341: {
    code: 'ECE 341',
    title: 'Electromagnetic Waves',
    accentClass: 'text-teal-700 dark:text-teal-400',
  },
  tec101: {
    code: 'TEC 101',
    title: 'Basic Engineering Mathematics I',
    accentClass: 'text-rose-700 dark:text-rose-400',
  },
  tec103: {
    code: 'TEC 103',
    title: 'Basic Engineering Mathematics II',
    accentClass: 'text-orange-700 dark:text-orange-400',
  },
};

function buildTopicEntries(): GlobalSearchItem[] {
  const items: GlobalSearchItem[] = [];

  for (const t of SYLLABUS_TOPICS) {
    const meta = MODULE_META[t.module];
    items.push({
      id: `topic:ece423:${t.id}`,
      targetId: t.id,
      category: 'topic',
      course: 'ece423',
      courseCode: 'ECE 423',
      courseTitle: COURSE_SEARCH_META.ece423.title,
      title: t.title,
      subtitle: `${meta.title} · ${t.summary}`,
      formula: t.keyFormula,
      keywords: `ece423 ece 423 digital communications ${meta.title} ${t.title} ${t.keyFormula ?? ''} ${t.summary}`.toLowerCase(),
    });
  }

  for (const t of CONTROL_SYLLABUS_TOPICS) {
    const meta = CONTROL_MODULE_META[t.module];
    items.push({
      id: `topic:ece433:${t.id}`,
      targetId: t.id,
      category: 'topic',
      course: 'ece433',
      courseCode: 'ECE 433',
      courseTitle: COURSE_SEARCH_META.ece433.title,
      title: t.title,
      subtitle: `${meta.shortTitle} · ${t.summary}`,
      formula: t.keyFormula,
      keywords: `ece433 ece 433 control systems ${meta.title} ${meta.shortTitle} ${t.title} ${t.keyFormula ?? ''} ${t.summary}`.toLowerCase(),
    });
  }

  for (const t of POWER_SYLLABUS_TOPICS) {
    const meta = POWER_MODULE_META[t.module];
    items.push({
      id: `topic:ece471:${t.id}`,
      targetId: t.id,
      category: 'topic',
      course: 'ece471',
      courseCode: 'ECE 471',
      courseTitle: COURSE_SEARCH_META.ece471.title,
      title: t.title,
      subtitle: `${meta.shortTitle} · ${t.summary}`,
      formula: t.keyFormula,
      keywords: `ece471 ece 471 power systems ${meta.title} ${meta.shortTitle} ${t.title} ${t.keyFormula ?? ''} ${t.summary}`.toLowerCase(),
    });
  }

  for (const t of MPU_SYLLABUS_TOPICS) {
    const meta = MPU_MODULE_META[t.module];
    const c = t.course;
    items.push({
      id: `topic:${c}:${t.id}`,
      targetId: t.id,
      category: 'topic',
      course: c,
      courseCode: COURSE_SEARCH_META[c].code,
      courseTitle: COURSE_SEARCH_META[c].title,
      title: t.title,
      subtitle: `${meta.shortTitle} · ${t.summary}`,
      formula: t.keyFormula,
      keywords: `${c} ${COURSE_SEARCH_META[c].code} microprocessor ${meta.title} ${meta.shortTitle} ${t.title} ${t.keyFormula ?? ''} ${t.summary}`.toLowerCase(),
    });
  }

  for (const t of DSA_SYLLABUS_TOPICS) {
    const meta = DSA_MODULE_META[t.module];
    items.push({
      id: `topic:coe362:${t.id}`,
      targetId: t.id,
      category: 'topic',
      course: 'coe362',
      courseCode: 'COE 362',
      courseTitle: COURSE_SEARCH_META.coe362.title,
      title: t.title,
      subtitle: `${meta.label} · ${t.summary}`,
      formula: t.keyFormula,
      keywords: `coe362 coe 362 data structures algorithms ${meta.label} ${t.title} ${t.keyFormula ?? ''} ${t.summary}`.toLowerCase(),
    });
  }

  for (const t of OOP_SYLLABUS_TOPICS) {
    const meta = OOP_MODULE_META[t.module];
    items.push({
      id: `topic:coe363:${t.id}`,
      targetId: t.id,
      category: 'topic',
      course: 'coe363',
      courseCode: 'COE 363',
      courseTitle: COURSE_SEARCH_META.coe363.title,
      title: t.title,
      subtitle: `${meta.label} · ${t.summary}`,
      formula: t.keyFormula,
      keywords: `coe363 coe 363 object oriented oop ${meta.label} ${t.title} ${t.keyFormula ?? ''} ${t.summary}`.toLowerCase(),
    });
  }

  for (const t of EM_SYLLABUS_TOPICS) {
    const meta = EM_MODULE_META[t.module];
    items.push({
      id: `topic:ece341:${t.id}`,
      targetId: t.id,
      category: 'topic',
      course: 'ece341',
      courseCode: 'ECE 341',
      courseTitle: COURSE_SEARCH_META.ece341.title,
      title: t.title,
      subtitle: `${meta.label} · ${t.summary}`,
      formula: t.keyFormula,
      keywords: `ece341 ece 341 3rd year electromagnetic waves maxwell ${meta.label} ${t.title} ${t.keyFormula ?? ''} ${t.summary}`.toLowerCase(),
    });
  }

  for (const t of MATH_SYLLABUS_TOPICS) {
    const meta = MATH_MODULE_META[t.module];
    items.push({
      id: `topic:tec101:${t.id}`,
      targetId: t.id,
      category: 'topic',
      course: 'tec101',
      courseCode: 'TEC 101',
      courseTitle: COURSE_SEARCH_META.tec101.title,
      title: t.title,
      subtitle: `${meta.label} · ${t.summary}`,
      formula: t.keyFormula,
      keywords: `tec101 tec 101 1st year engineering mathematics algebra sets partial fractions polynomial remainder factor trig hyperbolic sinh cosh vectors dot cross ratio mechanics matrix determinant rank cramer gauss lu decomposition homogeneous eigenvalues eigenvectors ${meta.label} ${t.title} ${t.keyFormula ?? ''} ${t.summary}`.toLowerCase(),
    });
  }

  for (const t of MATH2_SYLLABUS_TOPICS) {
    const meta = MATH2_MODULE_META[t.module];
    items.push({
      id: `topic:tec103:${t.id}`,
      targetId: t.id,
      category: 'topic',
      course: 'tec103',
      courseCode: 'TEC 103',
      courseTitle: COURSE_SEARCH_META.tec103.title,
      title: t.title,
      subtitle: `${meta.label} · ${t.summary}`,
      formula: t.keyFormula,
      keywords: `tec103 tec 103 1st year basic engineering mathematics ii complex numbers argand demoivre de moivre euler eulars exponential log circular integration areas volumes polar coordinates sectors differential equations separable linear integrating factor constant coefficients particular integral euler cauchy alar cauchy series arithmetic geometric logarithmic infinite convergence ratio root maclaurin taylor leibnitz power series limits lhopital ${meta.label} ${t.title} ${t.keyFormula ?? ''} ${t.summary}`.toLowerCase(),
    });
  }

  return items;
}

function labItem(
  course: CourseId,
  targetId: string,
  title: string,
  subtitle: string,
  extraKeywords = '',
  benchSimId?: string
): GlobalSearchItem {
  const meta = COURSE_SEARCH_META[course];
  const yr = COURSE_CATALOG_MAP[course].yearLabel;
  return {
    id: `lab:${course}:${benchSimId ?? targetId}`,
    targetId,
    category: 'lab',
    course,
    courseCode: meta.code,
    courseTitle: meta.title,
    title,
    subtitle,
    benchSimId,
    keywords: `${course} ${meta.code} ${meta.title} ${yr} lab simulator ${title} ${subtitle} ${extraKeywords}`.toLowerCase(),
  };
}

function solverItem(
  course: CourseId,
  targetId: string,
  title: string,
  subtitle: string,
  formula?: string,
  extraKeywords = ''
): GlobalSearchItem {
  const meta = COURSE_SEARCH_META[course];
  const yr = COURSE_CATALOG_MAP[course].yearLabel;
  return {
    id: `solver:${course}:${targetId}`,
    targetId,
    category: 'solver',
    course,
    courseCode: meta.code,
    courseTitle: meta.title,
    title,
    subtitle,
    formula,
    keywords: `${course} ${meta.code} ${meta.title} ${yr} solver calculator formula ${title} ${subtitle} ${formula ?? ''} ${extraKeywords}`.toLowerCase(),
  };
}

const LAB_ENTRIES: GlobalSearchItem[] = [
  // ECE 423
  labItem('ece423', LabType.SAMPLING_PCM, '01. Nyquist & PCM Oscilloscope', 'Sampling theorem, aliasing spectral foldover & quantization steps', 'adc quantization sqnr'),
  labItem('ece423', LabType.COMPANDING, '02. μ-Law & A-Law Companding Lab', 'Non-uniform logarithmic compression curves & low-level SNR boost', 'itu-t g.711'),
  labItem('ece423', LabType.LINE_CODING, '03. Baseband Line Coding Lab', 'Unipolar NRZ, Polar RZ, Manchester, AMI & HDB3 PSD waveforms', 'clock recovery dc wander'),
  labItem('ece423', LabType.DELTA_MOD, '04. Delta Modulation & Slope Overload', '1-bit staircase tracking, granular noise & adaptive step threshold', 'adaptive dm'),
  labItem('ece423', LabType.DIGITAL_MOD, '05. Digital Modulation & BER Lab', 'ASK, BPSK, QPSK, BFSK, MSK & 16-QAM constellations + AWGN Q-function BER', 'iq constellation'),
  labItem('ece423', LabType.ANALOG_FILTERS_SYSID, '06. Analog Filters & System ID (PyCircuits)', 'Butterworth, Chebyshev Type I SOS design & Sanathanan-Koerner frequency-response fit', 'butterworth chebyshev filter system id sanathanan koerner pycircuits'),

  // ECE 433
  labItem('ece433', ControlLabType.PID_WINDUP, 'PID, Ziegler–Nichols & Anti-Windup Lab', 'Closed-loop step overshoot, actuator saturation & back-calculation clamping', 'tuning integral windup'),
  labItem('ece433', ControlLabType.BODE_COMP, 'Bode Lead & Lag Compensation Lab', 'Phase margin boost, gain crossover shaping & lead-lag corner frequencies', 'nyquist phase margin'),
  labItem('ece433', ControlLabType.STATE_CANONICAL, 'State-Space & Matrix Exponential e^(At)', 'Controllable/observable canonical forms & state transition response', 'ccf ocf eigenvalue'),
  labItem('ece433', ControlLabType.POLE_OBSERVER, 'Pole Placement & Luenberger Observer Lab', 'Ackermann gain K, observer gain L & integral servo tracking', 'state feedback'),
  labItem('ece433', ControlLabType.PYCIRCUITS_CONTROL, 'PyCircuits Loops, Nyquist, Root Locus & LQR', 'Multi-block diagram reduction, Nyquist & Root Locus plots, ZN, Ackermann & Hamiltonian CARE LQR', 'interconnect block diagram root locus nyquist lqr ackermann ziegler nichols pycircuits'),

  // ECE 471 (PowerLabsView + PowerBenchView sims)
  labItem('ece471', PowerLabType.LINE_CORONA, 'Transmission Line Parameters & Peek Corona Lab', 'AC/DC resistance, GMR, bundled inductance/capacitance & corona V_d / P_c', 'gmr peek corona bundles'),
  labItem('ece471', PowerLabType.DISPATCH_AGC, 'Economic Dispatch & AGC Frequency Lab', 'Lambda-iteration generator scheduling & governor droop / integral ACE', 'lambda dispatch droop'),
  labItem('ece471', PowerLabType.PYCIRCUITS_MNA, 'PyCircuits Buck Converter & MNA Netlist Lab', 'Open/closed-loop DCM Buck PID, parameter sweeps & Shockley diode MNA transient solver', 'buck converter dc-dc pwm mna netlist diode rectifier switch pycircuits'),
  labItem('ece471', 'symmetrical_faults', 'Symmetrical & Fault Simulator', 'Fortescue 0/1/2 phasors plus balanced 3-phase & SLG/LL/DLG fault solver', 'fortescue slg ll dlg', 'symmetrical_faults'),
  labItem('ece471', 'transients_protection', 'Traveling Wave & Protection Lab', 'Bewley reflection lattice, Mho distance Zones 1–3 & IEC IDMT curves', 'bewley mho relay idmt', 'transients_protection'),
  labItem('ece471', 'ems_simulation', 'Energy Management Simulation (ZIP + WLS)', 'Coupled steady-state ZIP voltage stability and WLS state estimation', 'ems zip load wls scada bad data', 'ems_simulation'),
  labItem('ece471', 'zbus_sc', 'Z_bus Short-Circuit & IEC 60909', 'Multi-bus 4×4 Z_bus inversion, peak current i_p & bus sag profile', 'iec 60909 fault zbus', 'zbus_sc'),
  labItem('ece471', 'ac_power_flow', 'Newton-Raphson AC Power Flow Solver', 'Polar Newton-Raphson solver for multi-node transmission bus |V|, δ°, branch losses & PV→PQ Q-limits', 'newton raphson ac power flow load flow ybus jacobian bus voltage phase angle', 'ac_power_flow'),
  labItem('ece471', 'mna_distribution', 'Multi-Bus MNA Distribution Network Solver', 'PyCircuits MNA circuit netlist solver for multi-bus feeders, node voltages & switched capacitor banks', 'mna netlist node voltage distribution feeder radial ring microgrid pycircuits', 'mna_distribution'),
  labItem('ece471', 'tx_zip_networks', 'Transformer 2×2 Y_bus & ZIP Loads', 'Asymmetric off-nominal tap/phase-shift transformer Y_bus & P-V curves', 'tap changer phase shift zip', 'tx_zip_networks'),
  labItem('ece471', 'emt_simulator', 'Dommel EMT Transient Lab', 'Microsecond trapezoidal EMTP switching transient solver', 'emtp bergeron trapezoidal', 'emt_simulator'),
  labItem('ece471', 'state_estimation', 'EMS WLS State Estimation Lab', 'Gauss-Newton WLS solver, chi-squared check & normalized residual test', 'wls jacobian scada', 'state_estimation'),
  labItem('ece471', 'pu_sequence', 'Per-Unit & Sequence Network Builder', 'Interactive D3 diagram builder for Z1/Z2/Z0 sequence graphs & faults', 'd3 per-unit sequence', 'pu_sequence'),

  // ECE 382
  labItem('ece382', MpuLabType.CPU_BUS_FLOW, '1. CPU Buses & Word Flow', 'PC, MAR, MDR, IR & ALU internal bus cycle transfers', 'register transfer'),
  labItem('ece382', MpuLabType.Z80_STEPPER, '2. Z80 Assembly & Stack Stepper', 'Live Z80 registers, flags, SP & memory execution trace', 'ld push pop call ret'),
  labItem('ece382', MpuLabType.MACHINE_TIMING, '3. Machine Cycle Timing & Wait States', 'M1 opcode fetch, Memory Read/Write, I/O cycles & T-states', 'mreq iorq wait state'),
  labItem('ece382', MpuLabType.MEMORY_DECODER, '4. 74LS138 Memory Allocation Map', '2732 EPROM & 6116 SRAM bank address decoding & contention check', 'eprom sram decoder'),
  labItem('ece382', MpuLabType.INTERRUPT_LATENCY, '5. Z80 Interrupt Latency', 'Hardware INT̅/NMI̅ timing vs 8255 Port C polling overhead', 'latency nmi'),
  labItem('ece382', MpuLabType.INTERRUPT_CONTROLLER, '6. Interrupt Controller Lab', 'IM 0/1/2 vectors & Z80 PIO / 8255 daisy-chain priority', 'im0 im1 im2 iei ieo'),
  labItem('ece382', MpuLabType.ESP32_PERIPHERALS, '7. ESP32 GPIO, PWM & ADC Lab', 'DevKit v1 pin rules, LEDC PWM oscilloscope & 12-bit SAR ADC', 'gpio pwm esp32'),
  labItem('ece382', MpuLabType.INTEL_X86_ISA, '8. Intel x86 ISA Lab', '8086 real-mode segmentation, IA-32 & x86-64 virtual paging', 'segment offset cr3'),
  labItem('ece382', MpuLabType.MULTIPLIER_TENSOR_LAB, '9. Binary Multiplier, Wallace & Tensor Core Lab', '6-T FinFET AND cell, half/full adder, 4/8-bit array multiplier, Wallace 3:2 tree & pipelined MAC', 'array multiplier wallace tree carry save booth adder tensor core'),

  // ECE 481
  labItem('ece481', MpuLabType.PIO_DECODER, '1. 74LS138 + Z80 PIO / EPROM Map', 'Port mapping (84H–87H) & EPROM/RAM hardware decoding', '84h 87h port'),
  labItem('ece481', MpuLabType.INTERRUPTS_DEBOUNCE, '2. Interrupts (IM 0–2) & NAND Debounce', 'RST 30H (F7H) opcode injection & 74LS00 cross-coupled SR latch', 'inta debounce rst30'),
  labItem('ece481', MpuLabType.PERIPHERALS_8255_8253, '3. 8255 PPI, 8253 PIT & Keypad→7-Seg', 'Programmable peripheral control words, Mode 0–5 counters & matrix scan', '8255 8253 keypad'),
  labItem('ece481', MpuLabType.APPLICATIONS_ADC_STEPPER, '4. ADC/DAC & 4-Phase Stepper Motor', 'R-2R DAC / SAR ADC quantization & wave/full/half-step drive sequences', 'uln2003 stepper adc dac'),
  labItem('ece481', MpuLabType.INTERRUPT_LATENCY, '5. Z80 Interrupt Latency', 'Hardware INT̅/NMI̅ timing vs 8255 Port C polling overhead', 'latency nmi'),
  labItem('ece481', MpuLabType.INTERRUPT_CONTROLLER, '6. Interrupt Controller Lab', 'IM 0/1/2 vectors & Z80 PIO / 8255 daisy-chain priority', 'im0 im1 im2'),
  labItem('ece481', MpuLabType.ESP32_PERIPHERALS, '7. ESP32 GPIO, PWM & ADC Lab', 'DevKit v1 pin rules, LEDC PWM oscilloscope & 12-bit SAR ADC', 'gpio pwm esp32'),
  labItem('ece481', MpuLabType.INTEL_X86_ISA, '8. Intel x86 ISA Lab', '8086 segmentation, IA-32 & x86-64 paging', 'x86 paging'),
  labItem('ece481', MpuLabType.INTEL_ARCHITECTURE, '9. Intel Architecture Lab', 'x86-64 calling convention, out-of-order pipeline & branch prediction', 'win64 sysv'),
  labItem('ece481', MpuLabType.PIPELINING_HAZARDS, '10. Pipelining Hazards Lab', 'Data (RAW / Load-Use) and control hazards with cycle stepping & manual NOP injection', 'hazard nop stall branch'),
  labItem('ece481', MpuLabType.LINUX_KERNEL_TRACER, '11. Linux Kernel Source & Call Graph Tracer', 'D3 subsystem call-hierarchy graph, Kconfig-to-C tracer, .config analyzer & monolithic vs microkernel flow', 'linux kernel kconfig d3 syscall export_symbol microkernel github'),
  labItem('ece481', MpuLabType.MULTIPLIER_TENSOR_LAB, '12. Binary Multiplier, Wallace & Tensor Core Lab', '6-T FinFET AND cell, array multiplier, pipelined Wallace tree, CUDA FMA vs Tensor Core & ExaFLOP cluster', 'wallace tree carry save booth cuda tensor core exaflop multiplier'),

  // COE 362
  labItem('coe362', DsaLabType.LINKED_LIST_MULTI, '1. Linear & Multi-Linked Structures', 'Singly/Doubly linked pointer rewiring & 2D sparse matrix cross-links', 'node next prev'),
  labItem('coe362', DsaLabType.GRAPH_TRAVERSAL, '2. Graph Traversals & Shortest Path', 'BFS queue, DFS stack & Dijkstra greedy edge relaxation trace', 'bfs dfs dijkstra'),
  labItem('coe362', DsaLabType.SORT_SEARCH, '3. Sorting & Searching Lab', 'Insertion, Merge & Quick Sort + Linear vs. Binary Search comparison', 'quicksort mergesort binary search'),
  labItem('coe362', DsaLabType.MEMORY_ALLOCATOR, '4. Dynamic Memory & Heap Allocator', 'First-Fit, Best-Fit, Worst-Fit, coalescing & external fragmentation', 'malloc free heap'),
  labItem('coe362', DsaLabType.FILE_HANDLING, '5. Sequential, Direct & Indexed Files', 'Compare disk block seeks across Store, Search, List & Update', 'isam b+ tree hashing'),

  // COE 363
  labItem('coe363', OopLabType.CLASS_ENCAPSULATION, '1. Classes, Objects & Encapsulation', 'Visibility rules, class invariants & receiver message passing', 'private protected public'),
  labItem('coe363', OopLabType.INHERITANCE_VTABLE, '2. Inheritance & vtable Polymorphism', 'Static vs. dynamic dispatch in C++, Java & Object Pascal', 'virtual vptr'),
  labItem('coe363', OopLabType.WINDOWS_EVENT_LOOP, '3. Windows Event Loop & Message Queue', 'GetMessage, TranslateMessage, DispatchMessage & WndProc OnPaint', 'win32 gui message'),
  labItem('coe363', OopLabType.SE_UML_SOLID, '4. Software Engineering & SOLID Refactoring', 'SRP, OCP, DIP & UML Composition vs. Aggregation', 'solid uml design patterns'),

  // ECE 341
  labItem('ece341', EmLabType.MAXWELL_POTENTIALS, '1. Maxwell, Retarded Potentials & TEM Wave', 'Lorenz condition, causal delay R/v & orthogonal E/H wave field', 'lorenz gauge poynting'),
  labItem('ece341', EmLabType.CONDUCTOR_SKIN_DEPTH, '2. Lossy Media & Skin Depth Lab', 'Loss tangent σ/(ωε), α, β, skin depth δ & 45° impedance lag', 'conductor attenuation'),
  labItem('ece341', EmLabType.PLASMA_FERRITE, '3. Ionized Plasma & Ferrite Tensor Lab', 'Plasma angular frequency ω_p cutoff & Polder [μ] Faraday rotation', 'ionosphere gyrotropic'),
  labItem('ece341', EmLabType.FRESNEL_POLARIZATION, '4. Snell, Fresnel, Brewster & Polarization', 'Oblique reflection Γ_∥/Γ_⊥, θ_B, total internal reflection & polarization ellipse', 'brewster tir snell'),

  // TEC 101
  labItem('tec101', MathLabType.SET_POLYNOMIAL, '1. Set Algebra & Remainder Theorem Lab', 'Venn De Morgan verification & synthetic cubic polynomial division', 'venn complement union intersection factor theorem'),
  labItem('tec101', MathLabType.TRIG_HYPERBOLIC, '2. Circular, Hyperbolic & Exp/Log Lab', 'Compare sin/cos vs sinh/cosh/tanh, exponential e^x & ln(x) curves', 'hyperbolic osborne parity inverse step'),
  labItem('tec101', MathLabType.VECTOR_MECHANICS, '3. Vector Products, Ratio & Mechanics Lab', 'Dot/cross geometry, Ratio Theorem & 3D torque τ = r × F', 'scalar vector product unit vector work equilibrium'),
  labItem('tec101', MathLabType.MATRIX_EIGEN_LU, '4. Gauss, LU, Cramer & Eigenmodes Lab', '3×3 row ops, Doolittle A = L·U, matrix inverse & 2×2 eigenvectors', 'determinant rank homogeneous cramer'),

  // TEC 103
  labItem('tec103', Math2LabType.ARGAND_DEMOIVRE, '1. Argand Plane, De Moivre & Euler Lab', 'Complex quadratic roots, nth-root polygon, e^(jθ) circular form & ln(z)', 'argand demoivre complex logarithm euler'),
  labItem('tec103', Math2LabType.POLAR_AREA_VOLUME, '2. Polar Sectors & Volume of Revolution Lab', 'Cardioid/rose polar sector sweep ½∫r²dθ & π∫y²dx disk integration', 'polar area volume cardioid rose'),
  labItem('tec103', Math2LabType.ODE_PHASE_SOLVER, '3. Differential Equations & Euler–Cauchy Lab', '1st-order μ(x), 2nd-order constant-coeff PI resonance & Euler–Cauchy', 'ode integrating factor particular integral alar cauchy'),
  labItem('tec103', Math2LabType.SERIES_TAYLOR_LHOPITAL, '4. Series, Taylor, Leibnitz & L’Hôpital Lab', 'Maclaurin partial-sum convergence, power radius R & 0/0 limits', 'taylor maclaurin ratio test leibnitz lhopital'),
];

const SOLVER_ENTRIES: GlobalSearchItem[] = [
  // ECE 423
  solverItem('ece423', 'pcm_snr', 'PCM Bit Rate & Overall SNR Solver', 'Calculates Nyquist rate, PCM bit rate Rb, SQNR (6.02n+1.76) & threshold SNR', 'SQNR = 6.02n + 1.76 dB'),
  solverItem('ece423', 'tdm_frame', 'TDM Frame Multiplexer Solver', 'Computes composite bit rate, slot duration & framing efficiency', 'Rb_total = Σ fs_i · n_i + sync'),
  solverItem('ece423', 'companding', 'μ-Law & A-Law Companding Solver', 'Logarithmic compressor/expander transfer values and dynamic range gain', 'y = sgn(x)·ln(1+μ|x|)/ln(1+μ)'),
  solverItem('ece423', 'shannon', 'Shannon Channel Capacity Solver', 'Solves C = B·log₂(1 + S/N) and minimum Eb/N0 Shannon limit checks', 'C = B·log₂(1 + SNR)'),
  solverItem('ece423', 'delta_mod', 'Delta Modulation & Slope Overload Solver', 'Finds maximum undistorted amplitude A_max and granular noise power', 'Δ·fs ≥ 2π·fm·Am'),
  solverItem('ece423', 'modulation', 'Modulation BW, Efficiency η & BER Solver', 'Evaluates passband null bandwidth, spectral efficiency & Q(x) BER', 'η = Rb / B'),

  // ECE 433
  solverItem('ece433', 'zn_tuning', 'Ziegler–Nichols PID Tuning Solver', 'Method 1 open-loop (L, T) and Method 2 ultimate gain (Ku, Tu) tables', 'Kp = 0.6·Ku ; Ti = 0.5·Tu'),
  solverItem('ece433', 'opamp_pid', 'Op-Amp PID Circuit Component Solver', 'Maps Kp, Ki, Kd to op-amp resistor and capacitor values (Rf, Ri, Cf, Cd)', 'C(s) = -Zf(s)/Zi(s)'),
  solverItem('ece433', 'lead_lag', 'Frequency Lead / Lag Compensator Solver', 'Computes α/β ratio, ω_m, zero/pole corners & phase margin boost φ_max', 'sin(φ_max) = (1 - α)/(1 + α)'),
  solverItem('ece433', 'canonical_ss', 'Canonical State-Space Realizer', 'Builds Controllable (CCF) and Observable (OCF) state matrices from G(s)', 'ẋ = Ax + Bu ; y = Cx'),
  solverItem('ece433', 'matrix_exp', 'Matrix Exponential e^(At) Solver', 'Evaluates 2×2 state transition matrix Φ(t) via Laplace resolvent (sI−A)⁻¹', 'Φ(t) = ℒ⁻¹{(sI - A)⁻¹}'),
  solverItem('ece433', 'kalman_rank', 'Kalman & Gilbert Controllability/Observability Solver', 'Checks rank of [B AB] and [C; CA] controllability/observability matrices', 'rank([B AB]) = n'),
  solverItem('ece433', 'pole_place', 'Ackermann Pole Placement & Observer Solver', 'Computes full-state feedback gain K and Luenberger observer gain L', 'K = [0 ... 1] M_c⁻¹ α_c(A)'),

  // ECE 471
  solverItem('ece471', 'dc_ac_resistance', 'DC & AC Line Resistance Solver (Q3)', 'Computes conductor DC resistance ρl/A and AC skin-effect adjusted ohms', 'R_dc = ρ·l / A'),
  solverItem('ece471', 'line_inductance', 'GMR & Line Inductance Solver (Q4)', 'Evaluates GMR = 0.7788r, GMD and mH/km phase inductance', 'L = 0.2·ln(GMD / GMR) mH/km'),
  solverItem('ece471', 'line_capacitance', 'Line Capacitance & Charging Current Solver (Q5)', 'Calculates phase-to-neutral C_n and charging current I_c (A/phase)', 'C_n = 2πε₀ / ln(GMD / r)'),
  solverItem('ece471', 'bundled_gmr', 'Bundled Conductor GMR Solver (Q6)', 'Computes equivalent geometric mean radius Ds^b for 2, 3, or 4 subconductors', 'Ds^b = (n·r·A^(n-1))^(1/n)'),
  solverItem('ece471', 'peek_corona', 'Peek Corona Disruptive Voltage & Loss Solver (Q7)', 'Calculates critical V_d, visual V_v, air density δ & fair/foul corona P_c', 'V_d = m₀·g₀·δ·r·ln(D/r)'),
  solverItem('ece471', 'econ_dispatch', 'Economic Dispatch λ-Iteration Solver', 'Solves equal incremental cost λ and unit MW split with P_min/P_max limits', 'dC_i/dP_i = b_i + 2c_i·P_i = λ'),
  solverItem('ece471', 'symmetrical_comp', 'Fortescue 0/1/2 Symmetrical Components Solver', 'Transforms Va, Vb, Vc phasors to/from V0, V1, V2 via operator a = 1∠120°', 'V012 = (1/3)·A⁻¹·Vabc'),
  solverItem('ece471', 'power_faults', 'SLG, LL, DLG & 3ϕ Fault Current Solver', 'Computes sequence currents Ia0/Ia1/Ia2 and phase fault currents/voltages', 'Ia1 = Vf / (Z1 + Z2 + Z0 + 3Zf)'),
  solverItem('ece471', 'pu_traveling_wave', 'Bewley Traveling Wave Reflection Solver', 'Calculates reflection/refraction Γ, τ and stepped junction voltages', 'Γ_L = (Z_L - Z_c)/(Z_L + Z_c)'),
  solverItem('ece471', 'tx_ybus_2x2', 'Transformer 2×2 Off-Nominal Y_bus Solver', 'Builds asymmetric 2×2 tap ratio & phase-shift transformer admittance block', 'Y_ij = -y/(a·e^(-jθ))'),
  solverItem('ece471', 'zip_load', 'ZIP Load Voltage Sag & Power Solver', 'Evaluates constant Z/I/P load power and voltage stability sensitivity', 'P(V) = P₀[Zp(V/V₀)² + Ip(V/V₀) + Pp]'),
  solverItem('ece471', 'emt_trapezoidal', 'Dommel EMT Trapezoidal Step Solver', 'Computes companion conductance G_eq and history current I_hist per Δt', 'G_L = Δt / (2L) ; G_C = 2C / Δt'),
  solverItem('ece471', 'wls_state_est', 'EMS WLS State Estimation Solver', 'Runs weighted least squares state estimation, χ² test & bad-data residual', 'x̂ = x + (HᵀW H)⁻¹ HᵀW (z - h(x))'),

  // ECE 382 & ECE 481 (MpuSolverView supports both)
  ...(['ece382', 'ece481'] as CourseId[]).flatMap((c) => [
    solverItem(c, 'stack_trace', 'Stack Pointer & PUSH/POP Tracer', 'Traces 16-bit SP decrement/increment across CALL, PUSH, POP & RET', 'SP_after = SP - 2·(pushes - pops)'),
    solverItem(c, 'delay_loop', 'Z80 Delay Loop & T-State Solver', 'Calculates inner/outer loop counts and clock cycles for exact timing delays', 'T_total = T_states / f_clk'),
    solverItem(c, 'memory_sizing', 'Memory Chip Size & Address Lines Solver', 'Determines address/data pins, chip count & hex address boundaries', 'Capacity = 2ⁿ × word bits'),
    solverItem(c, 'io_decoder', '8255 Control Word & Z80 PIO Solver', 'Decodes 8255 PPI mode/port words and Z80 PIO Mode 0–3 control bytes', 'CWR bit7=1 (Mode Set)'),
    solverItem(c, 'timer_8253', '8253 PIT Counter & Baud Divider Solver', 'Computes 16-bit initial count N (hex/dec) for Mode 2/3 square waves', 'N = f_clk / f_out'),
    solverItem(c, 'adc_dac', 'ADC/DAC Resolution & Quantization Solver', 'Evaluates step size ΔV_LSB, binary code & full-scale settling margins', 'ΔV = V_ref / 2ⁿ'),
  ]),

  // COE 362
  solverItem('coe362', 'complexity_analyzer', 'Algorithm Complexity & Master Theorem Solver', 'Solves T(n) = aT(n/b) + Θ(n^d) and compares asymptotic Big-O growth', 'T(n) = aT(n/b) + f(n)'),
  solverItem('coe362', 'hash_load_calc', 'Hash Table & Load Factor Solver', 'Computes load factor α = n/M and expected linear-probe / chaining seeks', 'α = n / M'),
  solverItem('coe362', 'heap_frag_calc', 'Heap Fragmentation & Fit Solver', 'Measures free-pool bytes, largest contiguous block & external fragmentation %', 'Frag = 1 - (maxFree / totalFree)'),
  solverItem('coe362', 'file_io_calc', 'File Blocking Factor (BFR) & Disk Seeks Solver', 'Computes records/block, sequential scan seeks & B+ tree index levels', 'BFR = ⌊BlockSize / RecordSize⌋'),

  // COE 363
  solverItem('coe363', 'cohesion_coupling_calc', 'Modularity: Cohesion & Coupling Evaluator', 'Scores class encapsulation discipline, afferent/efferent coupling & LCOM', 'High Cohesion ↑ + Low Coupling ↓'),
  solverItem('coe363', 'vtable_calc', 'vtable Slots & 64-bit Object Footprint Solver', 'Computes C++ instance size with vptr, field alignment padding & virtual slots', 'sizeof(Obj) = 8(vptr) + aligned fields'),
  solverItem('coe363', 'event_queue_calc', 'Windows Event Queue Latency Solver', 'Calculates GUI message-loop CPU utilization and 60 Hz frame budget margin', 'U = rate · handler_ms / 1000'),

  // ECE 341
  solverItem('ece341', 'skin_depth_calc', 'Lossy Conductor & Skin Depth Solver', 'Computes σ/(ωε) regime, α, β, skin depth δ, phase velocity & η_c angle', 'δ = 1 / √(π f μ σ)'),
  solverItem('ece341', 'plasma_ferrite_calc', 'Plasma ω_p & Ferrite Tensor Solver', 'Calculates plasma cutoff f_p, μ_eff, Larmor ω_0 and Polder matrix [μ]', 'ω_p = √(N_e e² / (m_e ε₀))'),
  solverItem('ece341', 'fresnel_brewster_calc', 'Snell, Fresnel & Brewster Angle Solver', 'Evaluates θ_t, critical TIR angle θ_c, Brewster θ_B & Γ_∥ / Γ_⊥', 'tan(θ_B) = √(ε₂ / ε₁)'),

  // TEC 101
  solverItem('tec101', 'partial_fractions', 'Partial Fraction Decomposition Solver', 'Solves A/(x−r₁) + B/(x−r₂) residues by Heaviside cover-up', '(px+q)/[(x−r₁)(x−r₂)] = A/(x−r₁) + B/(x−r₂)'),
  solverItem('tec101', 'poly_remainder', 'Remainder & Factor Theorem Solver', 'Runs synthetic division Q(x) and tests root factor R = P(c) = 0', 'P(x) = (x − c)Q(x) + P(c)'),
  solverItem('tec101', 'trig_hyperbolic_calc', 'Hyperbolic, Circular & Exp/Log Solver', 'Evaluates sinh/cosh/tanh, cosh²x − sinh²x = 1, e^x & ln(x)', 'cosh x = (e^x + e^(−x))/2'),
  solverItem('tec101', 'vector_products_calc', 'Vector Dot/Cross & Ratio Theorem Solver', 'Computes |a|, |b|, a·b, a×b, angle θ, projection & Ratio section point', 'a·b = |a||b|cosθ ; P = (na+mb)/(m+n)'),
  solverItem('tec101', 'matrix_3x3_calc', '3×3 Cramer, Gauss, Inverse & LU Solver', 'Computes det(A), rank, A⁻¹, Cramer x_i and Doolittle A = L·U', 'A = L·U ; x_i = det(A_i)/det(A)'),
  solverItem('tec101', 'eigen_2x2_calc', '2×2 Eigenvalue & Eigenvector Solver', 'Solves λ² − tr(A)λ + det(A) = 0 and extracts invariant eigenvectors', 'det(A − λI) = 0'),

  // TEC 103
  solverItem('tec103', 'complex_demoivre', 'Complex, De Moivre & Complex Log Solver', 'Solves quadratic complex roots, zⁿ, z^(1/n), e^(jθ) circular identities & ln(z)', 'z_k = r^(1/n) ∠(θ+2πk)/n'),
  solverItem('tec103', 'polar_volume_calc', 'Polar Sector & Revolution Volume Solver', 'Computes polar area ½∫r²dθ, planar area ∫y dx & revolution volume π∫y²dx', 'A = ½ ∫ r(θ)² dθ ; V = π ∫ y² dx'),
  solverItem('tec103', 'ode_first_order', '1st-Order Separable & Linear ODE Solver', 'Evaluates integrating factor μ(x) = exp(∫P dx) and explicit y(x)', 'y′ + P(x)y = Q(x)'),
  solverItem('tec103', 'ode_second_order', 'Constant-Coeff, PI & Euler–Cauchy ODE Solver', 'Solves complementary y_c, resonant particular integral y_p & Euler–Cauchy modes', 'ay′′ + by′ + cy = g(x) ; ax²y′′ + bxy′ + cy = 0'),
  solverItem('tec103', 'series_convergence', 'AP/GP, Convergence Tests & Taylor Solver', 'Evaluates S_n, S_∞, Ratio Test radius R & Maclaurin series errors', 'S_∞ = a/(1−r) ; R = lim |c_n/c_{n+1}|'),
  solverItem('tec103', 'leibnitz_lhopital', 'Leibnitz nth-Derivative & L’Hôpital Limit Solver', 'Builds (uv)^(n) binomial terms and resolves 0/0 or ∞/∞ indeterminate limits', '(uv)^(n) = Σ C(n,k) u^(n−k) v^(k)'),
];

let cachedItems: GlobalSearchItem[] | null = null;

export function getGlobalSearchItems(): GlobalSearchItem[] {
  if (!cachedItems) {
    cachedItems = [...buildTopicEntries(), ...LAB_ENTRIES, ...SOLVER_ENTRIES];
  }
  return cachedItems;
}

export function searchGlobalCatalog(
  query: string,
  options?: {
    category?: 'all' | GlobalSearchCategory;
    courseFilter?: 'all' | CourseId;
    activeCourse?: CourseId;
  }
): GlobalSearchItem[] {
  const all = getGlobalSearchItems();
  const q = query.trim().toLowerCase();
  const cat = options?.category ?? 'all';
  const cf = options?.courseFilter ?? 'all';
  const activeCourse = options?.activeCourse;

  const filtered = all.filter((item) => {
    if (cat !== 'all' && item.category !== cat) return false;
    if (cf !== 'all' && item.course !== cf) return false;
    return true;
  });

  if (!q) {
    // When query is empty, prioritize active course items first (mix of topics, labs, solvers)
    return [...filtered]
      .sort((a, b) => {
        const aCur = a.course === activeCourse ? 0 : 1;
        const bCur = b.course === activeCourse ? 0 : 1;
        if (aCur !== bCur) return aCur - bCur;
        const order = { topic: 0, lab: 1, solver: 2 };
        return order[a.category] - order[b.category];
      })
      .slice(0, 30);
  }

  const terms = q.split(/\s+/).filter(Boolean);
  const scored: { item: GlobalSearchItem; score: number }[] = [];

  for (const item of filtered) {
    const titleLow = item.title.toLowerCase();
    const codeLow = item.courseCode.toLowerCase();
    const formulaLow = (item.formula ?? '').toLowerCase();
    const allMatch = terms.every(
      (term) =>
        item.keywords.includes(term) ||
        titleLow.includes(term) ||
        codeLow.includes(term) ||
        formulaLow.includes(term)
    );
    if (!allMatch) continue;

    let score = 0;
    if (item.course === activeCourse) score += 25;
    if (titleLow === q) score += 120;
    else if (titleLow.startsWith(q)) score += 70;
    else if (titleLow.includes(q)) score += 45;
    for (const term of terms) {
      if (titleLow.includes(term)) score += 18;
      if (codeLow.includes(term)) score += 12;
      if (formulaLow.includes(term)) score += 10;
    }
    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 40).map((s) => s.item);
}
