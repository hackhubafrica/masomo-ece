import { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AppTheme, TopNav } from './components/TopNav';
import { StudySprintView } from './components/StudySprintView';
import { TheoryHistoryView } from './components/TheoryHistoryView';
import { SignalLabsView } from './components/SignalLabsView';
import { PracticalBenchView } from './components/PracticalBenchView';
import { SolverFormulasView } from './components/SolverFormulasView';
import { TimedQuizView } from './components/TimedQuizView';
import { ControlStudySprintView } from './components/ece433/ControlStudySprintView';
import { ControlTheoryView } from './components/ece433/ControlTheoryView';
import { ControlLabsView } from './components/ece433/ControlLabsView';
import { ControlBenchView } from './components/ece433/ControlBenchView';
import { ControlSolverView } from './components/ece433/ControlSolverView';
import { ControlQuizView } from './components/ece433/ControlQuizView';
import { PowerStudySprintView } from './components/ece471/PowerStudySprintView';
import { PowerTheoryView } from './components/ece471/PowerTheoryView';
import { PowerLabsView } from './components/ece471/PowerLabsView';
import { PowerBenchTabId, PowerBenchView } from './components/ece471/PowerBenchView';
import { PowerSolverView } from './components/ece471/PowerSolverView';
import { PowerQuizView } from './components/ece471/PowerQuizView';
import { ConfettiBurstEvent, ConfettiShower } from './components/ConfettiShower';
import { SYLLABUS_TOPICS } from './data/syllabusData';
import { CONTROL_SYLLABUS_TOPICS } from './data/ece433SyllabusData';
import { POWER_SYLLABUS_TOPICS } from './data/ece471SyllabusData';
import {
  CONTROL_ESSAY_PROMPTS,
} from './data/ece433TheoryData';
import { CONTROL_WORKED_EXAMPLES } from './data/ece433PracticeData';
import { POWER_ESSAY_PROMPTS } from './data/ece471TheoryData';
import { POWER_WORKED_EXAMPLES } from './data/ece471PracticeData';
import {
  FailedSolverAttempt,
  LabType,
  QuizAttempt,
  StudyProgressState,
  WorkspaceTab,
} from './types/ece423';
import {
  ControlFailedAttempt,
  ControlLabType,
  ControlProgressState,
  ControlQuizAttempt,
  CourseId,
} from './types/ece433';
import {
  PowerFailedAttempt,
  PowerLabType,
  PowerProgressState,
  PowerQuizAttempt,
} from './types/ece471';
import { MpuStudySprintView } from './components/mpu/MpuStudySprintView';
import { MpuTheoryView } from './components/mpu/MpuTheoryView';
import { MpuLabsView } from './components/mpu/MpuLabsView';
import { MpuBenchView } from './components/mpu/MpuBenchView';
import { MpuSolverView } from './components/mpu/MpuSolverView';
import { MpuQuizView } from './components/mpu/MpuQuizView';
import { MPU_SYLLABUS_TOPICS } from './data/mpuSyllabusData';
import { MPU_ESSAY_PROMPTS } from './data/mpuTheoryData';
import { MPU_WORKED_EXAMPLES } from './data/mpuPracticeData';
import {
  MpuCourseCode,
  MpuFailedAttempt,
  MpuLabType,
  MpuProgressState,
  MpuQuizAttempt,
} from './types/microprocessor';
import { DsaStudySprintView } from './components/coe362/DsaStudySprintView';
import { DsaTheoryView } from './components/coe362/DsaTheoryView';
import { DsaLabsView } from './components/coe362/DsaLabsView';
import { DsaBenchView } from './components/coe362/DsaBenchView';
import { DsaSolverView } from './components/coe362/DsaSolverView';
import { DsaQuizView } from './components/coe362/DsaQuizView';
import { DSA_SYLLABUS_TOPICS } from './data/coe362SyllabusData';
import { DSA_ESSAY_PROMPTS } from './data/coe362TheoryData';
import { DSA_WORKED_EXAMPLES } from './data/coe362PracticeData';
import {
  DsaFailedAttempt,
  DsaLabType,
  DsaProgressState,
  DsaQuizAttempt,
} from './types/coe362';
import { OopStudySprintView } from './components/coe363/OopStudySprintView';
import { OopTheoryView } from './components/coe363/OopTheoryView';
import { OopLabsView } from './components/coe363/OopLabsView';
import { OopBenchView } from './components/coe363/OopBenchView';
import { OopSolverView } from './components/coe363/OopSolverView';
import { OopQuizView } from './components/coe363/OopQuizView';
import { OOP_SYLLABUS_TOPICS } from './data/coe363SyllabusData';
import { OOP_ESSAY_PROMPTS } from './data/coe363TheoryData';
import { OOP_WORKED_EXAMPLES } from './data/coe363PracticeData';
import {
  OopFailedAttempt,
  OopLabType,
  OopProgressState,
  OopQuizAttempt,
} from './types/coe363';
import { EmStudySprintView } from './components/ece341/EmStudySprintView';
import { EmTheoryView } from './components/ece341/EmTheoryView';
import { EmLabsView } from './components/ece341/EmLabsView';
import { EmBenchView } from './components/ece341/EmBenchView';
import { EmSolverView } from './components/ece341/EmSolverView';
import { EmQuizView } from './components/ece341/EmQuizView';
import { EM_SYLLABUS_TOPICS } from './data/ece341SyllabusData';
import { EM_ESSAY_PROMPTS } from './data/ece341TheoryData';
import { EM_WORKED_EXAMPLES } from './data/ece341PracticeData';
import {
  EmFailedAttempt,
  EmLabType,
  EmProgressState,
  EmQuizAttempt,
} from './types/ece341';
import { MathStudySprintView } from './components/tec101/MathStudySprintView';
import { MathTheoryView } from './components/tec101/MathTheoryView';
import { MathLabsView } from './components/tec101/MathLabsView';
import { MathBenchView } from './components/tec101/MathBenchView';
import { MathSolverView } from './components/tec101/MathSolverView';
import { MathQuizView } from './components/tec101/MathQuizView';
import { MATH_SYLLABUS_TOPICS } from './data/tec101SyllabusData';
import { MATH_ESSAY_PROMPTS } from './data/tec101TheoryData';
import { MATH_WORKED_EXAMPLES } from './data/tec101PracticeData';
import {
  MathFailedAttempt,
  MathLabType,
  MathProgressState,
  MathQuizAttempt,
} from './types/tec101';
import { Math2StudySprintView } from './components/tec103/Math2StudySprintView';
import { Math2TheoryView } from './components/tec103/Math2TheoryView';
import { Math2LabsView } from './components/tec103/Math2LabsView';
import { Math2BenchView } from './components/tec103/Math2BenchView';
import { Math2SolverView } from './components/tec103/Math2SolverView';
import { Math2QuizView } from './components/tec103/Math2QuizView';
import { MATH2_SYLLABUS_TOPICS } from './data/tec103SyllabusData';
import { MATH2_ESSAY_PROMPTS } from './data/tec103TheoryData';
import { MATH2_WORKED_EXAMPLES } from './data/tec103PracticeData';
import {
  Math2FailedAttempt,
  Math2LabType,
  Math2ProgressState,
  Math2QuizAttempt,
} from './types/tec103';
import {
  ACADEMIC_YEARS,
  COURSE_CATALOG,
  COURSE_CATALOG_MAP,
  CourseAcademicYear,
} from './data/courseCatalog';
import { ConceptPreviewDrawer } from './components/knowledge/ConceptPreviewDrawer';
import { KnowledgeGraphModal } from './components/knowledge/KnowledgeGraphModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { GlobalSearchItem } from './data/globalSearchData';
import { SearchHighlightTarget, TopicJumpTarget } from './types/knowledgeGraph';
import { NotesView } from './components/notes/NotesView';
import { StudyNote } from './types/notes';
import {
  loadStudyNotes,
  mergeIncomingNotes,
  saveStudyNotes,
} from './utils/notesStorage';

const STORAGE_KEY_423 = 'ece423_study_progress_v1';
const STORAGE_KEY_433 = 'ece433_control_progress_v1';
const STORAGE_KEY_471 = 'ece471_power_progress_v1';
const STORAGE_KEY_382 = 'ece382_mpu_progress_v1';
const STORAGE_KEY_481 = 'ece481_ifc_progress_v1';
const STORAGE_KEY_362 = 'coe362_dsa_progress_v1';
const STORAGE_KEY_363 = 'coe363_oop_progress_v1';
const STORAGE_KEY_341 = 'ece341_em_progress_v1';
const STORAGE_KEY_101 = 'tec101_math_progress_v1';
const STORAGE_KEY_103 = 'tec103_math2_progress_v1';
const COURSE_STORAGE_KEY = 'ece_active_course_v1';
const THEME_STORAGE_KEY = 'ece_theme_v1';

function loadInitialTheme(): AppTheme {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
    return 'light';
  } catch {
    return 'light';
  }
}

const DEFAULT_PROGRESS_423: StudyProgressState = {
  completedTopics: [],
  masteredExamples: [],
  masteredEssays: [],
  quizAttempts: [],
  failedSolverAttempts: [],
  resolvedWeakQuizIds: [],
};

const DEFAULT_PROGRESS_433: ControlProgressState = {
  completedTopics: [],
  masteredExamples: [],
  masteredEssays: [],
  quizAttempts: [],
  failedSolverAttempts: [],
  resolvedWeakQuizIds: [],
};

const DEFAULT_PROGRESS_471: PowerProgressState = {
  completedTopics: [],
  masteredExamples: [],
  masteredEssays: [],
  quizAttempts: [],
  failedSolverAttempts: [],
  resolvedWeakQuizIds: [],
};

const DEFAULT_PROGRESS_MPU: MpuProgressState = {
  completedTopics: [],
  masteredExamples: [],
  masteredEssays: [],
  quizAttempts: [],
  failedSolverAttempts: [],
  resolvedWeakQuizIds: [],
};

const DEFAULT_PROGRESS_362: DsaProgressState = {
  completedTopics: [],
  masteredExamples: [],
  masteredEssays: [],
  quizAttempts: [],
  failedSolverAttempts: [],
  resolvedWeakQuizIds: [],
};

const DEFAULT_PROGRESS_363: OopProgressState = {
  completedTopics: [],
  masteredExamples: [],
  masteredEssays: [],
  quizAttempts: [],
  failedSolverAttempts: [],
  resolvedWeakQuizIds: [],
};

const DEFAULT_PROGRESS_341: EmProgressState = {
  completedTopics: [],
  masteredExamples: [],
  masteredEssays: [],
  quizAttempts: [],
  failedSolverAttempts: [],
  resolvedWeakQuizIds: [],
};

const DEFAULT_PROGRESS_101: MathProgressState = {
  completedTopics: [],
  masteredExamples: [],
  masteredEssays: [],
  quizAttempts: [],
  failedSolverAttempts: [],
  resolvedWeakQuizIds: [],
};

const DEFAULT_PROGRESS_103: Math2ProgressState = {
  completedTopics: [],
  masteredExamples: [],
  masteredEssays: [],
  quizAttempts: [],
  failedSolverAttempts: [],
  resolvedWeakQuizIds: [],
};

function loadInitialCourse(): CourseId {
  try {
    const raw = window.localStorage.getItem(COURSE_STORAGE_KEY);
    if (
      raw === 'tec101' ||
      raw === 'tec103' ||
      raw === 'ece433' ||
      raw === 'ece471' ||
      raw === 'ece382' ||
      raw === 'ece481' ||
      raw === 'coe362' ||
      raw === 'coe363' ||
      raw === 'ece341'
    ) {
      return raw;
    }
    return 'ece423';
  } catch {
    return 'ece423';
  }
}

function loadInitialProgress101(): MathProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_101);
    if (!raw) return DEFAULT_PROGRESS_101;
    const parsed = JSON.parse(raw) as Partial<MathProgressState>;
    return {
      completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
      masteredExamples: Array.isArray(parsed.masteredExamples) ? parsed.masteredExamples : [],
      masteredEssays: Array.isArray(parsed.masteredEssays) ? parsed.masteredEssays : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      failedSolverAttempts: Array.isArray(parsed.failedSolverAttempts)
        ? parsed.failedSolverAttempts
        : [],
      resolvedWeakQuizIds: Array.isArray(parsed.resolvedWeakQuizIds)
        ? parsed.resolvedWeakQuizIds
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS_101;
  }
}

function loadInitialProgress103(): Math2ProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_103);
    if (!raw) return DEFAULT_PROGRESS_103;
    const parsed = JSON.parse(raw) as Partial<Math2ProgressState>;
    return {
      completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
      masteredExamples: Array.isArray(parsed.masteredExamples) ? parsed.masteredExamples : [],
      masteredEssays: Array.isArray(parsed.masteredEssays) ? parsed.masteredEssays : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      failedSolverAttempts: Array.isArray(parsed.failedSolverAttempts)
        ? parsed.failedSolverAttempts
        : [],
      resolvedWeakQuizIds: Array.isArray(parsed.resolvedWeakQuizIds)
        ? parsed.resolvedWeakQuizIds
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS_103;
  }
}

function loadInitialProgress341(): EmProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_341);
    if (!raw) return DEFAULT_PROGRESS_341;
    const parsed = JSON.parse(raw) as Partial<EmProgressState>;
    return {
      completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
      masteredExamples: Array.isArray(parsed.masteredExamples) ? parsed.masteredExamples : [],
      masteredEssays: Array.isArray(parsed.masteredEssays) ? parsed.masteredEssays : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      failedSolverAttempts: Array.isArray(parsed.failedSolverAttempts)
        ? parsed.failedSolverAttempts
        : [],
      resolvedWeakQuizIds: Array.isArray(parsed.resolvedWeakQuizIds)
        ? parsed.resolvedWeakQuizIds
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS_341;
  }
}

function loadInitialProgress363(): OopProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_363);
    if (!raw) return DEFAULT_PROGRESS_363;
    const parsed = JSON.parse(raw) as Partial<OopProgressState>;
    return {
      completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
      masteredExamples: Array.isArray(parsed.masteredExamples) ? parsed.masteredExamples : [],
      masteredEssays: Array.isArray(parsed.masteredEssays) ? parsed.masteredEssays : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      failedSolverAttempts: Array.isArray(parsed.failedSolverAttempts)
        ? parsed.failedSolverAttempts
        : [],
      resolvedWeakQuizIds: Array.isArray(parsed.resolvedWeakQuizIds)
        ? parsed.resolvedWeakQuizIds
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS_363;
  }
}

function loadInitialProgress362(): DsaProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_362);
    if (!raw) return DEFAULT_PROGRESS_362;
    const parsed = JSON.parse(raw) as Partial<DsaProgressState>;
    return {
      completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
      masteredExamples: Array.isArray(parsed.masteredExamples) ? parsed.masteredExamples : [],
      masteredEssays: Array.isArray(parsed.masteredEssays) ? parsed.masteredEssays : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      failedSolverAttempts: Array.isArray(parsed.failedSolverAttempts)
        ? parsed.failedSolverAttempts
        : [],
      resolvedWeakQuizIds: Array.isArray(parsed.resolvedWeakQuizIds)
        ? parsed.resolvedWeakQuizIds
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS_362;
  }
}

function loadInitialProgressMpu(storageKey: string): MpuProgressState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return DEFAULT_PROGRESS_MPU;
    const parsed = JSON.parse(raw) as Partial<MpuProgressState>;
    return {
      completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
      masteredExamples: Array.isArray(parsed.masteredExamples) ? parsed.masteredExamples : [],
      masteredEssays: Array.isArray(parsed.masteredEssays) ? parsed.masteredEssays : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      failedSolverAttempts: Array.isArray(parsed.failedSolverAttempts)
        ? parsed.failedSolverAttempts
        : [],
      resolvedWeakQuizIds: Array.isArray(parsed.resolvedWeakQuizIds)
        ? parsed.resolvedWeakQuizIds
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS_MPU;
  }
}

function loadInitialProgress423(): StudyProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_423);
    if (!raw) return DEFAULT_PROGRESS_423;
    const parsed = JSON.parse(raw) as Partial<StudyProgressState>;
    return {
      completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
      masteredExamples: Array.isArray(parsed.masteredExamples) ? parsed.masteredExamples : [],
      masteredEssays: Array.isArray(parsed.masteredEssays) ? parsed.masteredEssays : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      failedSolverAttempts: Array.isArray(parsed.failedSolverAttempts)
        ? parsed.failedSolverAttempts
        : [],
      resolvedWeakQuizIds: Array.isArray(parsed.resolvedWeakQuizIds)
        ? parsed.resolvedWeakQuizIds
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS_423;
  }
}

function loadInitialProgress433(): ControlProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_433);
    if (!raw) return DEFAULT_PROGRESS_433;
    const parsed = JSON.parse(raw) as Partial<ControlProgressState>;
    return {
      completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
      masteredExamples: Array.isArray(parsed.masteredExamples) ? parsed.masteredExamples : [],
      masteredEssays: Array.isArray(parsed.masteredEssays) ? parsed.masteredEssays : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      failedSolverAttempts: Array.isArray(parsed.failedSolverAttempts)
        ? parsed.failedSolverAttempts
        : [],
      resolvedWeakQuizIds: Array.isArray(parsed.resolvedWeakQuizIds)
        ? parsed.resolvedWeakQuizIds
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS_433;
  }
}

function loadInitialProgress471(): PowerProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_471);
    if (!raw) return DEFAULT_PROGRESS_471;
    const parsed = JSON.parse(raw) as Partial<PowerProgressState>;
    return {
      completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
      masteredExamples: Array.isArray(parsed.masteredExamples) ? parsed.masteredExamples : [],
      masteredEssays: Array.isArray(parsed.masteredEssays) ? parsed.masteredEssays : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      failedSolverAttempts: Array.isArray(parsed.failedSolverAttempts)
        ? parsed.failedSolverAttempts
        : [],
      resolvedWeakQuizIds: Array.isArray(parsed.resolvedWeakQuizIds)
        ? parsed.resolvedWeakQuizIds
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS_471;
  }
}

export default function App() {
  const [theme, setTheme] = useState<AppTheme>(loadInitialTheme);
  const [activeCourse, setActiveCourse] = useState<CourseId>(loadInitialCourse);
  const [selectedYearFilter, setSelectedYearFilter] = useState<'all' | CourseAcademicYear>('all');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(WorkspaceTab.SPRINT);

  // ECE 423 state
  const [activeLab, setActiveLab] = useState<LabType>(LabType.SAMPLING_PCM);
  const [requestedCalcId, setRequestedCalcId] = useState<string | undefined>(undefined);
  const [theorySubTab, setTheorySubTab] = useState<'principles' | 'timeline' | 'essays'>('principles');
  const [autoStartQuiz, setAutoStartQuiz] = useState<'cat_sprint' | null>(null);
  const [progress, setProgress] = useState<StudyProgressState>(loadInitialProgress423);

  // ECE 433 state
  const [activeControlLab, setActiveControlLab] = useState<ControlLabType>(
    ControlLabType.PID_WINDUP
  );
  const [ctrlRequestedCalcId, setCtrlRequestedCalcId] = useState<string | undefined>(undefined);
  const [ctrlTheorySubTab, setCtrlTheorySubTab] = useState<
    'principles' | 'opamp' | 'timeline' | 'essays'
  >('principles');
  const [ctrlAutoStartQuiz, setCtrlAutoStartQuiz] = useState<'cat_sprint' | null>(null);
  const [controlProgress, setControlProgress] =
    useState<ControlProgressState>(loadInitialProgress433);

  // ECE 471 state
  const [activePowerLab, setActivePowerLab] = useState<PowerLabType>(
    PowerLabType.LINE_CORONA
  );
  const [activePowerBenchSim, setActivePowerBenchSim] = useState<PowerBenchTabId>(
    'symmetrical_faults'
  );
  const [pwrRequestedCalcId, setPwrRequestedCalcId] = useState<string | undefined>(undefined);
  const [pwrTheorySubTab, setPwrTheorySubTab] = useState<'principles' | 'timeline' | 'essays'>(
    'principles'
  );
  const [pwrAutoStartQuiz, setPwrAutoStartQuiz] = useState<'cat_sprint' | null>(null);
  const [powerProgress, setPowerProgress] = useState<PowerProgressState>(loadInitialProgress471);

  // ECE 382 & ECE 481 Microprocessor state
  const [activeMpuLab382, setActiveMpuLab382] = useState<MpuLabType>(MpuLabType.CPU_BUS_FLOW);
  const [activeMpuLab481, setActiveMpuLab481] = useState<MpuLabType>(MpuLabType.PIO_DECODER);
  const [mpuRequestedCalcId, setMpuRequestedCalcId] = useState<string | undefined>(undefined);
  const [mpuTheorySubTab, setMpuTheorySubTab] = useState<
    'principles' | 'isa' | 'timeline' | 'essays'
  >('principles');
  const [mpuAutoStartQuiz, setMpuAutoStartQuiz] = useState<'cat_sprint' | null>(null);
  const [mpuProgress382, setMpuProgress382] = useState<MpuProgressState>(() =>
    loadInitialProgressMpu(STORAGE_KEY_382)
  );
  const [mpuProgress481, setMpuProgress481] = useState<MpuProgressState>(() =>
    loadInitialProgressMpu(STORAGE_KEY_481)
  );

  // COE 362 Data Structures & Algorithms state
  const [activeDsaLab, setActiveDsaLab] = useState<DsaLabType>(DsaLabType.LINKED_LIST_MULTI);
  const [dsaRequestedCalcId, setDsaRequestedCalcId] = useState<string | undefined>(undefined);
  const [dsaTheorySubTab, setDsaTheorySubTab] = useState<'principles' | 'timeline' | 'essays'>(
    'principles'
  );
  const [dsaAutoStartQuiz, setDsaAutoStartQuiz] = useState<'cat_sprint' | null>(null);
  const [dsaProgress, setDsaProgress] = useState<DsaProgressState>(loadInitialProgress362);

  // COE 363 Object-Oriented Programming state
  const [activeOopLab, setActiveOopLab] = useState<OopLabType>(OopLabType.CLASS_ENCAPSULATION);
  const [oopRequestedCalcId, setOopRequestedCalcId] = useState<string | undefined>(undefined);
  const [oopTheorySubTab, setOopTheorySubTab] = useState<'principles' | 'timeline' | 'essays'>(
    'principles'
  );
  const [oopAutoStartQuiz, setOopAutoStartQuiz] = useState<'cat_sprint' | null>(null);
  const [oopProgress, setOopProgress] = useState<OopProgressState>(loadInitialProgress363);

  // ECE 341 Electromagnetic Waves state
  const [activeEmLab, setActiveEmLab] = useState<EmLabType>(EmLabType.MAXWELL_POTENTIALS);
  const [emRequestedCalcId, setEmRequestedCalcId] = useState<string | undefined>(undefined);
  const [emTheorySubTab, setEmTheorySubTab] = useState<
    'principles' | 'prerequisites' | 'timeline' | 'essays'
  >('principles');
  const [emAutoStartQuiz, setEmAutoStartQuiz] = useState<'cat_sprint' | null>(null);
  const [emProgress, setEmProgress] = useState<EmProgressState>(loadInitialProgress341);

  // TEC 101 Basic Engineering Mathematics I state
  const [activeMathLab, setActiveMathLab] = useState<MathLabType>(MathLabType.SET_POLYNOMIAL);
  const [mathRequestedCalcId, setMathRequestedCalcId] = useState<string | undefined>(undefined);
  const [mathTheorySubTab, setMathTheorySubTab] = useState<
    'principles' | 'prerequisites' | 'timeline' | 'essays'
  >('principles');
  const [mathAutoStartQuiz, setMathAutoStartQuiz] = useState<'cat_sprint' | null>(null);
  const [mathProgress, setMathProgress] = useState<MathProgressState>(loadInitialProgress101);

  // TEC 103 Basic Engineering Mathematics II state
  const [activeMath2Lab, setActiveMath2Lab] = useState<Math2LabType>(
    Math2LabType.ARGAND_DEMOIVRE
  );
  const [math2RequestedCalcId, setMath2RequestedCalcId] = useState<string | undefined>(undefined);
  const [math2TheorySubTab, setMath2TheorySubTab] = useState<
    'principles' | 'prerequisites' | 'timeline' | 'essays'
  >('principles');
  const [math2AutoStartQuiz, setMath2AutoStartQuiz] = useState<'cat_sprint' | null>(null);
  const [math2Progress, setMath2Progress] = useState<Math2ProgressState>(loadInitialProgress103);

  // Cross-course Knowledge Web state
  const [previewHistory, setPreviewHistory] = useState<string[]>([]);
  const [knowledgeGraphOpen, setKnowledgeGraphOpen] = useState(false);
  const [knowledgeGraphFocusCourse, setKnowledgeGraphFocusCourse] = useState<CourseId | undefined>(
    undefined
  );
  const [knowledgeGraphFocusTopicId, setKnowledgeGraphFocusTopicId] = useState<string | undefined>(
    undefined
  );
  const [topicJumpTarget, setTopicJumpTarget] = useState<TopicJumpTarget | null>(null);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [labHighlightTarget, setLabHighlightTarget] = useState<SearchHighlightTarget | null>(null);
  const [solverHighlightTarget, setSolverHighlightTarget] = useState<SearchHighlightTarget | null>(
    null
  );
  const [studyNotes, setStudyNotes] = useState<StudyNote[]>(loadStudyNotes);

  // Reinforcement confetti + toast
  const [confettiBurst, setConfettiBurst] = useState<ConfettiBurstEvent | null>(null);
  const [reinforcementMsg, setReinforcementMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const triggerReinforcement = (
    variant: 'subtle' | 'celebrate',
    message: string
  ) => {
    setConfettiBurst({ id: Date.now() + Math.random(), variant });
    setReinforcementMsg(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setReinforcementMsg(null);
    }, 2600);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(COURSE_STORAGE_KEY, activeCourse);
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [activeCourse]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_423, JSON.stringify(progress));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [progress]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_433, JSON.stringify(controlProgress));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [controlProgress]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_471, JSON.stringify(powerProgress));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [powerProgress]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_382, JSON.stringify(mpuProgress382));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [mpuProgress382]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_481, JSON.stringify(mpuProgress481));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [mpuProgress481]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_362, JSON.stringify(dsaProgress));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [dsaProgress]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_363, JSON.stringify(oopProgress));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [oopProgress]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_341, JSON.stringify(emProgress));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [emProgress]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_101, JSON.stringify(mathProgress));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [mathProgress]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_103, JSON.stringify(math2Progress));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [math2Progress]);

  useEffect(() => {
    saveStudyNotes(studyNotes);
  }, [studyNotes]);

  const handleSaveStudyNote = (note: StudyNote) => {
    setStudyNotes((prev) => {
      const exists = prev.some((n) => n.id === note.id);
      if (exists) {
        return prev.map((n) => (n.id === note.id ? note : n));
      }
      return [note, ...prev];
    });
    triggerReinforcement(
      'subtle',
      `${COURSE_CATALOG_MAP[note.course].code} note saved · ${note.title}`
    );
  };

  const handleDeleteStudyNote = (noteId: string) => {
    setStudyNotes((prev) => prev.filter((n) => n.id !== noteId));
  };

  const handleImportStudyNotes = (incoming: StudyNote[], sourceLabel: string) => {
    setStudyNotes((prev) => mergeIncomingNotes(prev, incoming));
    triggerReinforcement(
      'subtle',
      `Synced ${incoming.length} Markdown note(s) from ${sourceLabel}`
    );
  };

  // =========================================================================
  // ECE 423 Handlers
  // =========================================================================
  const handleToggleTopic = (topicId: string) => {
    const exists = progress.completedTopics.includes(topicId);
    if (!exists) {
      const nextCount = progress.completedTopics.length + 1;
      const total = SYLLABUS_TOPICS.length;
      const variant = nextCount === total ? 'celebrate' : 'subtle';
      const msg =
        nextCount === total
          ? `All ${total} ECE 423 syllabus topics mastered!`
          : `Topic mastered · ${nextCount} / ${total} complete`;
      triggerReinforcement(variant, msg);
    }
    setProgress((prev) => {
      const already = prev.completedTopics.includes(topicId);
      return {
        ...prev,
        completedTopics: already
          ? prev.completedTopics.filter((id) => id !== topicId)
          : [...prev.completedTopics, topicId],
      };
    });
  };

  const handleToggleMasteredExample = (exId: string) => {
    const exists = progress.masteredExamples.includes(exId);
    if (!exists) {
      const nextCount = progress.masteredExamples.length + 1;
      triggerReinforcement(
        'subtle',
        `Worked problem mastered · ${nextCount} / 12`
      );
    }
    setProgress((prev) => {
      const already = prev.masteredExamples.includes(exId);
      return {
        ...prev,
        masteredExamples: already
          ? prev.masteredExamples.filter((id) => id !== exId)
          : [...prev.masteredExamples, exId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== exId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleToggleMasteredEssay = (essayId: string) => {
    const exists = progress.masteredEssays.includes(essayId);
    if (!exists) {
      const nextCount = progress.masteredEssays.length + 1;
      triggerReinforcement(
        'subtle',
        `Concept essay mastered · ${nextCount} / 9`
      );
    }
    setProgress((prev) => {
      const already = prev.masteredEssays.includes(essayId);
      return {
        ...prev,
        masteredEssays: already
          ? prev.masteredEssays.filter((id) => id !== essayId)
          : [...prev.masteredEssays, essayId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== essayId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleRecordSolverFailure = (
    failure: Omit<FailedSolverAttempt, 'failCount' | 'lastFailedAt'>
  ) => {
    setProgress((prev) => {
      const existing = prev.failedSolverAttempts.find((f) => f.id === failure.id);
      const updatedList = existing
        ? prev.failedSolverAttempts.map((f) =>
            f.id === failure.id
              ? {
                  ...f,
                  failCount: f.failCount + 1,
                  lastFailedAt: Date.now(),
                  lastReason: failure.lastReason,
                }
              : f
          )
        : [
            {
              ...failure,
              failCount: 1,
              lastFailedAt: Date.now(),
            },
            ...prev.failedSolverAttempts,
          ];
      return {
        ...prev,
        failedSolverAttempts: updatedList,
      };
    });
  };

  const handleResolveSolverAttempt = (id: string) => {
    setProgress((prev) => ({
      ...prev,
      failedSolverAttempts: prev.failedSolverAttempts.filter((item) => item.id !== id),
    }));
  };

  const handleResolveQuizTopic = (questionIds: string[]) => {
    setProgress((prev) => {
      const merged = new Set([...prev.resolvedWeakQuizIds, ...questionIds]);
      return {
        ...prev,
        resolvedWeakQuizIds: Array.from(merged),
      };
    });
  };

  const handleSaveQuizAttempt = (attempt: QuizAttempt) => {
    const pct = attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
    const label =
      attempt.mode === 'cat_sprint'
        ? 'CAT Sprint complete'
        : attempt.mode === 'full_exam'
        ? 'Full Mock Exam complete'
        : 'Module Drill complete';
    triggerReinforcement(
      attempt.mode === 'module_drill' ? 'subtle' : 'celebrate',
      `${label} · ${attempt.score}/${attempt.total} (${pct}%)`
    );

    const newlyMissedIds = new Set(
      (attempt.missedTopics || []).map((m) => m.questionId)
    );
    setProgress((prev) => ({
      ...prev,
      quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 20),
      resolvedWeakQuizIds: prev.resolvedWeakQuizIds.filter(
        (id) => !newlyMissedIds.has(id)
      ),
    }));
  };

  const handleOpenLab = (lab: LabType) => {
    setActiveLab(lab);
    setActiveTab(WorkspaceTab.LABS);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCalculator = (calcId?: string) => {
    setRequestedCalcId(calcId);
    setActiveTab(WorkspaceTab.SOLVER);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTheory = (subTab: 'principles' | 'timeline' | 'essays' = 'principles') => {
    setTheorySubTab(subTab);
    setActiveTab(WorkspaceTab.THEORY);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // ECE 433 Handlers
  // =========================================================================
  const handleToggleControlTopic = (topicId: string) => {
    const exists = controlProgress.completedTopics.includes(topicId);
    if (!exists) {
      const nextCount = controlProgress.completedTopics.length + 1;
      const total = CONTROL_SYLLABUS_TOPICS.length;
      const variant = nextCount === total ? 'celebrate' : 'subtle';
      const msg =
        nextCount === total
          ? `All ${total} ECE 433 Control topics mastered!`
          : `Control topic mastered · ${nextCount} / ${total} complete`;
      triggerReinforcement(variant, msg);
    }
    setControlProgress((prev) => {
      const already = prev.completedTopics.includes(topicId);
      return {
        ...prev,
        completedTopics: already
          ? prev.completedTopics.filter((id) => id !== topicId)
          : [...prev.completedTopics, topicId],
      };
    });
  };

  const handleToggleMasteredControlExample = (exId: string) => {
    const exists = controlProgress.masteredExamples.includes(exId);
    if (!exists) {
      const nextCount = controlProgress.masteredExamples.length + 1;
      triggerReinforcement(
        'subtle',
        `Control worked problem mastered · ${nextCount} / ${CONTROL_WORKED_EXAMPLES.length}`
      );
    }
    setControlProgress((prev) => {
      const already = prev.masteredExamples.includes(exId);
      return {
        ...prev,
        masteredExamples: already
          ? prev.masteredExamples.filter((id) => id !== exId)
          : [...prev.masteredExamples, exId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== exId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleToggleMasteredControlEssay = (essayId: string) => {
    const exists = controlProgress.masteredEssays.includes(essayId);
    if (!exists) {
      const nextCount = controlProgress.masteredEssays.length + 1;
      triggerReinforcement(
        'subtle',
        `Control concept essay mastered · ${nextCount} / ${CONTROL_ESSAY_PROMPTS.length}`
      );
    }
    setControlProgress((prev) => {
      const already = prev.masteredEssays.includes(essayId);
      return {
        ...prev,
        masteredEssays: already
          ? prev.masteredEssays.filter((id) => id !== essayId)
          : [...prev.masteredEssays, essayId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== essayId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleRecordControlFailure = (
    failure: Omit<ControlFailedAttempt, 'failCount' | 'lastFailedAt'>
  ) => {
    setControlProgress((prev) => {
      const existing = prev.failedSolverAttempts.find((f) => f.id === failure.id);
      const updatedList = existing
        ? prev.failedSolverAttempts.map((f) =>
            f.id === failure.id
              ? {
                  ...f,
                  failCount: f.failCount + 1,
                  lastFailedAt: Date.now(),
                  lastReason: failure.lastReason,
                }
              : f
          )
        : [
            {
              ...failure,
              failCount: 1,
              lastFailedAt: Date.now(),
            },
            ...prev.failedSolverAttempts,
          ];
      return {
        ...prev,
        failedSolverAttempts: updatedList,
      };
    });
  };

  const handleResolveControlAttempt = (id: string) => {
    setControlProgress((prev) => ({
      ...prev,
      failedSolverAttempts: prev.failedSolverAttempts.filter((item) => item.id !== id),
    }));
  };

  const handleResolveControlQuizTopic = (questionIds: string[]) => {
    setControlProgress((prev) => {
      const merged = new Set([...prev.resolvedWeakQuizIds, ...questionIds]);
      return {
        ...prev,
        resolvedWeakQuizIds: Array.from(merged),
      };
    });
  };

  const handleSaveControlQuizAttempt = (attempt: ControlQuizAttempt) => {
    const pct = attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
    const label =
      attempt.mode === 'cat_sprint'
        ? 'ECE 433 CAT Sprint complete'
        : attempt.mode === 'full_exam'
        ? 'ECE 433 Mock Exam complete'
        : attempt.mode === 'state_space_drill'
        ? 'State-Space Matrix Drill complete'
        : 'Module Drill complete';
    triggerReinforcement(
      attempt.mode === 'module_drill' ? 'subtle' : 'celebrate',
      `${label} · ${attempt.score}/${attempt.total} (${pct}%)`
    );

    const newlyMissedIds = new Set(
      (attempt.missedTopics || []).map((m) => m.questionId)
    );
    setControlProgress((prev) => ({
      ...prev,
      quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 20),
      resolvedWeakQuizIds: prev.resolvedWeakQuizIds.filter(
        (id) => !newlyMissedIds.has(id)
      ),
    }));
  };

  const handleOpenControlLab = (lab: ControlLabType) => {
    setActiveControlLab(lab);
    setActiveTab(WorkspaceTab.LABS);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenControlCalculator = (calcId?: string) => {
    setCtrlRequestedCalcId(calcId);
    setActiveTab(WorkspaceTab.SOLVER);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenControlTheory = (
    subTab: 'principles' | 'opamp' | 'timeline' | 'essays' = 'principles'
  ) => {
    setCtrlTheorySubTab(subTab);
    setActiveTab(WorkspaceTab.THEORY);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // ECE 471 Handlers
  // =========================================================================
  const handleTogglePowerTopic = (topicId: string) => {
    const exists = powerProgress.completedTopics.includes(topicId);
    if (!exists) {
      const nextCount = powerProgress.completedTopics.length + 1;
      const total = POWER_SYLLABUS_TOPICS.length;
      const variant = nextCount === total ? 'celebrate' : 'subtle';
      const msg =
        nextCount === total
          ? `All ${total} ECE 471 Power Systems II topics mastered!`
          : `Power topic mastered · ${nextCount} / ${total} complete`;
      triggerReinforcement(variant, msg);
    }
    setPowerProgress((prev) => {
      const already = prev.completedTopics.includes(topicId);
      return {
        ...prev,
        completedTopics: already
          ? prev.completedTopics.filter((id) => id !== topicId)
          : [...prev.completedTopics, topicId],
      };
    });
  };

  const handleToggleMasteredPowerExample = (exId: string) => {
    const exists = powerProgress.masteredExamples.includes(exId);
    if (!exists) {
      const nextCount = powerProgress.masteredExamples.length + 1;
      triggerReinforcement(
        'subtle',
        `Power worked problem mastered · ${nextCount} / ${POWER_WORKED_EXAMPLES.length}`
      );
    }
    setPowerProgress((prev) => {
      const already = prev.masteredExamples.includes(exId);
      return {
        ...prev,
        masteredExamples: already
          ? prev.masteredExamples.filter((id) => id !== exId)
          : [...prev.masteredExamples, exId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== exId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleToggleMasteredPowerEssay = (essayId: string) => {
    const exists = powerProgress.masteredEssays.includes(essayId);
    if (!exists) {
      const nextCount = powerProgress.masteredEssays.length + 1;
      triggerReinforcement(
        'subtle',
        `Power essay mastered · ${nextCount} / ${POWER_ESSAY_PROMPTS.length}`
      );
    }
    setPowerProgress((prev) => {
      const already = prev.masteredEssays.includes(essayId);
      return {
        ...prev,
        masteredEssays: already
          ? prev.masteredEssays.filter((id) => id !== essayId)
          : [...prev.masteredEssays, essayId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== essayId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleRecordPowerFailure = (
    failure: Omit<PowerFailedAttempt, 'failCount' | 'lastFailedAt'>
  ) => {
    setPowerProgress((prev) => {
      const existing = prev.failedSolverAttempts.find((f) => f.id === failure.id);
      const updatedList = existing
        ? prev.failedSolverAttempts.map((f) =>
            f.id === failure.id
              ? {
                  ...f,
                  failCount: f.failCount + 1,
                  lastFailedAt: Date.now(),
                  lastReason: failure.lastReason,
                }
              : f
          )
        : [
            {
              ...failure,
              failCount: 1,
              lastFailedAt: Date.now(),
            },
            ...prev.failedSolverAttempts,
          ];
      return {
        ...prev,
        failedSolverAttempts: updatedList,
      };
    });
  };

  const handleResolvePowerAttempt = (id: string) => {
    setPowerProgress((prev) => ({
      ...prev,
      failedSolverAttempts: prev.failedSolverAttempts.filter((item) => item.id !== id),
    }));
  };

  const handleResolvePowerQuizTopic = (questionIds: string[]) => {
    setPowerProgress((prev) => {
      const merged = new Set([...prev.resolvedWeakQuizIds, ...questionIds]);
      return {
        ...prev,
        resolvedWeakQuizIds: Array.from(merged),
      };
    });
  };

  const handleSavePowerQuizAttempt = (attempt: PowerQuizAttempt) => {
    const pct = attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
    const label =
      attempt.mode === 'cat_sprint'
        ? 'ECE 471 CAT 1 Sprint complete'
        : attempt.mode === 'full_exam'
        ? 'ECE 471 Mock Exam complete'
        : 'ECE 471 Drill complete';
    triggerReinforcement(
      attempt.mode === 'cat_sprint' || attempt.mode === 'full_exam' ? 'celebrate' : 'subtle',
      `${label} · ${attempt.score}/${attempt.total} (${pct}%)`
    );

    const newlyMissedIds = new Set(
      (attempt.missedTopics || []).map((m) => m.questionId)
    );
    setPowerProgress((prev) => ({
      ...prev,
      quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 20),
      resolvedWeakQuizIds: prev.resolvedWeakQuizIds.filter(
        (id) => !newlyMissedIds.has(id)
      ),
    }));
  };

  const handleOpenPowerLab = (lab: PowerLabType) => {
    if (lab === PowerLabType.SYMMETRICAL_FAULTS) {
      setActivePowerBenchSim('symmetrical_faults');
      setActiveTab(WorkspaceTab.BENCH);
    } else if (lab === PowerLabType.TRANSIENTS_PROTECTION) {
      setActivePowerBenchSim('transients_protection');
      setActiveTab(WorkspaceTab.BENCH);
    } else if (lab === PowerLabType.TX_ZIP_NETWORKS) {
      setActivePowerBenchSim('tx_zip_networks');
      setActiveTab(WorkspaceTab.BENCH);
    } else if (lab === PowerLabType.EMT_STATE_EST) {
      setActivePowerBenchSim('state_estimation');
      setActiveTab(WorkspaceTab.BENCH);
    } else {
      setActivePowerLab(lab);
      setActiveTab(WorkspaceTab.LABS);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPowerCalculator = (calcId?: string) => {
    setPwrRequestedCalcId(calcId);
    setActiveTab(WorkspaceTab.SOLVER);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPowerTheory = (
    subTab: 'principles' | 'timeline' | 'essays' = 'principles'
  ) => {
    setPwrTheorySubTab(subTab);
    setActiveTab(WorkspaceTab.THEORY);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // ECE 382 & ECE 481 Handlers
  // =========================================================================
  const getMpuUpdater = (c: MpuCourseCode) =>
    c === 'ece382' ? setMpuProgress382 : setMpuProgress481;
  const getMpuProgress = (c: MpuCourseCode) =>
    c === 'ece382' ? mpuProgress382 : mpuProgress481;

  const handleToggleMpuTopic = (c: MpuCourseCode, topicId: string) => {
    const cur = getMpuProgress(c);
    const total = MPU_SYLLABUS_TOPICS.filter((t) => t.course === c).length;
    const exists = cur.completedTopics.includes(topicId);
    if (!exists) {
      const nextCount = cur.completedTopics.length + 1;
      const variant = nextCount === total ? 'celebrate' : 'subtle';
      const label = c === 'ece382' ? 'ECE 382' : 'ECE 481';
      triggerReinforcement(
        variant,
        nextCount === total
          ? `All ${total} ${label} topics mastered!`
          : `${label} topic mastered · ${nextCount} / ${total} complete`
      );
    }
    getMpuUpdater(c)((prev) => {
      const already = prev.completedTopics.includes(topicId);
      return {
        ...prev,
        completedTopics: already
          ? prev.completedTopics.filter((id) => id !== topicId)
          : [...prev.completedTopics, topicId],
      };
    });
  };

  const handleToggleMpuExample = (c: MpuCourseCode, exId: string) => {
    const cur = getMpuProgress(c);
    const total = MPU_WORKED_EXAMPLES.filter((e) => e.course === c).length;
    const exists = cur.masteredExamples.includes(exId);
    if (!exists) {
      const nextCount = cur.masteredExamples.length + 1;
      triggerReinforcement(
        'subtle',
        `${c.toUpperCase()} worked problem mastered · ${nextCount} / ${total}`
      );
    }
    getMpuUpdater(c)((prev) => {
      const already = prev.masteredExamples.includes(exId);
      return {
        ...prev,
        masteredExamples: already
          ? prev.masteredExamples.filter((id) => id !== exId)
          : [...prev.masteredExamples, exId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== exId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleToggleMpuEssay = (c: MpuCourseCode, essayId: string) => {
    const cur = getMpuProgress(c);
    const total = MPU_ESSAY_PROMPTS.filter((e) => e.course === c).length;
    const exists = cur.masteredEssays.includes(essayId);
    if (!exists) {
      const nextCount = cur.masteredEssays.length + 1;
      triggerReinforcement(
        'subtle',
        `${c.toUpperCase()} essay mastered · ${nextCount} / ${total}`
      );
    }
    getMpuUpdater(c)((prev) => {
      const already = prev.masteredEssays.includes(essayId);
      return {
        ...prev,
        masteredEssays: already
          ? prev.masteredEssays.filter((id) => id !== essayId)
          : [...prev.masteredEssays, essayId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== essayId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleRecordMpuFailure = (
    c: MpuCourseCode,
    failure: Omit<MpuFailedAttempt, 'failCount' | 'lastFailedAt'>
  ) => {
    getMpuUpdater(c)((prev) => {
      const existing = prev.failedSolverAttempts.find((f) => f.id === failure.id);
      const updatedList = existing
        ? prev.failedSolverAttempts.map((f) =>
            f.id === failure.id
              ? {
                  ...f,
                  failCount: f.failCount + 1,
                  lastFailedAt: Date.now(),
                  lastReason: failure.lastReason,
                }
              : f
          )
        : [
            {
              ...failure,
              failCount: 1,
              lastFailedAt: Date.now(),
            },
            ...prev.failedSolverAttempts,
          ];
      return { ...prev, failedSolverAttempts: updatedList };
    });
  };

  const handleResolveMpuAttempt = (c: MpuCourseCode, id: string) => {
    getMpuUpdater(c)((prev) => ({
      ...prev,
      failedSolverAttempts: prev.failedSolverAttempts.filter((item) => item.id !== id),
    }));
  };

  const handleResolveMpuQuizTopic = (c: MpuCourseCode, questionIds: string[]) => {
    getMpuUpdater(c)((prev) => {
      const merged = new Set([...prev.resolvedWeakQuizIds, ...questionIds]);
      return { ...prev, resolvedWeakQuizIds: Array.from(merged) };
    });
  };

  const handleSaveMpuQuizAttempt = (c: MpuCourseCode, attempt: MpuQuizAttempt) => {
    const pct = attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
    const prefix = c === 'ece382' ? 'ECE 382' : 'ECE 481';
    const label =
      attempt.mode === 'cat_sprint'
        ? `${prefix} Sprint complete`
        : attempt.mode === 'full_exam'
        ? `${prefix} Assessment complete`
        : `${prefix} Drill complete`;
    triggerReinforcement(
      attempt.mode === 'cat_sprint' || attempt.mode === 'full_exam' ? 'celebrate' : 'subtle',
      `${label} · ${attempt.score}/${attempt.total} (${pct}%)`
    );
    const newlyMissedIds = new Set((attempt.missedTopics || []).map((m) => m.questionId));
    getMpuUpdater(c)((prev) => ({
      ...prev,
      quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 20),
      resolvedWeakQuizIds: prev.resolvedWeakQuizIds.filter((id) => !newlyMissedIds.has(id)),
    }));
  };

  const handleOpenMpuLab = (c: MpuCourseCode, lab: MpuLabType) => {
    if (c === 'ece382') setActiveMpuLab382(lab);
    else setActiveMpuLab481(lab);
    setActiveTab(WorkspaceTab.LABS);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMpuCalculator = (calcId?: string) => {
    setMpuRequestedCalcId(calcId);
    setActiveTab(WorkspaceTab.SOLVER);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMpuTheory = (
    subTab: 'principles' | 'isa' | 'timeline' | 'essays' = 'principles'
  ) => {
    setMpuTheorySubTab(subTab);
    setActiveTab(WorkspaceTab.THEORY);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // COE 362 Handlers
  // =========================================================================
  const handleToggleDsaTopic = (topicId: string) => {
    const exists = dsaProgress.completedTopics.includes(topicId);
    if (!exists) {
      const nextCount = dsaProgress.completedTopics.length + 1;
      const total = DSA_SYLLABUS_TOPICS.length;
      const variant = nextCount === total ? 'celebrate' : 'subtle';
      const msg =
        nextCount === total
          ? `All ${total} COE 362 DSA topics mastered!`
          : `COE 362 topic mastered · ${nextCount} / ${total} complete`;
      triggerReinforcement(variant, msg);
    }
    setDsaProgress((prev) => {
      const already = prev.completedTopics.includes(topicId);
      return {
        ...prev,
        completedTopics: already
          ? prev.completedTopics.filter((id) => id !== topicId)
          : [...prev.completedTopics, topicId],
      };
    });
  };

  const handleToggleDsaExample = (exId: string) => {
    const exists = dsaProgress.masteredExamples.includes(exId);
    if (!exists) {
      const nextCount = dsaProgress.masteredExamples.length + 1;
      triggerReinforcement(
        'subtle',
        `COE 362 worked problem mastered · ${nextCount} / ${DSA_WORKED_EXAMPLES.length}`
      );
    }
    setDsaProgress((prev) => {
      const already = prev.masteredExamples.includes(exId);
      return {
        ...prev,
        masteredExamples: already
          ? prev.masteredExamples.filter((id) => id !== exId)
          : [...prev.masteredExamples, exId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== exId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleToggleDsaEssay = (essayId: string) => {
    const exists = dsaProgress.masteredEssays.includes(essayId);
    if (!exists) {
      const nextCount = dsaProgress.masteredEssays.length + 1;
      triggerReinforcement(
        'subtle',
        `COE 362 essay mastered · ${nextCount} / ${DSA_ESSAY_PROMPTS.length}`
      );
    }
    setDsaProgress((prev) => {
      const already = prev.masteredEssays.includes(essayId);
      return {
        ...prev,
        masteredEssays: already
          ? prev.masteredEssays.filter((id) => id !== essayId)
          : [...prev.masteredEssays, essayId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== essayId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleRecordDsaFailure = (
    failure: Omit<DsaFailedAttempt, 'failCount' | 'lastFailedAt'>
  ) => {
    setDsaProgress((prev) => {
      const existing = prev.failedSolverAttempts.find((f) => f.id === failure.id);
      const updatedList = existing
        ? prev.failedSolverAttempts.map((f) =>
            f.id === failure.id
              ? {
                  ...f,
                  failCount: f.failCount + 1,
                  lastFailedAt: Date.now(),
                  lastReason: failure.lastReason,
                }
              : f
          )
        : [
            {
              ...failure,
              failCount: 1,
              lastFailedAt: Date.now(),
            },
            ...prev.failedSolverAttempts,
          ];
      return { ...prev, failedSolverAttempts: updatedList };
    });
  };

  const handleResolveDsaAttempt = (id: string) => {
    setDsaProgress((prev) => ({
      ...prev,
      failedSolverAttempts: prev.failedSolverAttempts.filter((item) => item.id !== id),
    }));
  };

  const handleResolveDsaQuizTopic = (questionIds: string[]) => {
    setDsaProgress((prev) => {
      const merged = new Set([...prev.resolvedWeakQuizIds, ...questionIds]);
      return { ...prev, resolvedWeakQuizIds: Array.from(merged) };
    });
  };

  const handleSaveDsaQuizAttempt = (attempt: DsaQuizAttempt) => {
    const pct = attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
    const label =
      attempt.mode === 'cat_sprint'
        ? 'COE 362 CAT Sprint complete'
        : attempt.mode === 'full_exam'
        ? 'COE 362 Mock Exam complete'
        : 'COE 362 Drill complete';
    triggerReinforcement(
      attempt.mode === 'cat_sprint' || attempt.mode === 'full_exam' ? 'celebrate' : 'subtle',
      `${label} · ${attempt.score}/${attempt.total} (${pct}%)`
    );
    const newlyMissedIds = new Set((attempt.missedTopics || []).map((m) => m.questionId));
    setDsaProgress((prev) => ({
      ...prev,
      quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 20),
      resolvedWeakQuizIds: prev.resolvedWeakQuizIds.filter((id) => !newlyMissedIds.has(id)),
    }));
  };

  const handleOpenDsaLab = (lab: DsaLabType) => {
    setActiveDsaLab(lab);
    setActiveTab(WorkspaceTab.LABS);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDsaCalculator = (calcId?: string) => {
    setDsaRequestedCalcId(calcId);
    setActiveTab(WorkspaceTab.SOLVER);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDsaTheory = (
    subTab: 'principles' | 'timeline' | 'essays' = 'principles'
  ) => {
    setDsaTheorySubTab(subTab);
    setActiveTab(WorkspaceTab.THEORY);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // COE 363 Handlers
  // =========================================================================
  const handleToggleOopTopic = (topicId: string) => {
    const exists = oopProgress.completedTopics.includes(topicId);
    if (!exists) {
      const nextCount = oopProgress.completedTopics.length + 1;
      const total = OOP_SYLLABUS_TOPICS.length;
      const variant = nextCount === total ? 'celebrate' : 'subtle';
      const msg =
        nextCount === total
          ? `All ${total} COE 363 OOP topics mastered!`
          : `COE 363 topic mastered · ${nextCount} / ${total} complete`;
      triggerReinforcement(variant, msg);
    }
    setOopProgress((prev) => {
      const already = prev.completedTopics.includes(topicId);
      return {
        ...prev,
        completedTopics: already
          ? prev.completedTopics.filter((id) => id !== topicId)
          : [...prev.completedTopics, topicId],
      };
    });
  };

  const handleToggleOopExample = (exId: string) => {
    const exists = oopProgress.masteredExamples.includes(exId);
    if (!exists) {
      const nextCount = oopProgress.masteredExamples.length + 1;
      triggerReinforcement(
        'subtle',
        `COE 363 worked problem mastered · ${nextCount} / ${OOP_WORKED_EXAMPLES.length}`
      );
    }
    setOopProgress((prev) => {
      const already = prev.masteredExamples.includes(exId);
      return {
        ...prev,
        masteredExamples: already
          ? prev.masteredExamples.filter((id) => id !== exId)
          : [...prev.masteredExamples, exId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== exId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleToggleOopEssay = (essayId: string) => {
    const exists = oopProgress.masteredEssays.includes(essayId);
    if (!exists) {
      const nextCount = oopProgress.masteredEssays.length + 1;
      triggerReinforcement(
        'subtle',
        `COE 363 essay mastered · ${nextCount} / ${OOP_ESSAY_PROMPTS.length}`
      );
    }
    setOopProgress((prev) => {
      const already = prev.masteredEssays.includes(essayId);
      return {
        ...prev,
        masteredEssays: already
          ? prev.masteredEssays.filter((id) => id !== essayId)
          : [...prev.masteredEssays, essayId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== essayId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleRecordOopFailure = (
    failure: Omit<OopFailedAttempt, 'failCount' | 'lastFailedAt'>
  ) => {
    setOopProgress((prev) => {
      const existing = prev.failedSolverAttempts.find((f) => f.id === failure.id);
      const updatedList = existing
        ? prev.failedSolverAttempts.map((f) =>
            f.id === failure.id
              ? {
                  ...f,
                  failCount: f.failCount + 1,
                  lastFailedAt: Date.now(),
                  lastReason: failure.lastReason,
                }
              : f
          )
        : [
            {
              ...failure,
              failCount: 1,
              lastFailedAt: Date.now(),
            },
            ...prev.failedSolverAttempts,
          ];
      return { ...prev, failedSolverAttempts: updatedList };
    });
  };

  const handleResolveOopAttempt = (id: string) => {
    setOopProgress((prev) => ({
      ...prev,
      failedSolverAttempts: prev.failedSolverAttempts.filter((item) => item.id !== id),
    }));
  };

  const handleResolveOopQuizTopic = (questionIds: string[]) => {
    setOopProgress((prev) => {
      const merged = new Set([...prev.resolvedWeakQuizIds, ...questionIds]);
      return { ...prev, resolvedWeakQuizIds: Array.from(merged) };
    });
  };

  const handleSaveOopQuizAttempt = (attempt: OopQuizAttempt) => {
    const pct = attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
    const label =
      attempt.mode === 'cat_sprint'
        ? 'COE 363 CAT Sprint complete'
        : attempt.mode === 'full_exam'
        ? 'COE 363 Mock Exam complete'
        : 'COE 363 Drill complete';
    triggerReinforcement(
      attempt.mode === 'cat_sprint' || attempt.mode === 'full_exam' ? 'celebrate' : 'subtle',
      `${label} · ${attempt.score}/${attempt.total} (${pct}%)`
    );
    const newlyMissedIds = new Set((attempt.missedTopics || []).map((m) => m.questionId));
    setOopProgress((prev) => ({
      ...prev,
      quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 20),
      resolvedWeakQuizIds: prev.resolvedWeakQuizIds.filter((id) => !newlyMissedIds.has(id)),
    }));
  };

  const handleOpenOopLab = (lab: OopLabType) => {
    setActiveOopLab(lab);
    setActiveTab(WorkspaceTab.LABS);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenOopCalculator = (calcId?: string) => {
    setOopRequestedCalcId(calcId);
    setActiveTab(WorkspaceTab.SOLVER);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenOopTheory = (
    subTab: 'principles' | 'timeline' | 'essays' = 'principles'
  ) => {
    setOopTheorySubTab(subTab);
    setActiveTab(WorkspaceTab.THEORY);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // ECE 341 Handlers
  // =========================================================================
  const handleToggleEmTopic = (topicId: string) => {
    const exists = emProgress.completedTopics.includes(topicId);
    if (!exists) {
      const nextCount = emProgress.completedTopics.length + 1;
      const total = EM_SYLLABUS_TOPICS.length;
      const variant = nextCount === total ? 'celebrate' : 'subtle';
      const msg =
        nextCount === total
          ? `All ${total} ECE 341 Electromagnetic Waves topics mastered!`
          : `ECE 341 topic mastered · ${nextCount} / ${total} complete`;
      triggerReinforcement(variant, msg);
    }
    setEmProgress((prev) => {
      const already = prev.completedTopics.includes(topicId);
      return {
        ...prev,
        completedTopics: already
          ? prev.completedTopics.filter((id) => id !== topicId)
          : [...prev.completedTopics, topicId],
      };
    });
  };

  const handleToggleEmExample = (exId: string) => {
    const exists = emProgress.masteredExamples.includes(exId);
    if (!exists) {
      const nextCount = emProgress.masteredExamples.length + 1;
      triggerReinforcement(
        'subtle',
        `ECE 341 worked problem mastered · ${nextCount} / ${EM_WORKED_EXAMPLES.length}`
      );
    }
    setEmProgress((prev) => {
      const already = prev.masteredExamples.includes(exId);
      return {
        ...prev,
        masteredExamples: already
          ? prev.masteredExamples.filter((id) => id !== exId)
          : [...prev.masteredExamples, exId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== exId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleToggleEmEssay = (essayId: string) => {
    const exists = emProgress.masteredEssays.includes(essayId);
    if (!exists) {
      const nextCount = emProgress.masteredEssays.length + 1;
      triggerReinforcement(
        'subtle',
        `ECE 341 proof mastered · ${nextCount} / ${EM_ESSAY_PROMPTS.length}`
      );
    }
    setEmProgress((prev) => {
      const already = prev.masteredEssays.includes(essayId);
      return {
        ...prev,
        masteredEssays: already
          ? prev.masteredEssays.filter((id) => id !== essayId)
          : [...prev.masteredEssays, essayId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== essayId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleRecordEmFailure = (
    failure: Omit<EmFailedAttempt, 'failCount' | 'lastFailedAt'>
  ) => {
    setEmProgress((prev) => {
      const existing = prev.failedSolverAttempts.find((f) => f.id === failure.id);
      const updatedList = existing
        ? prev.failedSolverAttempts.map((f) =>
            f.id === failure.id
              ? {
                  ...f,
                  failCount: f.failCount + 1,
                  lastFailedAt: Date.now(),
                  lastReason: failure.lastReason,
                }
              : f
          )
        : [
            {
              ...failure,
              failCount: 1,
              lastFailedAt: Date.now(),
            },
            ...prev.failedSolverAttempts,
          ];
      return { ...prev, failedSolverAttempts: updatedList };
    });
  };

  const handleResolveEmAttempt = (id: string) => {
    setEmProgress((prev) => ({
      ...prev,
      failedSolverAttempts: prev.failedSolverAttempts.filter((item) => item.id !== id),
    }));
  };

  const handleResolveEmQuizTopic = (questionIds: string[]) => {
    setEmProgress((prev) => {
      const merged = new Set([...prev.resolvedWeakQuizIds, ...questionIds]);
      return { ...prev, resolvedWeakQuizIds: Array.from(merged) };
    });
  };

  const handleSaveEmQuizAttempt = (attempt: EmQuizAttempt) => {
    const pct = attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
    const label =
      attempt.mode === 'cat_sprint'
        ? 'ECE 341 CAT Sprint complete'
        : attempt.mode === 'full_exam'
        ? 'ECE 341 Mock Exam complete'
        : 'ECE 341 Drill complete';
    triggerReinforcement(
      attempt.mode === 'cat_sprint' || attempt.mode === 'full_exam' ? 'celebrate' : 'subtle',
      `${label} · ${attempt.score}/${attempt.total} (${pct}%)`
    );
    const newlyMissedIds = new Set((attempt.missedTopics || []).map((m) => m.questionId));
    setEmProgress((prev) => ({
      ...prev,
      quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 20),
      resolvedWeakQuizIds: prev.resolvedWeakQuizIds.filter((id) => !newlyMissedIds.has(id)),
    }));
  };

  const handleOpenEmLab = (lab: EmLabType) => {
    setActiveEmLab(lab);
    setActiveTab(WorkspaceTab.LABS);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenEmCalculator = (calcId?: string) => {
    setEmRequestedCalcId(calcId);
    setActiveTab(WorkspaceTab.SOLVER);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenEmTheory = (
    subTab: 'principles' | 'prerequisites' | 'timeline' | 'essays' = 'principles'
  ) => {
    setEmTheorySubTab(subTab);
    setActiveTab(WorkspaceTab.THEORY);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // TEC 101 Handlers
  // =========================================================================
  const handleToggleMathTopic = (topicId: string) => {
    const exists = mathProgress.completedTopics.includes(topicId);
    if (!exists) {
      const nextCount = mathProgress.completedTopics.length + 1;
      const total = MATH_SYLLABUS_TOPICS.length;
      const variant = nextCount === total ? 'celebrate' : 'subtle';
      const msg =
        nextCount === total
          ? `All ${total} TEC 101 Engineering Mathematics I topics mastered!`
          : `TEC 101 topic mastered · ${nextCount} / ${total} complete`;
      triggerReinforcement(variant, msg);
    }
    setMathProgress((prev) => {
      const already = prev.completedTopics.includes(topicId);
      return {
        ...prev,
        completedTopics: already
          ? prev.completedTopics.filter((id) => id !== topicId)
          : [...prev.completedTopics, topicId],
      };
    });
  };

  const handleToggleMathExample = (exId: string) => {
    const exists = mathProgress.masteredExamples.includes(exId);
    if (!exists) {
      const nextCount = mathProgress.masteredExamples.length + 1;
      triggerReinforcement(
        'subtle',
        `TEC 101 worked problem mastered · ${nextCount} / ${MATH_WORKED_EXAMPLES.length}`
      );
    }
    setMathProgress((prev) => {
      const already = prev.masteredExamples.includes(exId);
      return {
        ...prev,
        masteredExamples: already
          ? prev.masteredExamples.filter((id) => id !== exId)
          : [...prev.masteredExamples, exId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== exId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleToggleMathEssay = (essayId: string) => {
    const exists = mathProgress.masteredEssays.includes(essayId);
    if (!exists) {
      const nextCount = mathProgress.masteredEssays.length + 1;
      triggerReinforcement(
        'subtle',
        `TEC 101 proof mastered · ${nextCount} / ${MATH_ESSAY_PROMPTS.length}`
      );
    }
    setMathProgress((prev) => {
      const already = prev.masteredEssays.includes(essayId);
      return {
        ...prev,
        masteredEssays: already
          ? prev.masteredEssays.filter((id) => id !== essayId)
          : [...prev.masteredEssays, essayId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== essayId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleRecordMathFailure = (
    failure: Omit<MathFailedAttempt, 'failCount' | 'lastFailedAt'>
  ) => {
    setMathProgress((prev) => {
      const existing = prev.failedSolverAttempts.find((f) => f.id === failure.id);
      const updatedList = existing
        ? prev.failedSolverAttempts.map((f) =>
            f.id === failure.id
              ? {
                  ...f,
                  failCount: f.failCount + 1,
                  lastFailedAt: Date.now(),
                  lastReason: failure.lastReason,
                }
              : f
          )
        : [
            {
              ...failure,
              failCount: 1,
              lastFailedAt: Date.now(),
            },
            ...prev.failedSolverAttempts,
          ];
      return { ...prev, failedSolverAttempts: updatedList };
    });
  };

  const handleResolveMathAttempt = (id: string) => {
    setMathProgress((prev) => ({
      ...prev,
      failedSolverAttempts: prev.failedSolverAttempts.filter((item) => item.id !== id),
    }));
  };

  const handleResolveMathQuizTopic = (questionIds: string[]) => {
    setMathProgress((prev) => {
      const merged = new Set([...prev.resolvedWeakQuizIds, ...questionIds]);
      return { ...prev, resolvedWeakQuizIds: Array.from(merged) };
    });
  };

  const handleSaveMathQuizAttempt = (attempt: MathQuizAttempt) => {
    const pct = attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
    const label =
      attempt.mode === 'cat_sprint'
        ? 'TEC 101 CAT Sprint complete'
        : attempt.mode === 'full_exam'
        ? 'TEC 101 Mock Exam complete'
        : 'TEC 101 Drill complete';
    triggerReinforcement(
      attempt.mode === 'cat_sprint' || attempt.mode === 'full_exam' ? 'celebrate' : 'subtle',
      `${label} · ${attempt.score}/${attempt.total} (${pct}%)`
    );
    const newlyMissedIds = new Set((attempt.missedTopics || []).map((m) => m.questionId));
    setMathProgress((prev) => ({
      ...prev,
      quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 20),
      resolvedWeakQuizIds: prev.resolvedWeakQuizIds.filter((id) => !newlyMissedIds.has(id)),
    }));
  };

  const handleOpenMathLab = (lab: MathLabType) => {
    setActiveMathLab(lab);
    setActiveTab(WorkspaceTab.LABS);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMathCalculator = (calcId?: string) => {
    setMathRequestedCalcId(calcId);
    setActiveTab(WorkspaceTab.SOLVER);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMathTheory = (
    subTab: 'principles' | 'prerequisites' | 'timeline' | 'essays' = 'principles'
  ) => {
    setMathTheorySubTab(subTab);
    setActiveTab(WorkspaceTab.THEORY);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // TEC 103 Handlers
  // =========================================================================
  const handleToggleMath2Topic = (topicId: string) => {
    const exists = math2Progress.completedTopics.includes(topicId);
    if (!exists) {
      const nextCount = math2Progress.completedTopics.length + 1;
      const total = MATH2_SYLLABUS_TOPICS.length;
      const variant = nextCount === total ? 'celebrate' : 'subtle';
      const msg =
        nextCount === total
          ? `All ${total} TEC 103 Engineering Mathematics II topics mastered!`
          : `TEC 103 topic mastered · ${nextCount} / ${total} complete`;
      triggerReinforcement(variant, msg);
    }
    setMath2Progress((prev) => {
      const already = prev.completedTopics.includes(topicId);
      return {
        ...prev,
        completedTopics: already
          ? prev.completedTopics.filter((id) => id !== topicId)
          : [...prev.completedTopics, topicId],
      };
    });
  };

  const handleToggleMath2Example = (exId: string) => {
    const exists = math2Progress.masteredExamples.includes(exId);
    if (!exists) {
      const nextCount = math2Progress.masteredExamples.length + 1;
      triggerReinforcement(
        'subtle',
        `TEC 103 worked problem mastered · ${nextCount} / ${MATH2_WORKED_EXAMPLES.length}`
      );
    }
    setMath2Progress((prev) => {
      const already = prev.masteredExamples.includes(exId);
      return {
        ...prev,
        masteredExamples: already
          ? prev.masteredExamples.filter((id) => id !== exId)
          : [...prev.masteredExamples, exId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== exId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleToggleMath2Essay = (essayId: string) => {
    const exists = math2Progress.masteredEssays.includes(essayId);
    if (!exists) {
      const nextCount = math2Progress.masteredEssays.length + 1;
      triggerReinforcement(
        'subtle',
        `TEC 103 proof mastered · ${nextCount} / ${MATH2_ESSAY_PROMPTS.length}`
      );
    }
    setMath2Progress((prev) => {
      const already = prev.masteredEssays.includes(essayId);
      return {
        ...prev,
        masteredEssays: already
          ? prev.masteredEssays.filter((id) => id !== essayId)
          : [...prev.masteredEssays, essayId],
        failedSolverAttempts: !already
          ? prev.failedSolverAttempts.filter((item) => item.id !== essayId)
          : prev.failedSolverAttempts,
      };
    });
  };

  const handleRecordMath2Failure = (
    failure: Omit<Math2FailedAttempt, 'failCount' | 'lastFailedAt'>
  ) => {
    setMath2Progress((prev) => {
      const existing = prev.failedSolverAttempts.find((f) => f.id === failure.id);
      const updatedList = existing
        ? prev.failedSolverAttempts.map((f) =>
            f.id === failure.id
              ? {
                  ...f,
                  failCount: f.failCount + 1,
                  lastFailedAt: Date.now(),
                  lastReason: failure.lastReason,
                }
              : f
          )
        : [
            {
              ...failure,
              failCount: 1,
              lastFailedAt: Date.now(),
            },
            ...prev.failedSolverAttempts,
          ];
      return { ...prev, failedSolverAttempts: updatedList };
    });
  };

  const handleResolveMath2Attempt = (id: string) => {
    setMath2Progress((prev) => ({
      ...prev,
      failedSolverAttempts: prev.failedSolverAttempts.filter((item) => item.id !== id),
    }));
  };

  const handleResolveMath2QuizTopic = (questionIds: string[]) => {
    setMath2Progress((prev) => {
      const merged = new Set([...prev.resolvedWeakQuizIds, ...questionIds]);
      return { ...prev, resolvedWeakQuizIds: Array.from(merged) };
    });
  };

  const handleSaveMath2QuizAttempt = (attempt: Math2QuizAttempt) => {
    const pct = attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
    const label =
      attempt.mode === 'cat_sprint'
        ? 'TEC 103 CAT Sprint complete'
        : attempt.mode === 'full_exam'
        ? 'TEC 103 Mock Exam complete'
        : 'TEC 103 Drill complete';
    triggerReinforcement(
      attempt.mode === 'cat_sprint' || attempt.mode === 'full_exam' ? 'celebrate' : 'subtle',
      `${label} · ${attempt.score}/${attempt.total} (${pct}%)`
    );
    const newlyMissedIds = new Set((attempt.missedTopics || []).map((m) => m.questionId));
    setMath2Progress((prev) => ({
      ...prev,
      quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 20),
      resolvedWeakQuizIds: prev.resolvedWeakQuizIds.filter((id) => !newlyMissedIds.has(id)),
    }));
  };

  const handleOpenMath2Lab = (lab: Math2LabType) => {
    setActiveMath2Lab(lab);
    setActiveTab(WorkspaceTab.LABS);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMath2Calculator = (calcId?: string) => {
    setMath2RequestedCalcId(calcId);
    setActiveTab(WorkspaceTab.SOLVER);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMath2Theory = (
    subTab: 'principles' | 'prerequisites' | 'timeline' | 'essays' = 'principles'
  ) => {
    setMath2TheorySubTab(subTab);
    setActiveTab(WorkspaceTab.THEORY);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const syncYearFilterForCourse = (course: CourseId) => {
    const yr = COURSE_CATALOG_MAP[course].year;
    setSelectedYearFilter((prev) => (prev === 'all' || prev === yr ? prev : yr));
  };

  const handleStartCatQuiz = () => {
    if (activeCourse === 'tec103') {
      setMath2AutoStartQuiz('cat_sprint');
    } else if (activeCourse === 'tec101') {
      setMathAutoStartQuiz('cat_sprint');
    } else if (activeCourse === 'ece341') {
      setEmAutoStartQuiz('cat_sprint');
    } else if (activeCourse === 'coe363') {
      setOopAutoStartQuiz('cat_sprint');
    } else if (activeCourse === 'coe362') {
      setDsaAutoStartQuiz('cat_sprint');
    } else if (activeCourse === 'ece382' || activeCourse === 'ece481') {
      setMpuAutoStartQuiz('cat_sprint');
    } else if (activeCourse === 'ece471') {
      setPwrAutoStartQuiz('cat_sprint');
    } else if (activeCourse === 'ece433') {
      setCtrlAutoStartQuiz('cat_sprint');
    } else {
      setAutoStartQuiz('cat_sprint');
    }
    setActiveTab(WorkspaceTab.QUIZ);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchCourse = (course: CourseId) => {
    syncYearFilterForCourse(course);
    if (course === activeCourse) return;
    setActiveCourse(course);
    setActiveTab(WorkspaceTab.SPRINT);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleInspectTopic = (topicId: string) => {
    setPreviewHistory((prev) =>
      prev[prev.length - 1] === topicId ? prev : [...prev, topicId]
    );
  };

  const handleOpenKnowledgeGraph = (focusCourse?: CourseId, focusTopicId?: string) => {
    setKnowledgeGraphFocusCourse(focusCourse);
    setKnowledgeGraphFocusTopicId(focusTopicId);
    setKnowledgeGraphOpen(true);
  };

  const handleJumpToCourseTopic = (course: CourseId, topicId: string) => {
    syncYearFilterForCourse(course);
    setActiveCourse(course);
    setActiveTab(WorkspaceTab.SPRINT);
    setTopicJumpTarget({ course, topicId, nonce: Date.now() });
  };

  const handleOpenLabFromDrawer = (course: CourseId, labId: string) => {
    syncYearFilterForCourse(course);
    setActiveCourse(course);
    if (course === 'tec103') {
      handleOpenMath2Lab(labId as Math2LabType);
    } else if (course === 'tec101') {
      handleOpenMathLab(labId as MathLabType);
    } else if (course === 'ece423') {
      handleOpenLab(labId as LabType);
    } else if (course === 'ece433') {
      handleOpenControlLab(labId as ControlLabType);
    } else if (course === 'ece471') {
      handleOpenPowerLab(labId as PowerLabType);
    } else if (course === 'ece382' || course === 'ece481') {
      handleOpenMpuLab(course, labId as MpuLabType);
    } else if (course === 'coe362') {
      handleOpenDsaLab(labId as DsaLabType);
    } else if (course === 'coe363') {
      handleOpenOopLab(labId as OopLabType);
    } else if (course === 'ece341') {
      handleOpenEmLab(labId as EmLabType);
    }
  };

  const handleOpenCalcFromDrawer = (course: CourseId, calcId: string) => {
    syncYearFilterForCourse(course);
    setActiveCourse(course);
    if (course === 'tec103') {
      handleOpenMath2Calculator(calcId);
    } else if (course === 'tec101') {
      handleOpenMathCalculator(calcId);
    } else if (course === 'ece423') {
      handleOpenCalculator(calcId);
    } else if (course === 'ece433') {
      handleOpenControlCalculator(calcId);
    } else if (course === 'ece471') {
      handleOpenPowerCalculator(calcId);
    } else if (course === 'ece382' || course === 'ece481') {
      handleOpenMpuCalculator(calcId);
    } else if (course === 'coe362') {
      handleOpenDsaCalculator(calcId);
    } else if (course === 'coe363') {
      handleOpenOopCalculator(calcId);
    } else if (course === 'ece341') {
      handleOpenEmCalculator(calcId);
    }
  };

  const isTopicMastered = (course: CourseId, topicId: string): boolean => {
    if (course === 'tec103') return math2Progress.completedTopics.includes(topicId);
    if (course === 'tec101') return mathProgress.completedTopics.includes(topicId);
    if (course === 'ece423') return progress.completedTopics.includes(topicId);
    if (course === 'ece433') return controlProgress.completedTopics.includes(topicId);
    if (course === 'ece471') return powerProgress.completedTopics.includes(topicId);
    if (course === 'ece382') return mpuProgress382.completedTopics.includes(topicId);
    if (course === 'ece481') return mpuProgress481.completedTopics.includes(topicId);
    if (course === 'coe362') return dsaProgress.completedTopics.includes(topicId);
    if (course === 'coe363') return oopProgress.completedTopics.includes(topicId);
    return emProgress.completedTopics.includes(topicId);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
        return;
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        setGlobalSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectGlobalSearchResult = (item: GlobalSearchItem) => {
    setGlobalSearchOpen(false);
    const nonce = Date.now();
    if (item.category === 'topic') {
      handleJumpToCourseTopic(item.course, item.targetId);
      return;
    }
    if (item.category === 'lab') {
      if (item.benchSimId) {
        syncYearFilterForCourse('ece471');
        setActiveCourse('ece471');
        setActivePowerBenchSim(item.benchSimId as PowerBenchTabId);
        setActiveTab(WorkspaceTab.BENCH);
        setLabHighlightTarget({ course: 'ece471', targetId: item.benchSimId, nonce });
      } else {
        handleOpenLabFromDrawer(item.course, item.targetId);
        setLabHighlightTarget({ course: item.course, targetId: item.targetId, nonce });
      }
      return;
    }
    handleOpenCalcFromDrawer(item.course, item.targetId);
    setSolverHighlightTarget({ course: item.course, targetId: item.targetId, nonce });
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopNav
        course={activeCourse}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onStartCatQuiz={handleStartCatQuiz}
        onOpenSearch={() => setGlobalSearchOpen(true)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      <main className="mx-auto w-full max-w-[1360px] flex-1 px-6 py-8 space-y-6">
        {/* Multi-Course Switcher Categorized by 1st–5th Year (Leading Digit 1xx–5xx) */}
        <section
          aria-label="Course Year Filter & Workspace Switcher"
          className="space-y-3 border-b border-[var(--border-subtle)] pb-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter Courses by Academic Year"
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedYearFilter === 'all'}
                onClick={() => setSelectedYearFilter('all')}
                className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  selectedYearFilter === 'all'
                    ? 'bg-slate-900 dark:bg-sky-600 text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                All Years ({COURSE_CATALOG.length})
              </button>
              {ACADEMIC_YEARS.map((yr) => {
                const count = COURSE_CATALOG.filter((c) => c.year === yr.year).length;
                const active = selectedYearFilter === yr.year;
                return (
                  <button
                    key={yr.year}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedYearFilter(yr.year)}
                    className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? 'bg-slate-900 dark:bg-sky-600 text-white'
                        : count === 0
                        ? 'text-[var(--text-muted)] opacity-75 hover:opacity-100'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {yr.label} · {yr.codePattern} ({count})
                  </button>
                );
              })}
            </div>

            <div className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
              {activeCourse === 'tec103'
                ? `Mastered ${math2Progress.completedTopics.length}/${MATH2_SYLLABUS_TOPICS.length} topics · ${math2Progress.quizAttempts.length} quizzes`
                : activeCourse === 'tec101'
                ? `Mastered ${mathProgress.completedTopics.length}/${MATH_SYLLABUS_TOPICS.length} topics · ${mathProgress.quizAttempts.length} quizzes`
                : activeCourse === 'ece341'
                ? `Mastered ${emProgress.completedTopics.length}/${EM_SYLLABUS_TOPICS.length} topics · ${emProgress.quizAttempts.length} quizzes`
                : activeCourse === 'coe363'
                ? `Mastered ${oopProgress.completedTopics.length}/${OOP_SYLLABUS_TOPICS.length} topics · ${oopProgress.quizAttempts.length} quizzes`
                : activeCourse === 'coe362'
                ? `Mastered ${dsaProgress.completedTopics.length}/${DSA_SYLLABUS_TOPICS.length} topics · ${dsaProgress.quizAttempts.length} quizzes`
                : activeCourse === 'ece382'
                ? `Mastered ${mpuProgress382.completedTopics.length}/${MPU_SYLLABUS_TOPICS.filter((t) => t.course === 'ece382').length} topics · ${mpuProgress382.quizAttempts.length} quizzes`
                : activeCourse === 'ece481'
                ? `Mastered ${mpuProgress481.completedTopics.length}/${MPU_SYLLABUS_TOPICS.filter((t) => t.course === 'ece481').length} topics · ${mpuProgress481.quizAttempts.length} quizzes`
                : activeCourse === 'ece471'
                ? `Mastered ${powerProgress.completedTopics.length}/${POWER_SYLLABUS_TOPICS.length} topics · ${powerProgress.quizAttempts.length} quizzes`
                : activeCourse === 'ece433'
                ? `Mastered ${controlProgress.completedTopics.length}/${CONTROL_SYLLABUS_TOPICS.length} topics · ${controlProgress.quizAttempts.length} quizzes`
                : `Mastered ${progress.completedTopics.length}/${SYLLABUS_TOPICS.length} topics · ${progress.quizAttempts.length} quizzes`}
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Course Workspace Switcher"
            className="space-y-2"
          >
            {(() => {
              const visibleYears =
                selectedYearFilter === 'all'
                  ? ACADEMIC_YEARS.filter((yr) =>
                      COURSE_CATALOG.some((c) => c.year === yr.year)
                    )
                  : ACADEMIC_YEARS.filter((yr) => yr.year === selectedYearFilter);

              return visibleYears.map((yr) => {
                const coursesInYear = COURSE_CATALOG.filter((c) => c.year === yr.year);
                if (coursesInYear.length === 0) {
                  return (
                    <div
                      key={yr.year}
                      className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-muted)]"
                    >
                      <span className="font-semibold text-[var(--text-secondary)]">
                        {yr.label} ({yr.codePattern})
                      </span>{' '}
                      — No {yr.codePattern}-level courses added yet. Select another year tab or{' '}
                      <button
                        type="button"
                        onClick={() => setSelectedYearFilter('all')}
                        className="cursor-pointer font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                      >
                        view all {COURSE_CATALOG.length} courses
                      </button>
                      .
                    </div>
                  );
                }

                return (
                  <div
                    key={yr.year}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <span className="w-28 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] tabular-nums">
                      {yr.label} ({yr.codePattern})
                    </span>
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
                      {coursesInYear.map((c) => {
                        const isSelected = activeCourse === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            onClick={() => handleSwitchCourse(c.id)}
                            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              isSelected
                                ? c.activeButtonClass
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {c.code} · {c.title} ({c.unitsLabel})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </section>

        {/* Active Course Views */}
        {activeTab === WorkspaceTab.NOTES ? (
          <NotesView
            activeCourse={activeCourse}
            notes={studyNotes}
            onSaveNote={handleSaveStudyNote}
            onImportNotes={handleImportStudyNotes}
            onDeleteNote={handleDeleteStudyNote}
            onInspectTopic={handleInspectTopic}
            onJumpToTopic={handleJumpToCourseTopic}
          />
        ) : activeCourse === 'tec103' ? (
          <>
            {activeTab === WorkspaceTab.SPRINT && (
              <Math2StudySprintView
                progress={math2Progress}
                onToggleTopic={handleToggleMath2Topic}
                onOpenLab={handleOpenMath2Lab}
                onOpenCalculator={handleOpenMath2Calculator}
                onOpenTheory={handleOpenMath2Theory}
                onStartCatQuiz={handleStartCatQuiz}
                onResolveQuizTopic={handleResolveMath2QuizTopic}
                onResolveSolverAttempt={handleResolveMath2Attempt}
                onInspectTopic={handleInspectTopic}
                onOpenKnowledgeGraph={() => handleOpenKnowledgeGraph('tec103')}
                onSwitchCourse={handleSwitchCourse}
                jumpTarget={topicJumpTarget}
              />
            )}

            {activeTab === WorkspaceTab.THEORY && (
              <Math2TheoryView
                initialSubTab={math2TheorySubTab}
                masteredEssays={math2Progress.masteredEssays}
                onToggleMasteredEssay={handleToggleMath2Essay}
                onRecordEssayFailure={handleRecordMath2Failure}
                onOpenLab={handleOpenMath2Lab}
                onOpenCalculator={handleOpenMath2Calculator}
              />
            )}

            {activeTab === WorkspaceTab.LABS && (
              <Math2LabsView
                activeLab={activeMath2Lab}
                onSelectLab={setActiveMath2Lab}
                onOpenTheory={handleOpenMath2Theory}
                highlightTarget={labHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.BENCH && <Math2BenchView />}

            {activeTab === WorkspaceTab.SOLVER && (
              <Math2SolverView
                initialCalcId={math2RequestedCalcId}
                masteredExamples={math2Progress.masteredExamples}
                onToggleMastered={handleToggleMath2Example}
                onRecordSolverFailure={handleRecordMath2Failure}
                highlightTarget={solverHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.QUIZ && (
              <Math2QuizView
                autoStartMode={math2AutoStartQuiz}
                onClearAutoStart={() => setMath2AutoStartQuiz(null)}
                attempts={math2Progress.quizAttempts}
                onSaveAttempt={handleSaveMath2QuizAttempt}
              />
            )}
          </>
        ) : activeCourse === 'tec101' ? (
          <>
            {activeTab === WorkspaceTab.SPRINT && (
              <MathStudySprintView
                progress={mathProgress}
                onToggleTopic={handleToggleMathTopic}
                onOpenLab={handleOpenMathLab}
                onOpenCalculator={handleOpenMathCalculator}
                onOpenTheory={handleOpenMathTheory}
                onStartCatQuiz={handleStartCatQuiz}
                onResolveQuizTopic={handleResolveMathQuizTopic}
                onResolveSolverAttempt={handleResolveMathAttempt}
                onInspectTopic={handleInspectTopic}
                onOpenKnowledgeGraph={() => handleOpenKnowledgeGraph('tec101')}
                onSwitchCourse={handleSwitchCourse}
                jumpTarget={topicJumpTarget}
              />
            )}

            {activeTab === WorkspaceTab.THEORY && (
              <MathTheoryView
                initialSubTab={mathTheorySubTab}
                masteredEssays={mathProgress.masteredEssays}
                onToggleMasteredEssay={handleToggleMathEssay}
                onRecordEssayFailure={handleRecordMathFailure}
                onOpenLab={handleOpenMathLab}
                onOpenCalculator={handleOpenMathCalculator}
              />
            )}

            {activeTab === WorkspaceTab.LABS && (
              <MathLabsView
                activeLab={activeMathLab}
                onSelectLab={setActiveMathLab}
                onOpenTheory={handleOpenMathTheory}
                highlightTarget={labHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.BENCH && <MathBenchView />}

            {activeTab === WorkspaceTab.SOLVER && (
              <MathSolverView
                initialCalcId={mathRequestedCalcId}
                masteredExamples={mathProgress.masteredExamples}
                onToggleMastered={handleToggleMathExample}
                onRecordSolverFailure={handleRecordMathFailure}
                highlightTarget={solverHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.QUIZ && (
              <MathQuizView
                autoStartMode={mathAutoStartQuiz}
                onClearAutoStart={() => setMathAutoStartQuiz(null)}
                attempts={mathProgress.quizAttempts}
                onSaveAttempt={handleSaveMathQuizAttempt}
              />
            )}
          </>
        ) : activeCourse === 'ece423' ? (
          <>
            {activeTab === WorkspaceTab.SPRINT && (
              <StudySprintView
                progress={progress}
                onToggleTopic={handleToggleTopic}
                onOpenLab={handleOpenLab}
                onOpenCalculator={handleOpenCalculator}
                onOpenTheory={handleOpenTheory}
                onStartCatQuiz={handleStartCatQuiz}
                onResolveQuizTopic={handleResolveQuizTopic}
                onResolveSolverAttempt={handleResolveSolverAttempt}
                onInspectTopic={handleInspectTopic}
                onOpenKnowledgeGraph={() => handleOpenKnowledgeGraph('ece423')}
                onSwitchCourse={handleSwitchCourse}
                jumpTarget={topicJumpTarget}
              />
            )}

            {activeTab === WorkspaceTab.THEORY && (
              <TheoryHistoryView
                initialSubTab={theorySubTab}
                masteredEssays={progress.masteredEssays}
                failedSolverAttempts={progress.failedSolverAttempts}
                onToggleMasteredEssay={handleToggleMasteredEssay}
                onRecordEssayFailure={handleRecordSolverFailure}
                onResolveAttempt={handleResolveSolverAttempt}
                onOpenLab={handleOpenLab}
                onOpenCalculator={handleOpenCalculator}
              />
            )}

            {activeTab === WorkspaceTab.LABS && (
              <SignalLabsView
                activeLab={activeLab}
                onSelectLab={setActiveLab}
                onOpenTheory={handleOpenTheory}
                highlightTarget={labHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.BENCH && (
              <PracticalBenchView
                onOpenLab={handleOpenLab}
                onOpenCalculator={handleOpenCalculator}
                onOpenTheory={handleOpenTheory}
              />
            )}

            {activeTab === WorkspaceTab.SOLVER && (
              <SolverFormulasView
                initialCalcId={requestedCalcId}
                masteredExamples={progress.masteredExamples}
                failedSolverAttempts={progress.failedSolverAttempts}
                onToggleMastered={handleToggleMasteredExample}
                onRecordSolverFailure={handleRecordSolverFailure}
                onResolveSolverAttempt={handleResolveSolverAttempt}
                highlightTarget={solverHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.QUIZ && (
              <TimedQuizView
                autoStartMode={autoStartQuiz}
                onClearAutoStart={() => setAutoStartQuiz(null)}
                attempts={progress.quizAttempts}
                onSaveAttempt={handleSaveQuizAttempt}
              />
            )}
          </>
        ) : activeCourse === 'ece433' ? (
          <>
            {activeTab === WorkspaceTab.SPRINT && (
              <ControlStudySprintView
                progress={controlProgress}
                onToggleTopic={handleToggleControlTopic}
                onOpenLab={handleOpenControlLab}
                onOpenCalculator={handleOpenControlCalculator}
                onOpenTheory={handleOpenControlTheory}
                onStartCatQuiz={handleStartCatQuiz}
                onResolveQuizTopic={handleResolveControlQuizTopic}
                onResolveSolverAttempt={handleResolveControlAttempt}
                onInspectTopic={handleInspectTopic}
                onOpenKnowledgeGraph={() => handleOpenKnowledgeGraph('ece433')}
                onSwitchCourse={handleSwitchCourse}
                jumpTarget={topicJumpTarget}
              />
            )}

            {activeTab === WorkspaceTab.THEORY && (
              <ControlTheoryView
                initialSubTab={ctrlTheorySubTab}
                masteredEssays={controlProgress.masteredEssays}
                onToggleMasteredEssay={handleToggleMasteredControlEssay}
                onRecordEssayFailure={handleRecordControlFailure}
                onOpenLab={handleOpenControlLab}
                onOpenCalculator={handleOpenControlCalculator}
              />
            )}

            {activeTab === WorkspaceTab.LABS && (
              <ControlLabsView
                activeLab={activeControlLab}
                onSelectLab={setActiveControlLab}
                onOpenTheory={handleOpenControlTheory}
                highlightTarget={labHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.BENCH && <ControlBenchView />}

            {activeTab === WorkspaceTab.SOLVER && (
              <ControlSolverView
                initialCalcId={ctrlRequestedCalcId}
                masteredExamples={controlProgress.masteredExamples}
                onToggleMastered={handleToggleMasteredControlExample}
                onRecordSolverFailure={handleRecordControlFailure}
                highlightTarget={solverHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.QUIZ && (
              <ControlQuizView
                autoStartMode={ctrlAutoStartQuiz}
                onClearAutoStart={() => setCtrlAutoStartQuiz(null)}
                attempts={controlProgress.quizAttempts}
                onSaveAttempt={handleSaveControlQuizAttempt}
              />
            )}
          </>
        ) : activeCourse === 'ece471' ? (
          <>
            {activeTab === WorkspaceTab.SPRINT && (
              <PowerStudySprintView
                progress={powerProgress}
                onToggleTopic={handleTogglePowerTopic}
                onOpenLab={handleOpenPowerLab}
                onOpenCalculator={handleOpenPowerCalculator}
                onOpenTheory={handleOpenPowerTheory}
                onStartCatQuiz={handleStartCatQuiz}
                onResolveQuizTopic={handleResolvePowerQuizTopic}
                onResolveSolverAttempt={handleResolvePowerAttempt}
                onInspectTopic={handleInspectTopic}
                onOpenKnowledgeGraph={() => handleOpenKnowledgeGraph('ece471')}
                onSwitchCourse={handleSwitchCourse}
                jumpTarget={topicJumpTarget}
              />
            )}

            {activeTab === WorkspaceTab.THEORY && (
              <PowerTheoryView
                initialSubTab={pwrTheorySubTab}
                masteredEssays={powerProgress.masteredEssays}
                onToggleMasteredEssay={handleToggleMasteredPowerEssay}
                onRecordEssayFailure={handleRecordPowerFailure}
                onOpenLab={handleOpenPowerLab}
                onOpenCalculator={handleOpenPowerCalculator}
              />
            )}

            {activeTab === WorkspaceTab.LABS && (
              <PowerLabsView
                activeLab={activePowerLab}
                onSelectLab={setActivePowerLab}
                onOpenTheory={handleOpenPowerTheory}
                highlightTarget={labHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.BENCH && (
              <PowerBenchView
                initialSim={activePowerBenchSim}
                highlightTarget={labHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.SOLVER && (
              <PowerSolverView
                initialCalcId={pwrRequestedCalcId}
                masteredExamples={powerProgress.masteredExamples}
                onToggleMastered={handleToggleMasteredPowerExample}
                onRecordSolverFailure={handleRecordPowerFailure}
                highlightTarget={solverHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.QUIZ && (
              <PowerQuizView
                autoStartMode={pwrAutoStartQuiz}
                onClearAutoStart={() => setPwrAutoStartQuiz(null)}
                attempts={powerProgress.quizAttempts}
                onSaveAttempt={handleSavePowerQuizAttempt}
              />
            )}
          </>
        ) : activeCourse === 'coe362' ? (
          <>
            {activeTab === WorkspaceTab.SPRINT && (
              <DsaStudySprintView
                progress={dsaProgress}
                onToggleTopic={handleToggleDsaTopic}
                onOpenLab={handleOpenDsaLab}
                onOpenCalculator={handleOpenDsaCalculator}
                onOpenTheory={handleOpenDsaTheory}
                onStartCatQuiz={handleStartCatQuiz}
                onResolveQuizTopic={handleResolveDsaQuizTopic}
                onResolveSolverAttempt={handleResolveDsaAttempt}
                onInspectTopic={handleInspectTopic}
                onOpenKnowledgeGraph={() => handleOpenKnowledgeGraph('coe362')}
                onSwitchCourse={handleSwitchCourse}
                jumpTarget={topicJumpTarget}
              />
            )}

            {activeTab === WorkspaceTab.THEORY && (
              <DsaTheoryView
                initialSubTab={dsaTheorySubTab}
                masteredEssays={dsaProgress.masteredEssays}
                onToggleMasteredEssay={handleToggleDsaEssay}
                onRecordEssayFailure={handleRecordDsaFailure}
                onOpenLab={handleOpenDsaLab}
                onOpenCalculator={handleOpenDsaCalculator}
              />
            )}

            {activeTab === WorkspaceTab.LABS && (
              <DsaLabsView
                activeLab={activeDsaLab}
                onSelectLab={setActiveDsaLab}
                onOpenTheory={handleOpenDsaTheory}
                highlightTarget={labHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.BENCH && <DsaBenchView />}

            {activeTab === WorkspaceTab.SOLVER && (
              <DsaSolverView
                initialCalcId={dsaRequestedCalcId}
                masteredExamples={dsaProgress.masteredExamples}
                onToggleMastered={handleToggleDsaExample}
                onRecordSolverFailure={handleRecordDsaFailure}
                highlightTarget={solverHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.QUIZ && (
              <DsaQuizView
                autoStartMode={dsaAutoStartQuiz}
                onClearAutoStart={() => setDsaAutoStartQuiz(null)}
                attempts={dsaProgress.quizAttempts}
                onSaveAttempt={handleSaveDsaQuizAttempt}
              />
            )}
          </>
        ) : activeCourse === 'coe363' ? (
          <>
            {activeTab === WorkspaceTab.SPRINT && (
              <OopStudySprintView
                progress={oopProgress}
                onToggleTopic={handleToggleOopTopic}
                onOpenLab={handleOpenOopLab}
                onOpenCalculator={handleOpenOopCalculator}
                onOpenTheory={handleOpenOopTheory}
                onStartCatQuiz={handleStartCatQuiz}
                onResolveQuizTopic={handleResolveOopQuizTopic}
                onResolveSolverAttempt={handleResolveOopAttempt}
                onInspectTopic={handleInspectTopic}
                onOpenKnowledgeGraph={() => handleOpenKnowledgeGraph('coe363')}
                onSwitchCourse={handleSwitchCourse}
                jumpTarget={topicJumpTarget}
              />
            )}

            {activeTab === WorkspaceTab.THEORY && (
              <OopTheoryView
                initialSubTab={oopTheorySubTab}
                masteredEssays={oopProgress.masteredEssays}
                onToggleMasteredEssay={handleToggleOopEssay}
                onRecordEssayFailure={handleRecordOopFailure}
                onOpenLab={handleOpenOopLab}
                onOpenCalculator={handleOpenOopCalculator}
              />
            )}

            {activeTab === WorkspaceTab.LABS && (
              <OopLabsView
                activeLab={activeOopLab}
                onSelectLab={setActiveOopLab}
                onOpenTheory={handleOpenOopTheory}
                highlightTarget={labHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.BENCH && <OopBenchView />}

            {activeTab === WorkspaceTab.SOLVER && (
              <OopSolverView
                initialCalcId={oopRequestedCalcId}
                masteredExamples={oopProgress.masteredExamples}
                onToggleMastered={handleToggleOopExample}
                onRecordSolverFailure={handleRecordOopFailure}
                highlightTarget={solverHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.QUIZ && (
              <OopQuizView
                autoStartMode={oopAutoStartQuiz}
                onClearAutoStart={() => setOopAutoStartQuiz(null)}
                attempts={oopProgress.quizAttempts}
                onSaveAttempt={handleSaveOopQuizAttempt}
              />
            )}
          </>
        ) : activeCourse === 'ece341' ? (
          <>
            {activeTab === WorkspaceTab.SPRINT && (
              <EmStudySprintView
                progress={emProgress}
                onToggleTopic={handleToggleEmTopic}
                onOpenLab={handleOpenEmLab}
                onOpenCalculator={handleOpenEmCalculator}
                onOpenTheory={handleOpenEmTheory}
                onStartCatQuiz={handleStartCatQuiz}
                onResolveQuizTopic={handleResolveEmQuizTopic}
                onResolveSolverAttempt={handleResolveEmAttempt}
                onInspectTopic={handleInspectTopic}
                onOpenKnowledgeGraph={() => handleOpenKnowledgeGraph('ece341')}
                onSwitchCourse={handleSwitchCourse}
                jumpTarget={topicJumpTarget}
              />
            )}

            {activeTab === WorkspaceTab.THEORY && (
              <EmTheoryView
                initialSubTab={emTheorySubTab}
                masteredEssays={emProgress.masteredEssays}
                onToggleMasteredEssay={handleToggleEmEssay}
                onRecordEssayFailure={handleRecordEmFailure}
                onOpenLab={handleOpenEmLab}
                onOpenCalculator={handleOpenEmCalculator}
              />
            )}

            {activeTab === WorkspaceTab.LABS && (
              <EmLabsView
                activeLab={activeEmLab}
                onSelectLab={setActiveEmLab}
                onOpenTheory={handleOpenEmTheory}
                highlightTarget={labHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.BENCH && <EmBenchView />}

            {activeTab === WorkspaceTab.SOLVER && (
              <EmSolverView
                initialCalcId={emRequestedCalcId}
                masteredExamples={emProgress.masteredExamples}
                onToggleMastered={handleToggleEmExample}
                onRecordSolverFailure={handleRecordEmFailure}
                highlightTarget={solverHighlightTarget}
              />
            )}

            {activeTab === WorkspaceTab.QUIZ && (
              <EmQuizView
                autoStartMode={emAutoStartQuiz}
                onClearAutoStart={() => setEmAutoStartQuiz(null)}
                attempts={emProgress.quizAttempts}
                onSaveAttempt={handleSaveEmQuizAttempt}
              />
            )}
          </>
        ) : (
          <>
            {(() => {
              const mpuCourse = activeCourse as MpuCourseCode;
              const mpuProg = mpuCourse === 'ece382' ? mpuProgress382 : mpuProgress481;
              const activeMpuLab = mpuCourse === 'ece382' ? activeMpuLab382 : activeMpuLab481;
              const setMpuLab = mpuCourse === 'ece382' ? setActiveMpuLab382 : setActiveMpuLab481;
              return (
                <>
                  {activeTab === WorkspaceTab.SPRINT && (
                    <MpuStudySprintView
                      course={mpuCourse}
                      progress={mpuProg}
                      onToggleTopic={(id) => handleToggleMpuTopic(mpuCourse, id)}
                      onOpenLab={(lab) => handleOpenMpuLab(mpuCourse, lab)}
                      onOpenCalculator={handleOpenMpuCalculator}
                      onOpenTheory={handleOpenMpuTheory}
                      onStartCatQuiz={handleStartCatQuiz}
                      onResolveQuizTopic={(ids) => handleResolveMpuQuizTopic(mpuCourse, ids)}
                      onResolveSolverAttempt={(id) => handleResolveMpuAttempt(mpuCourse, id)}
                      onInspectTopic={handleInspectTopic}
                      onOpenKnowledgeGraph={() => handleOpenKnowledgeGraph(mpuCourse)}
                      onSwitchCourse={handleSwitchCourse}
                      jumpTarget={topicJumpTarget}
                    />
                  )}

                  {activeTab === WorkspaceTab.THEORY && (
                    <MpuTheoryView
                      course={mpuCourse}
                      initialSubTab={mpuTheorySubTab}
                      masteredEssays={mpuProg.masteredEssays}
                      onToggleMasteredEssay={(id) => handleToggleMpuEssay(mpuCourse, id)}
                      onRecordEssayFailure={(f) => handleRecordMpuFailure(mpuCourse, f)}
                      onOpenLab={(lab) => handleOpenMpuLab(mpuCourse, lab)}
                      onOpenCalculator={handleOpenMpuCalculator}
                    />
                  )}

                  {activeTab === WorkspaceTab.LABS && (
                    <MpuLabsView
                      course={mpuCourse}
                      activeLab={activeMpuLab}
                      onSelectLab={setMpuLab}
                      onOpenTheory={handleOpenMpuTheory}
                      onSaveNote={handleSaveStudyNote}
                      onOpenNotes={() => setActiveTab(WorkspaceTab.NOTES)}
                      highlightTarget={labHighlightTarget}
                    />
                  )}

                  {activeTab === WorkspaceTab.BENCH && <MpuBenchView course={mpuCourse} />}

                  {activeTab === WorkspaceTab.SOLVER && (
                    <MpuSolverView
                      course={mpuCourse}
                      initialCalcId={mpuRequestedCalcId}
                      masteredExamples={mpuProg.masteredExamples}
                      onToggleMastered={(id) => handleToggleMpuExample(mpuCourse, id)}
                      onRecordSolverFailure={(f) => handleRecordMpuFailure(mpuCourse, f)}
                      highlightTarget={solverHighlightTarget}
                    />
                  )}

                  {activeTab === WorkspaceTab.QUIZ && (
                    <MpuQuizView
                      course={mpuCourse}
                      autoStartMode={mpuAutoStartQuiz}
                      onClearAutoStart={() => setMpuAutoStartQuiz(null)}
                      attempts={mpuProg.quizAttempts}
                      onSaveAttempt={(att) => handleSaveMpuQuizAttempt(mpuCourse, att)}
                    />
                  )}
                </>
              );
            })()}
          </>
        )}
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs text-[var(--text-muted)]">
          <span>
            {(() => {
              const c = COURSE_CATALOG_MAP[activeCourse];
              return `${c.code} ${c.title} (${c.unitsLabel}) · ${c.yearLabel} · Interactive Study & Simulation Lab`;
            })()}
          </span>
          <span>Progress saved locally in your browser</span>
        </div>
      </footer>

      <ConceptPreviewDrawer
        history={previewHistory}
        onClose={() => setPreviewHistory([])}
        onNavigateForward={handleInspectTopic}
        onJumpToHistoryIndex={(idx) => setPreviewHistory((prev) => prev.slice(0, idx + 1))}
        onJumpToCourseTopic={handleJumpToCourseTopic}
        onOpenLab={handleOpenLabFromDrawer}
        onOpenCalculator={handleOpenCalcFromDrawer}
        onOpenKnowledgeGraph={handleOpenKnowledgeGraph}
        isTopicMastered={isTopicMastered}
      />

      <KnowledgeGraphModal
        isOpen={knowledgeGraphOpen}
        initialCourse={knowledgeGraphFocusCourse ?? activeCourse}
        initialTopicId={knowledgeGraphFocusTopicId}
        onClose={() => setKnowledgeGraphOpen(false)}
        onInspectTopic={handleInspectTopic}
        onSwitchCourse={handleSwitchCourse}
        onJumpToCourseTopic={handleJumpToCourseTopic}
      />

      <GlobalSearchModal
        isOpen={globalSearchOpen}
        activeCourse={activeCourse}
        onClose={() => setGlobalSearchOpen(false)}
        onSelectResult={handleSelectGlobalSearchResult}
      />

      <ConfettiShower burst={confettiBurst} />

      {reinforcementMsg && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-in pointer-events-none fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] shadow-sm"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="tabular-nums">{reinforcementMsg}</span>
        </div>
      )}
    </div>
  );
}
