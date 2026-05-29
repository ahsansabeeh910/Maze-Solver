<div align="center">
<img src="https://img.shields.io/badge/C%2B%2B-17-00599C?style=for-the-badge&logo=c%2B%2B&logoColor=white"/>
<img src="https://img.shields.io/badge/Platform-Windows-0078D6?style=for-the-badge&logo=windows&logoColor=white"/>
<img src="https://img.shields.io/badge/API-Win32%20GDI-lightgrey?style=for-the-badge&logo=microsoft&logoColor=white"/>
<img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge"/>

# Maze Solver — Windows (Pure Win32, No Dependencies)

A graphical maze solver built with C++17 and the native Win32 GDI API.
**No SDL2, no extra DLLs — just double-click MazeSolver.exe and run.**

## Controls
| Key / Button   | Action            |
|----------------|-------------------|
| `B` / BFS btn  | Run BFS (shortest path) |
| `D` / DFS btn  | Run DFS           |
| `R` / Generate | New random maze   |
| `Q` / Quit btn | Exit              |

## Color Guide
- ⬛ Black = wall
- ⬜ Light gray = open passage
- 🟩 Green = start (top-left)
- 🟥 Red = end (bottom-right)
- 🔵 Dark teal = explored cells
- 🟡 Yellow = solution path

## Running
Just double-click `MazeSolver.exe`. No install needed.

## Building from Source (Windows)

### Option A — MSYS2 (recommended)
1. Install MSYS2: https://www.msys2.org/
2. Open "MSYS2 MinGW 64-bit" terminal
3. `pacman -S mingw-w64-x86_64-gcc`
4. Double-click `build.bat` or run:
   ```
   g++ -std=c++17 -O2 -mwindows -o MazeSolver.exe main.cpp -luser32 -lgdi32 -lkernel32
   ```

### Option B — Visual Studio 2019/2022
1. Create a new "Empty C++ Project"
2. Add `main.cpp`
3. Project Properties → Linker → System → SubSystem = **Windows**
4. Build and run

### Option C — CMake + MinGW
```bash
cmake -G "MinGW Makefiles" -DCMAKE_BUILD_TYPE=Release .
cmake --build .
```
## Screenshots

<img width="1187" height="749" alt="Screenshot 2026-05-29 030540" src="https://github.com/user-attachments/assets/ed8e8d70-d6ba-4f34-b254-73486a17779a" />

## Algorithm Details

### Maze Generation
Recursive backtracker (DFS-based). Produces a **perfect maze** — exactly
one path between any two cells, always solvable.

### BFS
Breadth-first search. Explores level by level using a queue.
Guarantees the **shortest path**.

### DFS
Depth-first search. Explores deep using a stack.
Finds *a* valid path, usually longer than BFS.

## Author
Sabeeh Ahsan
