<div align="center">
  <img src="https://img.shields.io/badge/C%2B%2B-17-00599C?style=for-the-badge&logo=c%2B%2B&logoColor=white"/>
  <img src="https://img.shields.io/badge/Platform-Windows%20Win32%20GDI-0078D6?style=for-the-badge&logo=windows&logoColor=white"/>
  <img src="https://img.shields.io/badge/Web-HTML5%20%7C%20CSS3%20%7C%20Vanilla%20JS-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black"/>
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge"/>
</div>

# Maze Solver — Interactive Pathfinding Algorithm Visualizer

An academic, algorithm-focused maze generator and pathfinding visualizer available in two complementary, dependency-free implementations:

1. **Interactive Web Visualizer (`maze_solver_bfs_dfs.html`)**: A standalone HTML5/CSS3/Vanilla JavaScript application using HTML5 Canvas with 6 pathfinding algorithms, 4 maze generators, weighted terrain, interactive cell editing, live playback controls, educational walkthroughs, import/export, and side-by-side benchmarking charts.
2. **Windows Desktop Application (`main.cpp` / `MazeSolver.exe`)**: A lightweight native C++17 Win32 GDI executable with configurable grid sizes, BFS, DFS, A\*, Dijkstra, pause/resume, speed controls, window resizing, and execution metrics—requiring zero external DLLs.

---

## Key Features

### Web Visualizer (`maze_solver_bfs_dfs.html`)
- **Configurable Grid & Deterministic Seeds**: Any grid dimension from `5×5` to `101×101` (presets `15×15` to `75×75`), with reproducible string/numeric seeds (Mulberry32 PRNG).
- **Maze Generation**:
  - **Recursive Backtracking** (perfect maze — unique path between any two cells).
  - **Randomized Prim's Algorithm** (perfect maze).
  - **Randomized Kruskal's Algorithm** using Union-Find (perfect maze).
  - **Random Obstacle & Weighted Maps** (general grids allowing multiple routes or unreachable destinations).
- **Pathfinding Algorithms**:
  - **Breadth-First Search (BFS)**
  - **Depth-First Search (DFS)**
  - **A\* Search** (Manhattan, Octile, Euclidean, Chebyshev heuristics)
  - **Dijkstra's Algorithm**
  - **Greedy Best-First Search**
  - **Bidirectional BFS**
- **Movement Rules**: Toggle between **4-direction (orthogonal)** and **8-direction (diagonal)** movement with corner-cutting prevention across adjacent walls.
- **Weighted Terrain**: Paint **Normal (`1`)**, **Mud (`3`)**, **Water (`5`)**, and **Difficult Terrain (`10`)** to observe how Dijkstra and A\* avoid costly routes compared to unweighted BFS.
- **Interactive Maze Editor**: Click-and-drag wall drawing, cell erasing, relocating Start (`S`) and Destination (`D`), clearing walls, and scattering terrain weights with live grid validation.
- **Animation Controls**: Run, Pause/Resume, Step Forward, Stop/Reset, and variable speed (including Instant reveal) using `requestAnimationFrame` with dirty-cell canvas rendering.
- **Algorithm Comparison & Charts**: Run all 6 algorithms on the identical maze, endpoints, movement rules, and terrain weights, with tabular metrics and horizontal Canvas bar charts.
- **Import / Export & Persistence**: Export maze snapshots as **PNG** or **JSON**, import validated JSON mazes, save/reload mazes in `localStorage`, and export comparison tables as **CSV**.
- **Educational Guide**: Live data-structure, complexity, optimality notes, and highlighted step-by-step search trace.

### C++17 Win32 Desktop (`main.cpp` + `maze_core.hpp`)
- Dependency-free Win32 GDI interface (`user32`, `gdi32`, `kernel32`) with double-buffered rendering and cached GDI brushes.
- Resizable window with dynamic cell scaling.
- Supports **BFS**, **DFS**, **A\***, and **Dijkstra** on `15×15`, `25×25`, `35×35`, and `45×45` grids.
- Interactive wall toggling by clicking cells, pause/resume (`Space`), animation speed stepping (`+`/`-`), and search metrics (`Compute ms`, `Explored`, `Max Frontier`, `Path Steps`).

---

## Technology Stack

| Component | Technologies |
|---|---|
| **Web Frontend** | HTML5, CSS3 Grid/Flexbox, Vanilla ES6+ JavaScript, HTML5 Canvas |
| **Desktop GUI** | C++17, Native Win32 API & GDI |
| **Testing** | Node.js built-in `assert` runner (`tests/maze_tests.js`), C++17 unit test binary (`tests/cpp_tests.cpp`) |

---

## Maze Generation Algorithms

| Generator | Type | Connectivity & Cycles | Notes |
|---|---|---|---|
| **Recursive Backtracking** | Spanning Tree | Connected, acyclic (1 unique path) | Long winding corridors, low branching factor. |
| **Randomized Prim's** | Spanning Tree | Connected, acyclic (1 unique path) | Short dead ends, high branching factor. |
| **Randomized Kruskal's** | Spanning Tree | Connected, acyclic (1 unique path) | Uniform random wall removal via Disjoint Set Union. |
| **Random Obstacle Grid** | Arbitrary Graph | May have multiple paths or no path | Configurable obstacle density (`10%–55%`). |

> Perfect mazes are verified programmatically for full open-cell connectivity and the spanning-tree property ($|E| = |V| - 1$).

---

## Pathfinding Algorithms & Trade-offs

| Algorithm | Data Structure | Time Complexity | Space Complexity | Optimal (Unweighted) | Optimal (Weighted) | Notes |
|---|---|---|---|---|---|---|
| **BFS** | FIFO Queue | $O(V + E)$ | $O(V)$ | Yes | No | Explores uniformly by hop count; ignores terrain weights. |
| **DFS** | LIFO Stack | $O(V + E)$ | $O(V)$ | **No** | **No** | Finds *a* valid path quickly along one branch, often suboptimal. |
| **A\*** | Min-Heap ($f = g + h$) | $O(E \log V)$ | $O(V)$ | Yes* | Yes* | \*Optimal when heuristic $h(n)$ is admissible (e.g., Manhattan for 4-dir, Octile for 8-dir). |
| **Dijkstra** | Min-Heap ($g$) | $O(E \log V)$ | $O(V)$ | Yes | Yes | Expands strictly by accumulated path cost; handles weighted terrain cleanly. |
| **Greedy Best-First** | Min-Heap ($h$) | $O(E \log V)$ | $O(V)$ | **No** | **No** | Prioritizes heuristic proximity only; fast on open maps, can get misled by obstacles/weights. |
| **Bidirectional BFS** | Dual FIFO Queues | $O(b^{d/2})$ | $O(b^{d/2})$ | Yes | No | Expands smallest layer from Start and Destination simultaneously until meeting. |

### How They Differ in Practice
- **BFS vs. DFS**: BFS guarantees the shortest unweighted path by exploring layer by layer, whereas DFS dives deep into a single branch and frequently returns a much longer path on grids with cycles.
- **Dijkstra vs. BFS**: When terrain has varying costs (Mud `3`, Water `5`, Difficult `10`), BFS still takes the fewest squares even if it walks through cost-10 swamps, while Dijkstra finds the minimum total cost route.
- **A\* vs. Dijkstra**: A\* adds an admissible distance heuristic $h(n)$ to Dijkstra's $g(n)$, biasing exploration toward Destination and expanding far fewer nodes while preserving optimality.
- **Greedy Best-First vs. A\***: Greedy ignores $g(n)$ and follows $h(n)$ alone. It often explores fewer cells than A\* on simple maps, but makes non-optimal detours around concave walls and ignores terrain weights.

---

## Performance Metrics Definitions

- **Search Compute Time (`ms`)**: Pure algorithm execution time measured via `performance.now()` (Web) or `std::chrono::high_resolution_clock` (C++), completely separate from animation playback.
- **Visualization Time (`ms`)**: Elapsed animation duration during progressive playback.
- **Total Completion Time (`ms`)**: Search compute time + visualization duration.
- **Nodes Explored**: Cells popped from the queue/stack/heap and expanded.
- **Nodes Discovered**: Distinct cells seen and added to the frontier.
- **Max Frontier Size**: Peak number of entries held simultaneously in the frontier data structure.
- **Path Length**: Number of movement steps (edges) from Start to Destination (`0` when Start = Destination).
- **Path Cost**: Sum of traversed cell weights (scaled by $\sqrt{2}$ for diagonal steps in 8-direction mode).

---

## Installation & Execution

### Web Version
No build step or server is required:
1. Open [maze_solver_bfs_dfs.html](maze_solver_bfs_dfs.html) directly in any modern browser (Chrome, Edge, Firefox, Safari).
2. Or serve locally with any static server, e.g.:
   ```bash
   python -m http.server 8080
   ```
   and visit `http://localhost:8080/maze_solver_bfs_dfs.html`.

### Windows Desktop Version (C++17)
- **Prebuilt**: Double-click `MazeSolver.exe`.
- **Build from Source (MinGW-w64 / MSYS2)**:
  Double-click `build.bat` or run:
  ```bash
  g++ -std=c++17 -O2 -mwindows -o MazeSolver.exe main.cpp -luser32 -lgdi32 -lkernel32
  ```

---

## Keyboard Shortcuts

### Web Visualizer
| Key | Action |
|---|---|
| `B` | Run BFS |
| `D` | Run DFS |
| `A` | Run A\* Search |
| `J` | Run Dijkstra's Algorithm |
| `G` | Run Greedy Best-First Search |
| `I` | Run Bidirectional BFS |
| `R` | Generate New Maze |
| `Space` | Pause / Resume Animation |
| `Enter` | Run Currently Selected Algorithm |
| `N` | Step Forward (1 event) |
| `Q` / `C` | Stop & Clear Search |

### C++17 Desktop App
| Key | Action |
|---|---|
| `B` | Run BFS |
| `D` | Run DFS |
| `A` | Run A\* Search |
| `I` | Run Dijkstra's Algorithm |
| `R` | Generate New Maze |
| `Space` | Pause / Resume |
| `+` / `-` (or `]` / `[`) | Increase / Decrease Animation Speed |
| `G` (or `1`–`4`) | Cycle / Select Grid Size (`15×15`, `25×25`, `35×35`, `45×45`) |
| `C` | Clear Search |
| `Q` | Quit |

---

## Screenshots

### Desktop (Win32 GDI)
<img width="1187" height="749" alt="MazeSolver Desktop Screenshot" src="https://github.com/user-attachments/assets/ed8e8d70-d6ba-4f34-b254-73486a17779a" />

---

## Testing

### JavaScript Test Suite (17 tests covering Phases 3–12)
```bash
node tests/maze_tests.js
```
Validates maze connectivity, perfect-maze spanning-tree invariants, even-dimension handling, deterministic seeds, BFS/DFS/A\*/Dijkstra/Greedy/Bidirectional path validity and optimality, weighted terrain detours, unreachable targets, `start === end`, invalid dimensions/endpoints, JSON import validation, and multi-algorithm comparison consistency.

### C++17 Test Suite
```bash
g++ -std=c++17 -O2 -Wall -Wextra tests/cpp_tests.cpp -o tests/cpp_tests.exe
./tests/cpp_tests.exe
```

---

## Limitations & Future Improvements
- **Browser Timer Resolution**: Sub-millisecond JS `performance.now()` readings may be rounded/clamped by browsers (typically 5–100 µs) for very small grids (`15×15`).
- **Desktop Feature Scope**: The native Win32 app intentionally stays compact (4 algorithms, unweighted orthogonal movement) compared to the full web laboratory.
- **Future Ideas**: Jump Point Search (JPS), Iterative Deepening A\* (IDA\*), maze-generation step-by-step animation, and side-by-side dual-canvas split comparison.

---

## Author
Sabeeh Ahsan
