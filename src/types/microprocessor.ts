export type MpuCourseCode = 'ece382' | 'ece481';

export enum MpuModule {
  // ECE 382: Microprocessor Systems & Assembly Language Programming
  MPU_ARCH = 'mpu_arch',
  MPU_ISA = 'mpu_isa',
  MPU_TIMING_MEM = 'mpu_timing_mem',
  MPU_IO_DMA = 'mpu_io_dma',
  // ECE 481: Microprocessor Interfacing & Applications
  IFC_DECODING = 'ifc_decoding',
  IFC_INTERRUPTS = 'ifc_interrupts',
  IFC_PIO_HANDSHAKE = 'ifc_pio_handshake',
  IFC_PERIPHERALS_APPS = 'ifc_peripherals_apps',
}

export enum MpuLabType {
  // ECE 382 Labs
  CPU_BUS_FLOW = 'cpu_bus_flow',
  MACHINE_TIMING = 'machine_timing',
  MEMORY_DECODER = 'memory_decoder',
  Z80_STEPPER = 'z80_stepper',
  // ECE 481 Labs
  PIO_DECODER = 'pio_decoder',
  INTERRUPTS_DEBOUNCE = 'interrupts_debounce',
  PERIPHERALS_8255_8253 = 'peripherals_8255_8253',
  APPLICATIONS_ADC_STEPPER = 'applications_adc_stepper',
  INTERRUPT_LATENCY = 'interrupt_latency',
  INTERRUPT_CONTROLLER = 'interrupt_controller',
  ESP32_PERIPHERALS = 'esp32_peripherals',
  INTEL_X86_ISA = 'intel_x86_isa',
  INTEL_ARCHITECTURE = 'intel_architecture',
  PIPELINING_HAZARDS = 'pipelining_hazards',
  LINUX_KERNEL_TRACER = 'linux_kernel_tracer',
  MULTIPLIER_TENSOR_LAB = 'multiplier_tensor_lab',
}

export interface MpuSyllabusTopic {
  id: string;
  course: MpuCourseCode;
  module: MpuModule;
  title: string;
  keyFormula?: string;
  catPriority: 'Critical' | 'High' | 'Exam Core';
  summary: string;
  recommendedLab?: MpuLabType;
  recommendedCalc?: string;
}

export interface MpuPrinciple {
  id: string;
  course: MpuCourseCode;
  module: MpuModule;
  title: string;
  plainEnglishIntuition: string;
  physicalMechanism: string;
  whyItMatters: string;
  commonMisconception: string;
  pioneerHighlight: string;
  recommendedLab?: MpuLabType;
  recommendedCalc?: string;
}

export interface MpuMilestone {
  id: string;
  course: MpuCourseCode;
  year: string;
  yearNumeric: number;
  era: '1970s Birth' | '1976–1985 Z80 & LSI' | '1990s–Modern SoC';
  module: MpuModule;
  pioneer: string;
  affiliation: string;
  breakthrough: string;
  storyAndContext: string;
  courseConnection: string;
  recommendedLab?: MpuLabType;
}

export interface MpuEssayPrompt {
  id: string;
  course: MpuCourseCode;
  module: MpuModule;
  catRelevance: 'CAT 2 Exact' | 'Final Exam Exact' | 'Exam Core';
  title: string;
  question: string;
  marksGuide: string;
  keyPoints: string[];
  modelAnswer: string;
  recommendedLab?: MpuLabType;
}

export interface MpuFlashcard {
  id: string;
  course: MpuCourseCode;
  syllabusTopicId: string;
  module: MpuModule;
  title: string;
  catPriority: 'Critical' | 'High' | 'Exam Core';
  formulaDisplay: string;
  variableLegend: string[];
  promptQuestion: string;
  practicalApplication: string;
  systemConsequence: string;
  catTrap: string;
  recommendedLab?: MpuLabType;
  recommendedCalc?: string;
}

export interface MpuWorkedExample {
  id: string;
  course: MpuCourseCode;
  module: MpuModule;
  title: string;
  catRelevance: 'CAT 2 Exact Match' | 'Final Exam Exact' | 'High-Yield Core';
  problemStatement: string;
  given: string[];
  find: string[];
  governingEquations: string[];
  steps: {
    label: string;
    calculation: string;
    note?: string;
  }[];
  finalAnswer: string;
  examTrap: string;
}

export interface MpuQuizQuestion {
  id: string;
  course: MpuCourseCode;
  module: MpuModule;
  topic: string;
  catHighYield: boolean;
  difficulty: 'Standard' | 'Analytical';
  question: string;
  options: string[];
  correctIndex: number;
  formulaHint: string;
  explanation: string;
}

export interface MpuMissedTopic {
  questionId: string;
  topic: string;
  module: MpuModule;
}

export interface MpuFailedAttempt {
  id: string;
  title: string;
  module: MpuModule;
  source: 'calculator' | 'example' | 'essay';
  recommendedCalc?: string;
  recommendedLab?: MpuLabType;
  failCount: number;
  lastFailedAt: number;
  lastReason: string;
}

export interface MpuQuizAttempt {
  id: string;
  mode: 'cat_sprint' | 'module_drill_a' | 'module_drill_b' | 'full_exam';
  timestamp: number;
  score: number;
  total: number;
  durationSeconds: number;
  moduleBreakdown: Record<string, { correct: number; total: number }>;
  missedTopics?: MpuMissedTopic[];
  correctQuestionIds?: string[];
}

export interface MpuProgressState {
  completedTopics: string[];
  masteredExamples: string[];
  masteredEssays: string[];
  quizAttempts: MpuQuizAttempt[];
  failedSolverAttempts: MpuFailedAttempt[];
  resolvedWeakQuizIds: string[];
}
