@echo off
REM Build script for MazeSolver on Windows using MinGW-w64
REM Requires: g++ with C++17 support (MinGW-w64 or MSYS2)

set OUT=MazeSolver.exe

echo Compiling %OUT% ...
g++ -std=c++17 -O2 -mwindows -o %OUT% main.cpp -luser32 -lgdi32 -lkernel32

if %ERRORLEVEL% == 0 (
    echo.
    echo Build successful! Run %OUT% to launch the maze solver.
) else (
    echo.
    echo Build FAILED. Make sure g++ (MinGW-w64) is installed and in your PATH.
    echo Download MSYS2: https://www.msys2.org/
    echo Then run: pacman -S mingw-w64-x86_64-gcc
)
pause
