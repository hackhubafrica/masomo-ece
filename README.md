# masomo-ece

[![Deploy to GitHub Pages](https://github.com/hackhubafrica/masomo-ece/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/hackhubafrica/masomo-ece/actions/workflows/deploy.yml)

An interactive **Electrical, Computer Engineering & STEM Simulation Workbench** built for hands-on visual learning across ten undergraduate courses—combining real-time physics and hardware simulations, D3/Three.js visualizations, step-by-step numerical solvers, timed CAT/exam quizzes, and Markdown study notes sync in a zero-backend static web app.

---

## GitHub About Metadata (Copy-Ready)

**Repository Name:** `masomo-ece`

**About Description (262 chars — fits GitHub's 350-char limit):**
> Interactive ECE & STEM simulation workbench covering 10 engineering and math courses: signal processing, control systems, power grids, microprocessors, Wallace-tree/tensor silicon labs, Linux kernel call-graph tracing, DSA/OOP benches, and Markdown study sync.

**Recommended GitHub Topics:**
`ece` `electrical-engineering` `stem-education` `simulation` `digital-communications` `control-systems` `microprocessors` `digital-logic` `linux-kernel` `react` `typescript` `vite` `d3js` `threejs` `tailwindcss`

---

## Course Workspaces Included

| Year | Code | Course Title | Interactive Workbenches & Simulators |
| :--- | :--- | :--- | :--- |
| **1st Year** | `TEC 101` | Basic Engineering Mathematics I | Partial fractions, quadratics, rational & logic benches, formula solver, timed quizzes |
| **1st Year** | `TEC 103` | Basic Engineering Mathematics II | Complex exponentials, Euler identities, calculus & L'Hôpital solvers, math labs |
| **3rd Year** | `ECE 341` | Electromagnetic Waves | Wave propagation labs, Maxwell & skin-depth equations bench, derivations & solvers |
| **3rd Year** | `ECE 382` | Microprocessor Systems | Z80 hardware bench, ISA theory, timing solver, 6-T FinFET/Wallace Tree/Tensor Core lab |
| **3rd Year** | `COE 362` | Data Structures & Algorithms | Interactive DSA visualizations, storage bench, C++/Java analysis & algorithm notes |
| **3rd Year** | `COE 363` | Object-Oriented Programming | Tri-language OOP lab bench, polymorphism/design comparisons & worked examples |
| **4th Year** | `ECE 423` | Digital Communication Systems | Signal & modulation simulation labs, practical bench, step-by-step solvers, CAT quizzes |
| **4th Year** | `ECE 433` | Control System II | PID anti-windup, Bode compensator, state-space canonical & observer labs, op-amp bench |
| **4th Year** | `ECE 471` | Electric Power Systems II | Transmission lines, per-unit solver, power bench & stability simulations |
| **4th Year** | `ECE 481` | Microprocessor Interfacing | Hardware interfacing labs, 3:2 Wallace Tree & Tensor Core lab, Linux Kernel D3 Call-Graph Tracer |

---

## Featured Technical Capabilities

- **Silicon Arithmetic & AI Hardware Lab (`ECE 382` / `ECE 481`)**: Step from 6-transistor FinFET AND cells and half/full adders through 4/8-bit array multipliers, an interactive **3:2 Wallace Tree compressor tournament bracket** with real-time carry/sum propagation, 5-stage pipelining, `4×4` & `16×16×8` Tensor Cores, and ExaFLOP cluster scaling.
- **Linux Kernel Source & Call Graph Tracer (`ECE 481`)**: Explore Linux subsystems with D3 spring-physics dependency graphs, node pulse/minimap navigation, `.config` symbol/dependency validator, full-text subsystem & syscall search, mock syscall unit-test runner, and SVG/DOT/PDF/JSON export.
- **Unified Study Workflow**: Global keyboard-accessible search across all 10 courses, Study Sprint tracker, Flashcard decks, Weak Topics tracker, Light/Dark theme, and a Markdown Notes editor supporting local folder sync and browser-side GitHub repository push/pull.

---

## Static Hosting on GitHub Pages

`masomo-ece` is **100% client-side** (no backend server required). All simulations, solvers, quizzes, and saved progress run in the browser and persist to `localStorage`, while optional GitHub Notes synchronization talks directly to the GitHub REST API from your browser session.

### 1. Rename Your Repository to `masomo-ece`

1. Open your existing repository on GitHub and go to **Settings → General → Repository name**.
2. Rename `ECE-423` to **`masomo-ece`** and save.
3. Update your local or AI Studio GitHub sync connection to point to `<your-username>/masomo-ece`.

### 2. Enable GitHub Pages Deployment

This repository includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which builds with `GITHUB_PAGES=true` (setting Vite's base path to `/masomo-ece/`):

1. Push your changes to the `main` branch.
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Once the workflow finishes, your static workbench will be live at:
   `https://<your-username>.github.io/masomo-ece/`

> **Using a custom domain?** If you attach a custom domain served at `/`, omit `GITHUB_PAGES=true` or set `base: '/'` in `vite.config.ts`.

---

## Local Development

```bash
# Install dependencies
npm install

# Start the development server on http://localhost:3000
npm run dev

# Type-check with TypeScript
npm run lint

# Build production static bundle (dist/)
npm run build

# Build production static bundle for GitHub Pages subpath (/masomo-ece/)
GITHUB_PAGES=true npm run build
```

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4
- **Visualizations & Export**: D3.js, Three.js, Recharts, Lucide Icons, jsPDF
- **Fonts**: Plus Jakarta Sans, DM Sans, IBM Plex Mono
