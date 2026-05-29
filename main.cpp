#define WIN32_LEAN_AND_MEAN
#define UNICODE
#include <windows.h>
#include <vector>
#include <queue>
#include <stack>
#include <string>
#include <algorithm>
#include <random>
#include <chrono>

// ─── Constants ────────────────────────────────────────────────────────────────
static const int ROWS   = 25;
static const int COLS   = 25;
static const int CELL   = 22;
static const int MAZE_X = 20;
static const int MAZE_Y = 20;
static const int SIDE_X = MAZE_X + COLS * CELL + 20;
static const int WIN_W  = SIDE_X + 210 + 16;
static const int WIN_H  = ROWS * CELL + MAZE_Y * 2 + 36;

static const int BTN_W  = 190;
static const int BTN_H  = 44;
static const int BTN_GAP= 12;
static const int BTN_X  = SIDE_X + 8;
static int BTN_Y[4];

#define C_BG       RGB(26, 26, 26)
#define C_SIDEBAR  RGB(40, 40, 40)
#define C_WALL     RGB(0,  0,  0)
#define C_PASSAGE  RGB(204,204,204)
#define C_VISITED  RGB(55, 71, 79)
#define C_PATH     RGB(255,235,59)
#define C_START    RGB(76, 175,80)
#define C_END      RGB(244,67, 54)
#define C_BFS_BTN  RGB(33, 150,243)
#define C_DFS_BTN  RGB(124,58, 237)
#define C_GEN_BTN  RGB(34, 163,73)
#define C_QUIT_BTN RGB(192,57, 43)
#define C_WHITE    RGB(255,255,255)
#define C_STATS    RGB(210,210,210)
#define C_FOOT_BG  RGB(17, 17, 17)
#define C_FOOTER   RGB(170,170,170)

struct Cell { bool wall=true, visited=false, path=false; };

static std::vector<std::vector<Cell>> grid;
static std::string algo   = "BFS";
static int  pathLen       = 0;
static bool solving       = false;
static std::vector<std::pair<int,int>> visitOrder;
static std::vector<std::pair<int,int>> finalPath;
static size_t animIdx     = 0;
static bool   showPath    = false;
static std::mt19937 rng((unsigned)std::chrono::steady_clock::now().time_since_epoch().count());

static HWND  g_hwnd    = nullptr;
static HFONT g_fontBtn = nullptr;
static HFONT g_fontSm  = nullptr;

#define TIMER_ANIM 1
#define ANIM_SPEED 5
#define TICK_MS    16

// ─── Maze + solvers ──────────────────────────────────────────────────────────
static void generateMaze() {
    solving = false;
    if (g_hwnd) KillTimer(g_hwnd, TIMER_ANIM);
    visitOrder.clear(); finalPath.clear();
    animIdx=0; showPath=false; pathLen=0;
    grid.assign(ROWS, std::vector<Cell>(COLS));
    std::stack<std::pair<int,int>> stk;
    grid[1][1].wall = false;
    stk.push({1,1});
    while (!stk.empty()) {
        auto [r,c] = stk.top();
        std::vector<std::pair<int,int>> nb;
        for (auto [dr,dc] : std::vector<std::pair<int,int>>{{-2,0},{2,0},{0,-2},{0,2}}) {
            int nr=r+dr, nc=c+dc;
            if (nr>0&&nr<ROWS-1&&nc>0&&nc<COLS-1&&grid[nr][nc].wall)
                nb.push_back({nr,nc});
        }
        if (nb.empty()) { stk.pop(); continue; }
        std::shuffle(nb.begin(),nb.end(),rng);
        auto [nr,nc]=nb[0];
        grid[nr][nc].wall=false;
        grid[r+(nr-r)/2][c+(nc-c)/2].wall=false;
        stk.push({nr,nc});
    }
}

static void clearSearch() {
    KillTimer(g_hwnd, TIMER_ANIM);
    for (auto& row:grid) for (auto& cell:row){cell.visited=false;cell.path=false;}
    visitOrder.clear(); finalPath.clear();
    animIdx=0; showPath=false; pathLen=0; solving=false;
}

static std::vector<std::pair<int,int>> reconstruct(
    const std::vector<std::vector<std::pair<int,int>>>& prev, int er, int ec)
{
    std::vector<std::pair<int,int>> p;
    int r=er,c=ec;
    while (r!=-1){p.push_back({r,c});auto[pr,pc]=prev[r][c];r=pr;c=pc;}
    std::reverse(p.begin(),p.end());
    return p;
}

static void startBFS() {
    clearSearch(); algo="BFS"; solving=true;
    int sr=1,sc=1,er=ROWS-2,ec=COLS-2;
    std::vector<std::vector<bool>> seen(ROWS,std::vector<bool>(COLS,false));
    std::vector<std::vector<std::pair<int,int>>> prev(ROWS,
        std::vector<std::pair<int,int>>(COLS,{-1,-1}));
    std::queue<std::pair<int,int>> q;
    q.push({sr,sc}); seen[sr][sc]=true; bool found=false;
    while (!q.empty()){
        auto [r,c]=q.front(); q.pop();
        visitOrder.push_back({r,c});
        if (r==er&&c==ec){found=true;break;}
        for (auto [dr,dc]:std::vector<std::pair<int,int>>{{-1,0},{1,0},{0,-1},{0,1}}){
            int nr=r+dr,nc=c+dc;
            if (nr>=0&&nr<ROWS&&nc>=0&&nc<COLS&&!seen[nr][nc]&&!grid[nr][nc].wall)
                {seen[nr][nc]=true;prev[nr][nc]={r,c};q.push({nr,nc});}
        }
    }
    if (found) finalPath=reconstruct(prev,er,ec);
    SetTimer(g_hwnd,TIMER_ANIM,TICK_MS,nullptr);
}

static void startDFS() {
    clearSearch(); algo="DFS"; solving=true;
    int sr=1,sc=1,er=ROWS-2,ec=COLS-2;
    std::vector<std::vector<bool>> seen(ROWS,std::vector<bool>(COLS,false));
    std::vector<std::vector<std::pair<int,int>>> prev(ROWS,
        std::vector<std::pair<int,int>>(COLS,{-1,-1}));
    std::stack<std::pair<int,int>> stk;
    stk.push({sr,sc}); seen[sr][sc]=true; bool found=false;
    while (!stk.empty()){
        auto [r,c]=stk.top(); stk.pop();
        visitOrder.push_back({r,c});
        if (r==er&&c==ec){found=true;break;}
        for (auto [dr,dc]:std::vector<std::pair<int,int>>{{-1,0},{1,0},{0,-1},{0,1}}){
            int nr=r+dr,nc=c+dc;
            if (nr>=0&&nr<ROWS&&nc>=0&&nc<COLS&&!seen[nr][nc]&&!grid[nr][nc].wall)
                {seen[nr][nc]=true;prev[nr][nc]={r,c};stk.push({nr,nc});}
        }
    }
    if (found) finalPath=reconstruct(prev,er,ec);
    SetTimer(g_hwnd,TIMER_ANIM,TICK_MS,nullptr);
}

// ─── Drawing ─────────────────────────────────────────────────────────────────
static void fillRect(HDC hdc,int x,int y,int w,int h,COLORREF col){
    HBRUSH br=CreateSolidBrush(col);
    RECT rc={x,y,x+w,y+h};
    FillRect(hdc,&rc,br);
    DeleteObject(br);
}

static void drawBtn(HDC hdc,int x,int y,int w,int h,COLORREF bg,const wchar_t* lbl){
    fillRect(hdc,x,y,w,h,bg);
    HPEN pen=CreatePen(PS_SOLID,1,RGB(80,80,80));
    HPEN op=(HPEN)SelectObject(hdc,pen);
    HBRUSH nb=(HBRUSH)GetStockObject(NULL_BRUSH);
    HBRUSH ob=(HBRUSH)SelectObject(hdc,nb);
    Rectangle(hdc,x,y,x+w,y+h);
    SelectObject(hdc,op); SelectObject(hdc,ob); DeleteObject(pen);
    HFONT old=(HFONT)SelectObject(hdc,g_fontBtn);
    SetTextColor(hdc,C_WHITE); SetBkMode(hdc,TRANSPARENT);
    RECT rc={x,y,x+w,y+h};
    DrawTextW(hdc,lbl,-1,&rc,DT_CENTER|DT_VCENTER|DT_SINGLELINE);
    SelectObject(hdc,old);
}

static void drawTxt(HDC hdc,int x,int y,const wchar_t* t,COLORREF col,HFONT f){
    HFONT old=(HFONT)SelectObject(hdc,f);
    SetTextColor(hdc,col); SetBkMode(hdc,TRANSPARENT);
    TextOutW(hdc,x,y,t,(int)wcslen(t));
    SelectObject(hdc,old);
}

static void paintAll(HDC hdc){
    fillRect(hdc,0,0,WIN_W,WIN_H,C_BG);
    fillRect(hdc,SIDE_X-8,0,WIN_W-(SIDE_X-8),WIN_H,C_SIDEBAR);

    // Maze border
    fillRect(hdc,MAZE_X-2,MAZE_Y-2,COLS*CELL+4,ROWS*CELL+4,RGB(10,10,10));

    // Cells
    for (int r=0;r<ROWS;r++) for (int c=0;c<COLS;c++){
        int x=MAZE_X+c*CELL, y=MAZE_Y+r*CELL;
        COLORREF col;
        if      (r==1&&c==1)            col=C_START;
        else if (r==ROWS-2&&c==COLS-2)  col=C_END;
        else if (grid[r][c].path)       col=C_PATH;
        else if (grid[r][c].visited)    col=C_VISITED;
        else if (grid[r][c].wall)       col=C_WALL;
        else                            col=C_PASSAGE;
        fillRect(hdc,x,y,CELL-1,CELL-1,col);
    }

    // Buttons
    drawBtn(hdc,BTN_X,BTN_Y[0],BTN_W,BTN_H,C_BFS_BTN, L"B   BFS");
    drawBtn(hdc,BTN_X,BTN_Y[1],BTN_W,BTN_H,C_DFS_BTN, L"D   DFS");
    drawBtn(hdc,BTN_X,BTN_Y[2],BTN_W,BTN_H,C_GEN_BTN, L"R   Generate");
    drawBtn(hdc,BTN_X,BTN_Y[3],BTN_W,BTN_H,C_QUIT_BTN,L"Q   Quit");

    // Stats
    int sx=BTN_X, sy=BTN_Y[3]+BTN_H+24;
    wchar_t buf[64];
    swprintf(buf,64,L"Rows : %d",ROWS);         drawTxt(hdc,sx,sy,      buf,C_STATS,g_fontSm);
    swprintf(buf,64,L"Cols : %d",COLS);          drawTxt(hdc,sx,sy+22,   buf,C_STATS,g_fontSm);
    swprintf(buf,64,L"Algorithm : %hs",algo.c_str()); drawTxt(hdc,sx,sy+44,buf,C_STATS,g_fontSm);
    swprintf(buf,64,L"Path Length : %d",pathLen); drawTxt(hdc,sx,sy+66,  buf,C_STATS,g_fontSm);

    // Footer
    int fy=WIN_H-30;
    fillRect(hdc,0,fy,WIN_W,30,C_FOOT_BG);
    drawTxt(hdc,MAZE_X,fy+8,
        L"B : BFS    D : DFS    R : New Maze    Q : Quit",
        C_FOOTER,g_fontSm);
}

// ─── Window Proc ─────────────────────────────────────────────────────────────
LRESULT CALLBACK WndProc(HWND hwnd,UINT msg,WPARAM wp,LPARAM lp){
    switch(msg){
    case WM_CREATE:
        g_hwnd=hwnd;
        generateMaze();
        return 0;

    case WM_TIMER:
        if (wp==TIMER_ANIM){
            if (!solving){KillTimer(hwnd,TIMER_ANIM);break;}
            for (int s=0;s<ANIM_SPEED&&animIdx<visitOrder.size();s++,animIdx++){
                auto [r,c]=visitOrder[animIdx]; grid[r][c].visited=true;
            }
            if (animIdx>=visitOrder.size()&&!showPath){
                showPath=true;
                for (auto [r,c]:finalPath) grid[r][c].path=true;
                pathLen=(int)finalPath.size();
                solving=false; KillTimer(hwnd,TIMER_ANIM);
            }
            InvalidateRect(hwnd,nullptr,FALSE);
        }
        return 0;

    case WM_PAINT:{
        PAINTSTRUCT ps;
        HDC hdc=BeginPaint(hwnd,&ps);
        HDC mem=CreateCompatibleDC(hdc);
        HBITMAP bmp=CreateCompatibleBitmap(hdc,WIN_W,WIN_H);
        HBITMAP old=(HBITMAP)SelectObject(mem,bmp);
        paintAll(mem);
        BitBlt(hdc,0,0,WIN_W,WIN_H,mem,0,0,SRCCOPY);
        SelectObject(mem,old); DeleteObject(bmp); DeleteDC(mem);
        EndPaint(hwnd,&ps);
        return 0;
    }

    case WM_KEYDOWN:
        switch(wp){
            case 'B': startBFS(); InvalidateRect(hwnd,nullptr,FALSE); break;
            case 'D': startDFS(); InvalidateRect(hwnd,nullptr,FALSE); break;
            case 'R': generateMaze(); InvalidateRect(hwnd,nullptr,FALSE); break;
            case 'Q': DestroyWindow(hwnd); break;
        }
        return 0;

    case WM_LBUTTONDOWN:{
        int mx=LOWORD(lp), my=HIWORD(lp);
        auto hit=[&](int i){
            return mx>=BTN_X&&mx<BTN_X+BTN_W&&my>=BTN_Y[i]&&my<BTN_Y[i]+BTN_H;
        };
        if (hit(0)){startBFS();InvalidateRect(hwnd,nullptr,FALSE);}
        if (hit(1)){startDFS();InvalidateRect(hwnd,nullptr,FALSE);}
        if (hit(2)){generateMaze();InvalidateRect(hwnd,nullptr,FALSE);}
        if (hit(3)){DestroyWindow(hwnd);}
        return 0;
    }

    case WM_DESTROY:
        PostQuitMessage(0); return 0;
    }
    return DefWindowProcW(hwnd,msg,wp,lp);
}

// ─── WinMain ─────────────────────────────────────────────────────────────────
int WINAPI WinMain(HINSTANCE hInst,HINSTANCE,LPSTR,int){
    BTN_Y[0]=MAZE_Y;
    BTN_Y[1]=BTN_Y[0]+BTN_H+BTN_GAP;
    BTN_Y[2]=BTN_Y[1]+BTN_H+BTN_GAP;
    BTN_Y[3]=BTN_Y[2]+BTN_H+BTN_GAP;

    g_fontBtn=CreateFontW(18,0,0,0,FW_BOLD,0,0,0,
        DEFAULT_CHARSET,OUT_DEFAULT_PRECIS,CLIP_DEFAULT_PRECIS,
        CLEARTYPE_QUALITY,FIXED_PITCH|FF_MODERN,L"Courier New");
    g_fontSm=CreateFontW(14,0,0,0,FW_NORMAL,0,0,0,
        DEFAULT_CHARSET,OUT_DEFAULT_PRECIS,CLIP_DEFAULT_PRECIS,
        CLEARTYPE_QUALITY,FIXED_PITCH|FF_MODERN,L"Courier New");

    WNDCLASSEXW wc={};
    wc.cbSize        = sizeof(wc);
    wc.lpfnWndProc   = WndProc;
    wc.hInstance     = hInst;
    wc.hCursor       = LoadCursor(nullptr,IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_WINDOW+1);
    wc.lpszClassName = L"MazeSolverClass";
    wc.hIcon         = LoadIcon(nullptr,IDI_APPLICATION);
    RegisterClassExW(&wc);

    RECT rc={0,0,WIN_W,WIN_H};
    AdjustWindowRect(&rc,WS_OVERLAPPED|WS_CAPTION|WS_SYSMENU|WS_MINIMIZEBOX,FALSE);

    HWND hwnd=CreateWindowExW(0,L"MazeSolverClass",L"Maze Solver",
        WS_OVERLAPPED|WS_CAPTION|WS_SYSMENU|WS_MINIMIZEBOX,
        CW_USEDEFAULT,CW_USEDEFAULT,rc.right-rc.left,rc.bottom-rc.top,
        nullptr,nullptr,hInst,nullptr);
    ShowWindow(hwnd,SW_SHOW);
    UpdateWindow(hwnd);

    MSG msg;
    while(GetMessageW(&msg,nullptr,0,0)){
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    DeleteObject(g_fontBtn);
    DeleteObject(g_fontSm);
    return (int)msg.wParam;
}
