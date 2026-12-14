import { StudyNote } from '../types/notes';

export const STUDY_NOTES_STORAGE_KEY = 'ece_study_notes_v1';
const STUDY_NOTES_SEED_FLAG_KEY = 'ece_study_notes_seeded_v1';

export const SEEDED_EE_DSA_NOTES: StudyNote[] = [
  {
    id: 'note-ee-dsa-language',
    course: 'coe362',
    topicId: 'dsa-adt-abstraction',
    title: 'Which Language Should an Electrical Engineer Master for DSA?',
    tags: ['cpp', 'embedded-c', 'python', 'career-guide'],
    isHighlighted: true,
    sourcePath: 'notes/coe362-ee-language-choice.md',
    createdAt: 1765312600000,
    updatedAt: 1765312600000,
    content: `## Which Language Should an Electrical Engineer Use?

For an electrical engineer, DSA requirements span **two worlds**: deterministic hardware/firmware execution and large-dataset algorithmic optimization.

### 1. C++ (Best Primary Language for DSA & Speed)
- ==C++ gives you low-level memory control (pointers, cache locality, bit-level ops) alongside the STL (\`vector\`, \`priority_queue\`, \`unordered_map\`).==
- Dominant language for **competitive programming / handling huge datasets** (Code Jam, Hacker Cup, TopCoder), **EDA/SPICE circuit simulators**, robotics/control loops, and high-speed DSP.

### 2. C (Mandatory for Embedded & Bare-Metal Hardware)
- ==Bare-metal microcontrollers, RTOS firmware, interrupt service routines (ISRs), and hardware drivers run in C.==
- Practicing linked lists, ring buffers, and memory allocators in C first builds intuition for pointers, stack vs. heap limits, and fixed-memory safety without garbage collection.

### 3. Python (Essential Companion for Power, DSP & Scripting)
- Ideal for rapid prototyping once you know the underlying complexity: \`NumPy\`, \`SciPy\`, \`pandapower\`, \`PyPSA\`, and \`GridCal\`.
- Use Python for grid modeling, test automation, and visualization—not tight real-time MCU loops.

> ==Recommended Path: Learn pointer & memory fundamentals in C, master competitive/large-dataset DSA in C++, and pair with Python for engineering simulation.==`,
  },
  {
    id: 'note-ee-dsa-structures',
    course: 'coe362',
    topicId: 'dsa-multi-linked',
    title: 'Essential Data Structures for Electrical Engineers',
    tags: ['ring-buffer', 'sparse-matrix', 'isr-safe', 'exam-core'],
    isHighlighted: true,
    sourcePath: 'notes/coe362-ee-data-structures.md',
    createdAt: 1765312620000,
    updatedAt: 1765312620000,
    content: `## Core Data Structures Every Electrical Engineer Must Master

| Data Structure | Primary EE Application | Complexity / Memory Note |
| --- | --- | --- |
| **Circular (Ring) Buffer** | ADC/DAC streaming, UART/SPI DMA | ==Zero \`malloc()\`, deterministic \`O(1)\` enqueue/dequeue== |
| **Bitmasks & Lookup Tables** | MCU registers, CRC, fixed-point \`sin\`/\`cos\` | \`O(1)\` hardware bit ops without FPU overhead |
| **Sparse Graphs & Matrices (CSR/CSC)** | Power grid Y_bus/Z_bus, SPICE nodal nets | ==Avoids \`O(V^2)\` dense memory blowup (95%+ zeros)== |
| **Heaps / Priority Queues** | RTOS task scheduling, discrete-event sims | \`O(log n)\` extract-min / earliest-deadline dispatch |
| **Stacks & Queues** | ISR nesting, netlist parsing, BFS/DFS | \`O(1)\` LIFO call frames & FIFO packet queues |
| **Trees (Huffman, Kd-Tree, Segment)** | Source coding (ECE 423), PCB/VLSI layout | \`O(log n)\` telemetry range queries & prefix codes |
| **Hash Tables** | MAC/routing tables, symbol & state caches | \`O(1)\` average lookup on huge datasets |

### Key Hardware Takeaway
- ==Never allocate dynamic heap memory inside an interrupt service routine (ISR); use fixed-size ring buffers or static memory pools.==
- In power systems (\`ECE 471\`) and circuit simulation, **multi-linked sparse matrices** and **adjacency lists** let you solve 10,000+ bus networks where dense matrices crash.`,
  },
  {
    id: 'note-ee-dsa-algorithms',
    course: 'coe362',
    topicId: 'dsa-asymptotic',
    title: 'Essential EE Algorithms & Large-Dataset Optimization',
    tags: ['fft', 'graph-algorithms', 'competitive-dsa', 'numerical-methods'],
    isHighlighted: true,
    sourcePath: 'notes/coe362-ee-algorithms-competitive.md',
    createdAt: 1765312640000,
    updatedAt: 1765312640000,
    content: `## Core Algorithms & Competitive Optimization Takeaways

### 1. Numerical Linear Algebra & Root-Finding
- **LU Decomposition, Gaussian Elimination, Newton–Raphson, Conjugate Gradient**
- Powers AC power flow convergence, WLS state estimation, and nonlinear circuit solvers.

### 2. Fast Fourier Transform (FFT) & Convolution
- ==Reduces spectral analysis from \`O(N^2)\` DFT to \`O(N log N)\` divide-and-conquer.==
- Backbone of OFDM, modulation, harmonic distortion analysis, and motor diagnostics.

### 3. Graph Traversals, Shortest Paths & Topological Sort
- **BFS / DFS**, **Dijkstra**, **Kruskal / Prim (MST)**, **Union-Find (DSU)**, **Topological Sort**
- Used for grid island/fault isolation, critical-path Static Timing Analysis (STA) in VLSI, and minimum-cable routing.

### 4. Dynamic Programming (DP) & Greedy Algorithms
- **Viterbi Decoding** (DP on a trellis for noisy channels), **Huffman Coding** (greedy), and **Kalman Filtering** (recursive optimal estimation).

### 5. Competitive Programming Connection (Code Jam / Hacker Cup / TopCoder)
- ==When handling huge datasets (\`N >= 10^5\`), replacing an \`O(N^2)\` scan with \`O(N log N)\` sorting/binary search, heaps, sparse graphs, or DP determines whether a solver finishes in milliseconds or times out.==
- That exact same asymptotic discipline keeps **real-time embedded DSP** and **large power-grid contingency solvers** within strict timing budgets.`,
  },
];

export function loadStudyNotes(): StudyNote[] {
  try {
    const raw = window.localStorage.getItem(STUDY_NOTES_STORAGE_KEY);
    const alreadySeeded = window.localStorage.getItem(STUDY_NOTES_SEED_FLAG_KEY) === '1';

    const seededTagMap = new Map(
      SEEDED_EE_DSA_NOTES.map((seed) => [seed.id, seed.tags ?? []])
    );

    let existing: StudyNote[] = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        existing = parsed
          .filter(
            (item): item is StudyNote =>
              Boolean(item) &&
              typeof item.id === 'string' &&
              typeof item.course === 'string' &&
              typeof item.topicId === 'string' &&
              typeof item.title === 'string' &&
              typeof item.content === 'string' &&
              typeof item.createdAt === 'number' &&
              typeof item.updatedAt === 'number'
          )
          .map((item) => ({
            ...item,
            tags: Array.isArray(item.tags)
              ? item.tags.filter((t): t is string => typeof t === 'string')
              : seededTagMap.get(item.id) ?? [],
          }));
      }
    }

    if (!alreadySeeded) {
      const existingIds = new Set(existing.map((n) => n.id));
      const merged = [
        ...existing,
        ...SEEDED_EE_DSA_NOTES.filter((seed) => !existingIds.has(seed.id)),
      ];
      window.localStorage.setItem(STUDY_NOTES_STORAGE_KEY, JSON.stringify(merged));
      window.localStorage.setItem(STUDY_NOTES_SEED_FLAG_KEY, '1');
      return merged;
    }

    return existing;
  } catch {
    return SEEDED_EE_DSA_NOTES;
  }
}

export function saveStudyNotes(notes: StudyNote[]): void {
  try {
    window.localStorage.setItem(STUDY_NOTES_STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // Ignore localStorage quota failures cleanly
  }
}

export function mergeIncomingNotes(
  current: StudyNote[],
  incoming: StudyNote[]
): StudyNote[] {
  const byId = new Map<string, StudyNote>();
  for (const note of current) {
    byId.set(note.id, note);
  }
  for (const note of incoming) {
    const prev = byId.get(note.id);
    if (!prev || note.updatedAt >= prev.updatedAt) {
      byId.set(note.id, note);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}
