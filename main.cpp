#define WIN32_LEAN_AND_MEAN
#define UNICODE
#include <windows.h>
#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <random>
#include <string>
#include <vector>

#include "maze_core.hpp"

using maze_core::AlgoType;
using maze_core::Cell;
using maze_core::Pos;
using maze_core::SearchMetrics;
using maze_core::SearchOutput;

// ─── Layout & Theme Constants ─────────────────────────────────────────────────
static const int kGridPresets[] = {15, 25, 35, 45};
static const int kSpeedPresets[] = {1, 2, 5, 10, 25, 60};
static const int kSidebarW = 236;
static const int kMargin = 16;
static const int kFooterH = 30;
static const int kBtnH = 32;
static const int kBtnGap = 7;

#define TIMER_ANIM 1
#define TICK_MS 16

struct Theme {
    HBRUSH bg = nullptr;
    HBRUSH sidebar = nullptr;
    HBRUSH wall = nullptr;
    HBRUSH passage = nullptr;
    HBRUSH visited = nullptr;
    HBRUSH path = nullptr;
    HBRUSH start = nullptr;
    HBRUSH end = nullptr;
    HBRUSH footBg = nullptr;
    HBRUSH borderDark = nullptr;
    HBRUSH btnBfs = nullptr;
    HBRUSH btnDfs = nullptr;
    HBRUSH btnAstar = nullptr;
    HBRUSH btnDijkstra = nullptr;
    HBRUSH btnGen = nullptr;
    HBRUSH btnCtrl = nullptr;
    HBRUSH btnQuit = nullptr;
    HPEN btnBorder = nullptr;
    HFONT fontBtn = nullptr;
    HFONT fontSm = nullptr;

    void init() {
        bg          = CreateSolidBrush(RGB(20, 24, 30));
        sidebar     = CreateSolidBrush(RGB(28, 34, 43));
        wall        = CreateSolidBrush(RGB(11, 14, 18));
        passage     = CreateSolidBrush(RGB(214, 222, 232));
        visited     = CreateSolidBrush(RGB(63, 81, 102));
        path        = CreateSolidBrush(RGB(250, 204, 21));
        start       = CreateSolidBrush(RGB(34, 197, 94));
        end         = CreateSolidBrush(RGB(244, 63, 94));
        footBg      = CreateSolidBrush(RGB(13, 17, 23));
        borderDark  = CreateSolidBrush(RGB(8, 10, 14));
        btnBfs      = CreateSolidBrush(RGB(2, 132, 199));
        btnDfs      = CreateSolidBrush(RGB(124, 58, 237));
        btnAstar    = CreateSolidBrush(RGB(202, 138, 4));
        btnDijkstra = CreateSolidBrush(RGB(16, 185, 129));
        btnGen      = CreateSolidBrush(RGB(21, 128, 61));
        btnCtrl     = CreateSolidBrush(RGB(51, 65, 85));
        btnQuit     = CreateSolidBrush(RGB(185, 28, 28));
        btnBorder   = CreatePen(PS_SOLID, 1, RGB(71, 85, 105));

        fontBtn = CreateFontW(15, 0, 0, 0, FW_BOLD, 0, 0, 0,
            DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
            CLEARTYPE_QUALITY, DEFAULT_PITCH | FF_SWISS, L"Segoe UI");
        fontSm = CreateFontW(13, 0, 0, 0, FW_NORMAL, 0, 0, 0,
            DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
            CLEARTYPE_QUALITY, FIXED_PITCH | FF_MODERN, L"Consolas");
    }

    void destroy() {
        HBRUSH brushes[] = {
            bg, sidebar, wall, passage, visited, path, start, end, footBg, borderDark,
            btnBfs, btnDfs, btnAstar, btnDijkstra, btnGen, btnCtrl, btnQuit
        };
        for (HBRUSH b : brushes) {
            if (b) DeleteObject(b);
        }
        if (btnBorder) DeleteObject(btnBorder);
        if (fontBtn) DeleteObject(fontBtn);
        if (fontSm) DeleteObject(fontSm);
    }
};

struct ButtonRect {
    RECT rc;
    const wchar_t* label;
    HBRUSH brush;
    int id;
};

// ─── Global Application State ─────────────────────────────────────────────────
static Theme g_theme;
static HWND g_hwnd = nullptr;
static int g_clientW = 840;
static int g_clientH = 630;
static int g_presetIdx = 1; // 25x25
static int g_speedIdx = 2;  // 5 cells/tick
static int g_rows = 25;
static int g_cols = 25;
static int g_cellSize = 22;
static int g_mazeX = kMargin;
static int g_mazeY = kMargin;

static std::vector<std::vector<Cell>> g_grid;
static Pos g_start{1, 1};
static Pos g_end{23, 23};
static AlgoType g_algo = AlgoType::BFS;
static std::string g_statusText = "Idle";
static SearchOutput g_searchOut;
static size_t g_animIdx = 0;
static bool g_solving = false;
static bool g_paused = false;
static bool g_showPath = false;
static std::vector<ButtonRect> g_buttons;
static std::mt19937 g_rng(static_cast<unsigned>(
    std::chrono::steady_clock::now().time_since_epoch().count()));

// ─── Layout & Helpers ─────────────────────────────────────────────────────────
static void updateLayout() {
    int availW = std::max(200, g_clientW - kSidebarW - kMargin * 3);
    int availH = std::max(200, g_clientH - kFooterH - kMargin * 2);
    g_cellSize = std::max(6, std::min(availW / g_cols, availH / g_rows));

    int mazeW = g_cols * g_cellSize;
    int mazeH = g_rows * g_cellSize;
    g_mazeX = kMargin + std::max(0, (availW - mazeW) / 2);
    g_mazeY = kMargin + std::max(0, (availH - mazeH) / 2);

    int sideX = g_clientW - kSidebarW;
    int bx = sideX + 14;
    int bw = kSidebarW - 28;
    int by = kMargin;

    g_buttons.clear();
    auto addBtn = [&](int id, const wchar_t* lbl, HBRUSH br) {
        g_buttons.push_back({{bx, by, bx + bw, by + kBtnH}, lbl, br, id});
        by += kBtnH + kBtnGap;
    };
    auto addPair = [&](int id1, const wchar_t* l1, HBRUSH b1, int id2, const wchar_t* l2, HBRUSH b2) {
        int hw = (bw - 6) / 2;
        g_buttons.push_back({{bx, by, bx + hw, by + kBtnH}, l1, b1, id1});
        g_buttons.push_back({{bx + hw + 6, by, bx + bw, by + kBtnH}, l2, b2, id2});
        by += kBtnH + kBtnGap;
    };

    addPair(1, L"B  BFS", g_theme.btnBfs, 2, L"D  DFS", g_theme.btnDfs);
    addPair(3, L"A  A*", g_theme.btnAstar, 4, L"I  Dijkstra", g_theme.btnDijkstra);
    addBtn(5, L"R  Generate Maze", g_theme.btnGen);
    addPair(6, L"Space  Pause", g_theme.btnCtrl, 7, L"C  Clear", g_theme.btnCtrl);
    addPair(8, L"G  Size", g_theme.btnCtrl, 9, L"+/-  Speed", g_theme.btnCtrl);
    addBtn(10, L"Q  Quit", g_theme.btnQuit);
}

static void stopTimer() {
    if (g_hwnd) KillTimer(g_hwnd, TIMER_ANIM);
}

static void clearSearch() {
    stopTimer();
    maze_core::clearSearchMarks(g_grid);
    g_searchOut = SearchOutput{};
    g_animIdx = 0;
    g_solving = false;
    g_paused = false;
    g_showPath = false;
    g_statusText = "Idle";
}

static void generateMaze() {
    clearSearch();
    g_rows = kGridPresets[g_presetIdx];
    g_cols = kGridPresets[g_presetIdx];
    g_start = maze_core::defaultStart();
    g_end = maze_core::defaultEnd(g_rows, g_cols);
    g_grid = maze_core::generateRecursiveBacktracker(g_rows, g_cols, g_rng);
    updateLayout();
}

static void startSolver(AlgoType algo) {
    clearSearch();
    g_algo = algo;
    g_searchOut = maze_core::runSearch(g_grid, g_start, g_end, algo);
    g_solving = true;
    g_paused = false;
    g_statusText = "Running";
    SetTimer(g_hwnd, TIMER_ANIM, TICK_MS, nullptr);
}

static void togglePause() {
    if (!g_solving) return;
    g_paused = !g_paused;
    if (g_paused) {
        stopTimer();
        g_statusText = "Paused";
    } else {
        g_statusText = "Running";
        SetTimer(g_hwnd, TIMER_ANIM, TICK_MS, nullptr);
    }
}

static void cycleGridSize() {
    g_presetIdx = (g_presetIdx + 1) % 4;
    generateMaze();
}

static void cycleSpeed(int delta) {
    int count = static_cast<int>(sizeof(kSpeedPresets) / sizeof(kSpeedPresets[0]));
    g_speedIdx = std::max(0, std::min(count - 1, g_speedIdx + delta));
}

// ─── Painting ─────────────────────────────────────────────────────────────────
static void drawBtn(HDC hdc, const ButtonRect& btn) {
    FillRect(hdc, &btn.rc, btn.brush);
    HPEN op = static_cast<HPEN>(SelectObject(hdc, g_theme.btnBorder));
    HBRUSH ob = static_cast<HBRUSH>(SelectObject(hdc, GetStockObject(NULL_BRUSH)));
    Rectangle(hdc, btn.rc.left, btn.rc.top, btn.rc.right, btn.rc.bottom);
    SelectObject(hdc, op);
    SelectObject(hdc, ob);

    HFONT oldF = static_cast<HFONT>(SelectObject(hdc, g_theme.fontBtn));
    SetTextColor(hdc, RGB(255, 255, 255));
    SetBkMode(hdc, TRANSPARENT);
    RECT textRc = btn.rc;
    const wchar_t* lbl = btn.label;
    if (btn.id == 6 && g_paused) lbl = L"Space  Resume";
    DrawTextW(hdc, lbl, -1, &textRc, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    SelectObject(hdc, oldF);
}

static void drawTextLine(HDC hdc, int x, int y, const wchar_t* txt, COLORREF col, HFONT font) {
    HFONT old = static_cast<HFONT>(SelectObject(hdc, font));
    SetTextColor(hdc, col);
    SetBkMode(hdc, TRANSPARENT);
    TextOutW(hdc, x, y, txt, static_cast<int>(wcslen(txt)));
    SelectObject(hdc, old);
}

static void paintAll(HDC hdc) {
    RECT fullRc{0, 0, g_clientW, g_clientH};
    FillRect(hdc, &fullRc, g_theme.bg);

    int sideX = g_clientW - kSidebarW;
    RECT sideRc{sideX, 0, g_clientW, g_clientH - kFooterH};
    FillRect(hdc, &sideRc, g_theme.sidebar);

    RECT borderRc{
        g_mazeX - 2,
        g_mazeY - 2,
        g_mazeX + g_cols * g_cellSize + 2,
        g_mazeY + g_rows * g_cellSize + 2
    };
    FillRect(hdc, &borderRc, g_theme.borderDark);

    int gap = g_cellSize > 8 ? 1 : 0;
    for (int r = 0; r < g_rows; ++r) {
        for (int c = 0; c < g_cols; ++c) {
            int x = g_mazeX + c * g_cellSize;
            int y = g_mazeY + r * g_cellSize;
            RECT cellRc{x, y, x + g_cellSize - gap, y + g_cellSize - gap};

            HBRUSH br = g_theme.passage;
            if (r == g_start.r && c == g_start.c)       br = g_theme.start;
            else if (r == g_end.r && c == g_end.c)      br = g_theme.end;
            else if (g_grid[r][c].path)                 br = g_theme.path;
            else if (g_grid[r][c].visited)              br = g_theme.visited;
            else if (g_grid[r][c].wall)                 br = g_theme.wall;

            FillRect(hdc, &cellRc, br);
        }
    }

    for (const ButtonRect& btn : g_buttons) {
        drawBtn(hdc, btn);
    }

    int sx = sideX + 14;
    int sy = g_buttons.empty() ? kMargin : g_buttons.back().rc.bottom + 18;
    wchar_t buf[96];
    COLORREF statCol = RGB(218, 224, 234);

    swprintf(buf, 96, L"Grid       : %d x %d", g_rows, g_cols);
    drawTextLine(hdc, sx, sy, buf, statCol, g_theme.fontSm);

    swprintf(buf, 96, L"Algorithm  : %hs", maze_core::algoName(g_algo));
    drawTextLine(hdc, sx, sy + 20, buf, statCol, g_theme.fontSm);

    swprintf(buf, 96, L"Status     : %hs", g_statusText.c_str());
    drawTextLine(hdc, sx, sy + 40, buf, statCol, g_theme.fontSm);

    swprintf(buf, 96, L"Compute    : %.3f ms", g_searchOut.metrics.computeTimeMs);
    drawTextLine(hdc, sx, sy + 60, buf, statCol, g_theme.fontSm);

    swprintf(buf, 96, L"Explored   : %d", g_searchOut.metrics.nodesExplored);
    drawTextLine(hdc, sx, sy + 80, buf, statCol, g_theme.fontSm);

    swprintf(buf, 96, L"Max Front  : %d", g_searchOut.metrics.maxFrontier);
    drawTextLine(hdc, sx, sy + 100, buf, statCol, g_theme.fontSm);

    swprintf(buf, 96, L"Path Steps : %d", g_showPath ? g_searchOut.metrics.pathLength : 0);
    drawTextLine(hdc, sx, sy + 120, buf, statCol, g_theme.fontSm);

    swprintf(buf, 96, L"Anim Speed : %d cells/tick", kSpeedPresets[g_speedIdx]);
    drawTextLine(hdc, sx, sy + 140, buf, statCol, g_theme.fontSm);

    int fy = g_clientH - kFooterH;
    RECT footRc{0, fy, g_clientW, g_clientH};
    FillRect(hdc, &footRc, g_theme.footBg);
    drawTextLine(
        hdc,
        kMargin,
        fy + 8,
        L"B:BFS  D:DFS  A:A*  I:Dijkstra  R:Maze  Space:Pause  G:Size  +/-:Speed  Click:Wall  Q:Quit",
        RGB(160, 174, 192),
        g_theme.fontSm);
}

// ─── Window Proc ─────────────────────────────────────────────────────────────
LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    switch (msg) {
    case WM_CREATE:
        g_hwnd = hwnd;
        generateMaze();
        return 0;

    case WM_GETMINMAXINFO: {
        MINMAXINFO* mmi = reinterpret_cast<MINMAXINFO*>(lp);
        mmi->ptMinTrackSize.x = 680;
        mmi->ptMinTrackSize.y = 520;
        return 0;
    }

    case WM_SIZE:
        g_clientW = std::max(1, static_cast<int>(LOWORD(lp)));
        g_clientH = std::max(1, static_cast<int>(HIWORD(lp)));
        updateLayout();
        InvalidateRect(hwnd, nullptr, FALSE);
        return 0;

    case WM_TIMER:
        if (wp == TIMER_ANIM) {
            if (!g_solving || g_paused) {
                stopTimer();
                break;
            }
            int speed = kSpeedPresets[g_speedIdx];
            for (int s = 0; s < speed && g_animIdx < g_searchOut.visitOrder.size(); ++s, ++g_animIdx) {
                Pos p = g_searchOut.visitOrder[g_animIdx];
                g_grid[p.r][p.c].visited = true;
            }
            if (g_animIdx >= g_searchOut.visitOrder.size() && !g_showPath) {
                g_showPath = true;
                for (const Pos& p : g_searchOut.finalPath) {
                    g_grid[p.r][p.c].path = true;
                }
                g_solving = false;
                g_statusText = g_searchOut.metrics.found ? "Path Found" : "No Path";
                stopTimer();
            }
            InvalidateRect(hwnd, nullptr, FALSE);
        }
        return 0;

    case WM_PAINT: {
        PAINTSTRUCT ps;
        HDC hdc = BeginPaint(hwnd, &ps);
        HDC mem = CreateCompatibleDC(hdc);
        HBITMAP bmp = CreateCompatibleBitmap(hdc, g_clientW, g_clientH);
        HBITMAP old = static_cast<HBITMAP>(SelectObject(mem, bmp));
        paintAll(mem);
        BitBlt(hdc, 0, 0, g_clientW, g_clientH, mem, 0, 0, SRCCOPY);
        SelectObject(mem, old);
        DeleteObject(bmp);
        DeleteDC(mem);
        EndPaint(hwnd, &ps);
        return 0;
    }

    case WM_KEYDOWN:
        switch (wp) {
        case 'B': startSolver(AlgoType::BFS); InvalidateRect(hwnd, nullptr, FALSE); break;
        case 'D': startSolver(AlgoType::DFS); InvalidateRect(hwnd, nullptr, FALSE); break;
        case 'A': startSolver(AlgoType::ASTAR); InvalidateRect(hwnd, nullptr, FALSE); break;
        case 'I': startSolver(AlgoType::DIJKSTRA); InvalidateRect(hwnd, nullptr, FALSE); break;
        case 'R': generateMaze(); InvalidateRect(hwnd, nullptr, FALSE); break;
        case 'C': clearSearch(); InvalidateRect(hwnd, nullptr, FALSE); break;
        case 'G': cycleGridSize(); InvalidateRect(hwnd, nullptr, FALSE); break;
        case VK_SPACE: togglePause(); InvalidateRect(hwnd, nullptr, FALSE); break;
        case VK_OEM_PLUS:
        case VK_ADD:
        case VK_OEM_6: // ']'
            cycleSpeed(1); InvalidateRect(hwnd, nullptr, FALSE); break;
        case VK_OEM_MINUS:
        case VK_SUBTRACT:
        case VK_OEM_4: // '['
            cycleSpeed(-1); InvalidateRect(hwnd, nullptr, FALSE); break;
        case '1': g_presetIdx = 0; generateMaze(); InvalidateRect(hwnd, nullptr, FALSE); break;
        case '2': g_presetIdx = 1; generateMaze(); InvalidateRect(hwnd, nullptr, FALSE); break;
        case '3': g_presetIdx = 2; generateMaze(); InvalidateRect(hwnd, nullptr, FALSE); break;
        case '4': g_presetIdx = 3; generateMaze(); InvalidateRect(hwnd, nullptr, FALSE); break;
        case 'Q': DestroyWindow(hwnd); break;
        }
        return 0;

    case WM_LBUTTONDOWN: {
        int mx = LOWORD(lp);
        int my = HIWORD(lp);
        for (const ButtonRect& btn : g_buttons) {
            if (mx >= btn.rc.left && mx < btn.rc.right && my >= btn.rc.top && my < btn.rc.bottom) {
                switch (btn.id) {
                case 1: startSolver(AlgoType::BFS); break;
                case 2: startSolver(AlgoType::DFS); break;
                case 3: startSolver(AlgoType::ASTAR); break;
                case 4: startSolver(AlgoType::DIJKSTRA); break;
                case 5: generateMaze(); break;
                case 6: togglePause(); break;
                case 7: clearSearch(); break;
                case 8: cycleGridSize(); break;
                case 9: cycleSpeed(g_speedIdx + 1 >= 6 ? -g_speedIdx : 1); break;
                case 10: DestroyWindow(hwnd); return 0;
                }
                InvalidateRect(hwnd, nullptr, FALSE);
                return 0;
            }
        }
        // Toggle wall if clicked inside maze grid
        if (mx >= g_mazeX && my >= g_mazeY) {
            int c = (mx - g_mazeX) / g_cellSize;
            int r = (my - g_mazeY) / g_cellSize;
            if (r > 0 && r < g_rows - 1 && c > 0 && c < g_cols - 1) {
                Pos clicked{r, c};
                if (clicked != g_start && clicked != g_end) {
                    clearSearch();
                    g_grid[r][c].wall = !g_grid[r][c].wall;
                    InvalidateRect(hwnd, nullptr, FALSE);
                }
            }
        }
        return 0;
    }

    case WM_DESTROY:
        stopTimer();
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}

// ─── WinMain ─────────────────────────────────────────────────────────────────
int WINAPI WinMain(HINSTANCE hInst, HINSTANCE, LPSTR, int) {
    g_theme.init();

    WNDCLASSEXW wc{};
    wc.cbSize        = sizeof(wc);
    wc.lpfnWndProc   = WndProc;
    wc.hInstance     = hInst;
    wc.hCursor       = LoadCursor(nullptr, IDC_ARROW);
    wc.hbrBackground = g_theme.bg;
    wc.lpszClassName = L"MazeSolverClass";
    wc.hIcon         = LoadIcon(nullptr, IDI_APPLICATION);
    RegisterClassExW(&wc);

    RECT rc{0, 0, g_clientW, g_clientH};
    AdjustWindowRect(&rc, WS_OVERLAPPEDWINDOW, FALSE);

    HWND hwnd = CreateWindowExW(
        0,
        L"MazeSolverClass",
        L"Maze Solver (C++17 Win32)",
        WS_OVERLAPPEDWINDOW,
        CW_USEDEFAULT,
        CW_USEDEFAULT,
        rc.right - rc.left,
        rc.bottom - rc.top,
        nullptr,
        nullptr,
        hInst,
        nullptr);
    ShowWindow(hwnd, SW_SHOW);
    UpdateWindow(hwnd);

    MSG msg;
    while (GetMessageW(&msg, nullptr, 0, 0)) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    g_theme.destroy();
    return static_cast<int>(msg.wParam);
}
