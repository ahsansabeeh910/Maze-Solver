#include <cassert>
#include <cmath>
#include <iostream>
#include <random>

#include "../maze_core.hpp"

using namespace maze_core;

int main() {
    int passed = 0;

    // 1. Perfect maze connectivity and single-path property
    {
        std::mt19937 rng(42);
        auto grid = generateRecursiveBacktracker(25, 25, rng);
        assert(verifyPerfectMaze(grid));
        std::cout << "PASS  C++ Recursive Backtracker perfect maze (25x25)\n";
        passed++;
    }

    // 2. Even-dimension perfect maze safety
    {
        std::mt19937 rng(99);
        auto grid = generateRecursiveBacktracker(20, 24, rng);
        assert(verifyPerfectMaze(grid));
        Pos s = defaultStart();
        Pos e = defaultEnd(20, 24);
        assert(!grid[s.r][s.c].wall && !grid[e.r][e.c].wall);
        std::cout << "PASS  C++ Even-dimension perfect maze (20x24)\n";
        passed++;
    }

    // 3. BFS, DFS, A*, Dijkstra on unweighted grid
    {
        std::mt19937 rng(123);
        auto grid = generateRecursiveBacktracker(35, 35, rng);
        Pos s = defaultStart();
        Pos e = defaultEnd(35, 35);

        auto bfs = runSearch(grid, s, e, AlgoType::BFS);
        auto dfs = runSearch(grid, s, e, AlgoType::DFS);
        auto astar = runSearch(grid, s, e, AlgoType::ASTAR);
        auto dijk = runSearch(grid, s, e, AlgoType::DIJKSTRA);

        assert(bfs.metrics.found && verifyPath(grid, bfs.finalPath, s, e));
        assert(dfs.metrics.found && verifyPath(grid, dfs.finalPath, s, e));
        assert(astar.metrics.found && verifyPath(grid, astar.finalPath, s, e));
        assert(dijk.metrics.found && verifyPath(grid, dijk.finalPath, s, e));

        // On a perfect maze, unique simple path means all 4 find the exact same path length
        assert(bfs.metrics.pathLength == astar.metrics.pathLength);
        assert(bfs.metrics.pathLength == dijk.metrics.pathLength);
        assert(bfs.metrics.pathLength == dfs.metrics.pathLength);
        std::cout << "PASS  C++ BFS/DFS/A*/Dijkstra path validity & optimality on 35x35\n";
        passed++;
    }

    // 4. Weighted grid: A* and Dijkstra beat BFS on cost
    {
        std::vector<std::vector<Cell>> grid(7, std::vector<Cell>(7, Cell{false, false, false, 1}));
        Pos s{3, 1}, e{3, 5};
        grid[3][2].weight = 10;
        grid[3][3].weight = 10;
        grid[3][4].weight = 10;

        auto bfs = runSearch(grid, s, e, AlgoType::BFS);
        auto astar = runSearch(grid, s, e, AlgoType::ASTAR);
        auto dijk = runSearch(grid, s, e, AlgoType::DIJKSTRA);

        assert(bfs.metrics.found && std::abs(bfs.metrics.pathCost - 31.0) < 1e-9);
        assert(astar.metrics.found && std::abs(astar.metrics.pathCost - 6.0) < 1e-9);
        assert(dijk.metrics.found && std::abs(dijk.metrics.pathCost - 6.0) < 1e-9);
        std::cout << "PASS  C++ Weighted terrain optimality (A* & Dijkstra vs BFS)\n";
        passed++;
    }

    // 5. Unreachable destination & trivial start==end
    {
        std::vector<std::vector<Cell>> grid(7, std::vector<Cell>(7, Cell{false, false, false, 1}));
        for (int c = 0; c < 7; ++c) grid[3][c].wall = true;
        Pos s{1, 1}, e{5, 5};

        for (AlgoType a : {AlgoType::BFS, AlgoType::DFS, AlgoType::ASTAR, AlgoType::DIJKSTRA}) {
            auto res = runSearch(grid, s, e, a);
            assert(!res.metrics.found && res.finalPath.empty());
            auto triv = runSearch(grid, s, s, a);
            assert(triv.metrics.found && triv.metrics.pathLength == 0 && triv.finalPath.size() == 1);
        }
        std::cout << "PASS  C++ Unreachable destination & start==end edge cases\n";
        passed++;
    }

    std::cout << "\nC++ Summary: " << passed << " test groups passed.\n";
    return 0;
}
