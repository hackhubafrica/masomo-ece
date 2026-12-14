---
id: note-ee-dsa-structures
course: coe362
topicId: dsa-multi-linked
title: Essential Data Structures for Electrical Engineers
tags: [ring-buffer, sparse-matrix, isr-safe, exam-core]
isHighlighted: true
createdAt: 1765312620000
updatedAt: 1765312620000
---
## Core Data Structures Every Electrical Engineer Must Master

| Data Structure | Primary EE Application | Complexity / Memory Note |
| --- | --- | --- |
| **Circular (Ring) Buffer** | ADC/DAC streaming, UART/SPI DMA | ==Zero `malloc()`, deterministic `O(1)` enqueue/dequeue== |
| **Bitmasks & Lookup Tables** | MCU registers, CRC, fixed-point `sin`/`cos` | `O(1)` hardware bit ops without FPU overhead |
| **Sparse Graphs & Matrices (CSR/CSC)** | Power grid $Y_{\text{bus}}/Z_{\text{bus}}$, SPICE nodal nets | ==Avoids `O(V^2)` dense memory blowup (95%+ zeros)== |
| **Heaps / Priority Queues** | RTOS task scheduling, discrete-event sims | `O(log n)` extract-min / earliest-deadline dispatch |
| **Stacks & Queues** | ISR nesting, netlist parsing, BFS/DFS | `O(1)` LIFO call frames & FIFO packet queues |
| **Trees (Huffman, Kd-Tree, Segment)** | Source coding (ECE 423), PCB/VLSI layout | `O(log n)` telemetry range queries & prefix codes |
| **Hash Tables** | MAC/routing tables, symbol & state caches | `O(1)` average lookup on huge datasets |

### Key Hardware Takeaway
- ==Never allocate dynamic heap memory inside an interrupt service routine (ISR); use fixed-size ring buffers or static memory pools.==
- In power systems (`ECE 471`) and circuit simulation, **multi-linked sparse matrices** and **adjacency lists** let you solve 10,000+ bus networks where dense matrices crash.
