---
id: note-ee-dsa-algorithms
course: coe362
topicId: dsa-asymptotic
title: Essential EE Algorithms & Large-Dataset Optimization
tags: [fft, graph-algorithms, competitive-dsa, numerical-methods]
isHighlighted: true
createdAt: 1765312640000
updatedAt: 1765312640000
---
## Core Algorithms & Competitive Optimization Takeaways

### 1. Numerical Linear Algebra & Root-Finding
- **LU Decomposition, Gaussian Elimination, Newton–Raphson, Conjugate Gradient**
- Powers AC power flow convergence, WLS state estimation, and nonlinear circuit solvers.

### 2. Fast Fourier Transform (FFT) & Convolution
- ==Reduces spectral analysis from `O(N^2)` DFT to `O(N log N)` divide-and-conquer.==
- Backbone of OFDM, modulation, harmonic distortion analysis, and motor diagnostics.

### 3. Graph Traversals, Shortest Paths & Topological Sort
- **BFS / DFS**, **Dijkstra**, **Kruskal / Prim (MST)**, **Union-Find (DSU)**, **Topological Sort**
- Used for grid island/fault isolation, critical-path Static Timing Analysis (STA) in VLSI, and minimum-cable routing.

### 4. Dynamic Programming (DP) & Greedy Algorithms
- **Viterbi Decoding** (DP on a trellis for noisy channels), **Huffman Coding** (greedy), and **Kalman Filtering** (recursive optimal estimation).

### 5. Competitive Programming Connection (Code Jam / Hacker Cup / TopCoder)
- ==When handling huge datasets (`N >= 10^5`), replacing an `O(N^2)` scan with `O(N log N)` sorting/binary search, heaps, sparse graphs, or DP determines whether a solver finishes in milliseconds or times out.==
- That exact same asymptotic discipline keeps **real-time embedded DSP** and **large power-grid contingency solvers** within strict timing budgets.
