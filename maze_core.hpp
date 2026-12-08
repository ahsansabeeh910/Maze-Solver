#pragma once

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <limits>
#include <queue>
#include <random>
#include <stack>
#include <string>
#include <utility>
#include <vector>

namespace maze_core {

struct Cell {
    bool wall = true;
    bool visited = false;
    bool path = false;
    int weight = 1;
};

struct Pos {
    int r = 0;
    int c = 0;
    bool operator==(const Pos& o) const { return r == o.r && c == o.c; }
    bool operator!=(const Pos& o) const { return !(*this == o); }
};

enum class AlgoType {
    BFS,
    DFS,
    ASTAR,
    DIJKSTRA
};

inline const char* algoName(AlgoType algo) {
    switch (algo) {
        case AlgoType::BFS:      return "BFS";
        case AlgoType::DFS:      return "DFS";
        case AlgoType::ASTAR:    return "A*";
        case AlgoType::DIJKSTRA: return "Dijkstra";
    }
    return "BFS";
}

struct SearchMetrics {
    bool found = false;
    double computeTimeMs = 0.0;
    int nodesExplored = 0;
    int nodesDiscovered = 0;
    int maxFrontier = 0;
    int pathLength = 0; // number of edges (steps)
    double pathCost = 0.0;
};

struct SearchOutput {
    SearchMetrics metrics;
    std::vector<Pos> visitOrder;
    std::vector<Pos> finalPath;
};

inline bool inBounds(int r, int c, int rows, int cols) {
    return r >= 0 && r < rows && c >= 0 && c < cols;
}

inline Pos defaultStart() { return {1, 1}; }

inline Pos defaultEnd(int rows, int cols) {
    int er = (rows % 2 == 1) ? rows - 2 : rows - 3;
    int ec = (cols % 2 == 1) ? cols - 2 : cols - 3;
    return {std::max(1, er), std::max(1, ec)};
}

inline std::vector<std::vector<Cell>> generateRecursiveBacktracker(int rows, int cols, std::mt19937& rng) {
    std::vector<std::vector<Cell>> grid(rows, std::vector<Cell>(cols));
    int maxR = (rows % 2 == 1) ? rows - 2 : rows - 3;
    int maxC = (cols % 2 == 1) ? cols - 2 : cols - 3;

    std::array<Pos, 4> dirs = {{{-2, 0}, {2, 0}, {0, -2}, {0, 2}}};
    std::stack<Pos> stk;
    grid[1][1].wall = false;
    stk.push({1, 1});

    while (!stk.empty()) {
        Pos cur = stk.top();
        std::shuffle(dirs.begin(), dirs.end(), rng);
        bool carved = false;
        for (const Pos& d : dirs) {
            int nr = cur.r + d.r;
            int nc = cur.c + d.c;
            if (nr >= 1 && nr <= maxR && nc >= 1 && nc <= maxC && grid[nr][nc].wall) {
                grid[nr][nc].wall = false;
                grid[cur.r + d.r / 2][cur.c + d.c / 2].wall = false;
                stk.push({nr, nc});
                carved = true;
                break;
            }
        }
        if (!carved) stk.pop();
    }
    return grid;
}

inline void clearSearchMarks(std::vector<std::vector<Cell>>& grid) {
    for (auto& row : grid) {
        for (auto& cell : row) {
            cell.visited = false;
            cell.path = false;
        }
    }
}

inline std::vector<Pos> reconstructPath(const std::vector<int>& prev, int startIdx, int endIdx, int cols) {
    std::vector<Pos> path;
    int cur = endIdx;
    while (cur != -1) {
        path.push_back({cur / cols, cur % cols});
        if (cur == startIdx) break;
        cur = prev[cur];
    }
    std::reverse(path.begin(), path.end());
    return path;
}

inline SearchOutput runSearch(const std::vector<std::vector<Cell>>& grid, Pos start, Pos end, AlgoType algo) {
    SearchOutput out;
    int rows = static_cast<int>(grid.size());
    if (rows < 3 || grid[0].empty()) return out;
    int cols = static_cast<int>(grid[0].size());

    if (!inBounds(start.r, start.c, rows, cols) || !inBounds(end.r, end.c, rows, cols) ||
        grid[start.r][start.c].wall || grid[end.r][end.c].wall) {
        return out;
    }

    if (start == end) {
        out.metrics.found = true;
        out.metrics.nodesExplored = 1;
        out.metrics.nodesDiscovered = 1;
        out.metrics.maxFrontier = 1;
        out.finalPath = {start};
        out.visitOrder = {start};
        return out;
    }

    static constexpr std::array<Pos, 4> kDirs = {{{-1, 0}, {1, 0}, {0, -1}, {0, 1}}};
    int total = rows * cols;
    int startIdx = start.r * cols + start.c;
    int endIdx = end.r * cols + end.c;

    auto t0 = std::chrono::high_resolution_clock::now();

    if (algo == AlgoType::BFS || algo == AlgoType::DFS) {
        std::vector<uint8_t> seen(total, 0);
        std::vector<int> prev(total, -1);

        if (algo == AlgoType::BFS) {
            std::queue<int> q;
            q.push(startIdx);
            seen[startIdx] = 1;
            out.metrics.nodesDiscovered = 1;
            out.metrics.maxFrontier = 1;

            while (!q.empty()) {
                int cur = q.front();
                q.pop();
                int r = cur / cols, c = cur % cols;
                out.visitOrder.push_back({r, c});
                out.metrics.nodesExplored++;
                if (cur == endIdx) {
                    out.metrics.found = true;
                    break;
                }
                for (const Pos& d : kDirs) {
                    int nr = r + d.r, nc = c + d.c;
                    if (inBounds(nr, nc, rows, cols) && !grid[nr][nc].wall) {
                        int nIdx = nr * cols + nc;
                        if (!seen[nIdx]) {
                            seen[nIdx] = 1;
                            prev[nIdx] = cur;
                            q.push(nIdx);
                            out.metrics.nodesDiscovered++;
                        }
                    }
                }
                out.metrics.maxFrontier = std::max(out.metrics.maxFrontier, static_cast<int>(q.size()));
            }
        } else {
            std::stack<int> stk;
            stk.push(startIdx);
            seen[startIdx] = 1;
            out.metrics.nodesDiscovered = 1;
            out.metrics.maxFrontier = 1;

            while (!stk.empty()) {
                int cur = stk.top();
                stk.pop();
                int r = cur / cols, c = cur % cols;
                out.visitOrder.push_back({r, c});
                out.metrics.nodesExplored++;
                if (cur == endIdx) {
                    out.metrics.found = true;
                    break;
                }
                for (const Pos& d : kDirs) {
                    int nr = r + d.r, nc = c + d.c;
                    if (inBounds(nr, nc, rows, cols) && !grid[nr][nc].wall) {
                        int nIdx = nr * cols + nc;
                        if (!seen[nIdx]) {
                            seen[nIdx] = 1;
                            prev[nIdx] = cur;
                            stk.push(nIdx);
                            out.metrics.nodesDiscovered++;
                        }
                    }
                }
                out.metrics.maxFrontier = std::max(out.metrics.maxFrontier, static_cast<int>(stk.size()));
            }
        }

        if (out.metrics.found) {
            out.finalPath = reconstructPath(prev, startIdx, endIdx, cols);
        }
    } else {
        // A* or Dijkstra using min-heap priority queue
        bool useHeuristic = (algo == AlgoType::ASTAR);
        constexpr double INF = std::numeric_limits<double>::infinity();
        std::vector<double> dist(total, INF);
        std::vector<uint8_t> closed(total, 0);
        std::vector<uint8_t> discovered(total, 0);
        std::vector<int> prev(total, -1);

        struct PQItem {
            double f;
            double h;
            double g;
            int idx;
            bool operator>(const PQItem& o) const {
                if (f != o.f) return f > o.f;
                return h > o.h;
            }
        };
        std::priority_queue<PQItem, std::vector<PQItem>, std::greater<PQItem>> pq;

        auto manhattan = [&](int r, int c) -> double {
            return static_cast<double>(std::abs(r - end.r) + std::abs(c - end.c));
        };

        double h0 = useHeuristic ? manhattan(start.r, start.c) : 0.0;
        dist[startIdx] = 0.0;
        discovered[startIdx] = 1;
        out.metrics.nodesDiscovered = 1;
        pq.push({h0, h0, 0.0, startIdx});
        out.metrics.maxFrontier = 1;

        while (!pq.empty()) {
            PQItem top = pq.top();
            pq.pop();
            if (top.g > dist[top.idx] || closed[top.idx]) continue;
            closed[top.idx] = 1;

            int r = top.idx / cols, c = top.idx % cols;
            out.visitOrder.push_back({r, c});
            out.metrics.nodesExplored++;
            if (top.idx == endIdx) {
                out.metrics.found = true;
                break;
            }

            for (const Pos& d : kDirs) {
                int nr = r + d.r, nc = c + d.c;
                if (!inBounds(nr, nc, rows, cols) || grid[nr][nc].wall) continue;
                int nIdx = nr * cols + nc;
                if (closed[nIdx]) continue;

                double w = static_cast<double>(std::max(1, grid[nr][nc].weight));
                double ng = top.g + w;
                if (ng < dist[nIdx]) {
                    dist[nIdx] = ng;
                    prev[nIdx] = top.idx;
                    if (!discovered[nIdx]) {
                        discovered[nIdx] = 1;
                        out.metrics.nodesDiscovered++;
                    }
                    double nh = useHeuristic ? manhattan(nr, nc) : 0.0;
                    pq.push({ng + nh, nh, ng, nIdx});
                }
            }
            out.metrics.maxFrontier = std::max(out.metrics.maxFrontier, static_cast<int>(pq.size()));
        }

        if (out.metrics.found) {
            out.finalPath = reconstructPath(prev, startIdx, endIdx, cols);
        }
    }

    auto t1 = std::chrono::high_resolution_clock::now();
    out.metrics.computeTimeMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

    if (out.metrics.found && !out.finalPath.empty()) {
        out.metrics.pathLength = static_cast<int>(out.finalPath.size()) - 1;
        double cost = 0.0;
        for (size_t i = 1; i < out.finalPath.size(); ++i) {
            const Pos& p = out.finalPath[i];
            cost += static_cast<double>(std::max(1, grid[p.r][p.c].weight));
        }
        out.metrics.pathCost = cost;
    }

    return out;
}

inline bool verifyPerfectMaze(const std::vector<std::vector<Cell>>& grid) {
    int rows = static_cast<int>(grid.size());
    if (rows < 3 || grid[0].empty()) return false;
    int cols = static_cast<int>(grid[0].size());

    static constexpr std::array<Pos, 4> kDirs = {{{-1, 0}, {1, 0}, {0, -1}, {0, 1}}};
    int openCount = 0;
    int degreeSum = 0;
    Pos first{-1, -1};

    for (int r = 0; r < rows; ++r) {
        for (int c = 0; c < cols; ++c) {
            if (!grid[r][c].wall) {
                openCount++;
                if (first.r == -1) first = {r, c};
                for (const Pos& d : kDirs) {
                    int nr = r + d.r, nc = c + d.c;
                    if (inBounds(nr, nc, rows, cols) && !grid[nr][nc].wall) degreeSum++;
                }
            }
        }
    }
    if (openCount == 0) return false;
    int edges = degreeSum / 2;

    std::vector<std::vector<uint8_t>> seen(rows, std::vector<uint8_t>(cols, 0));
    std::queue<Pos> q;
    q.push(first);
    seen[first.r][first.c] = 1;
    int reached = 0;
    while (!q.empty()) {
        Pos cur = q.front();
        q.pop();
        reached++;
        for (const Pos& d : kDirs) {
            int nr = cur.r + d.r, nc = cur.c + d.c;
            if (inBounds(nr, nc, rows, cols) && !seen[nr][nc] && !grid[nr][nc].wall) {
                seen[nr][nc] = 1;
                q.push({nr, nc});
            }
        }
    }
    return reached == openCount && edges == openCount - 1;
}

inline bool verifyPath(const std::vector<std::vector<Cell>>& grid, const std::vector<Pos>& path, Pos start, Pos end) {
    if (path.empty()) return false;
    if (path.front() != start || path.back() != end) return false;
    int rows = static_cast<int>(grid.size());
    int cols = static_cast<int>(grid[0].size());
    for (size_t i = 0; i < path.size(); ++i) {
        if (!inBounds(path[i].r, path[i].c, rows, cols) || grid[path[i].r][path[i].c].wall) return false;
        if (i > 0) {
            int dist = std::abs(path[i].r - path[i - 1].r) + std::abs(path[i].c - path[i - 1].c);
            if (dist != 1) return false;
        }
    }
    return true;
}

} // namespace maze_core
