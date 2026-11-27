/**
 * IPvGO Lite Controller v1.0 (Bitburner 3.x)
 * ----------------------------------------
 * Original scheduling / telemetry wrapper built for a low-power laptop.
 * Strategy engine: ChrisMukherjee's chooseMove (UCT + RAVE MCTS).
 * Credit: https://github.com/ChrisMukherjee/bitburner/tree/main/go
 * Engine must be installed separately as /go-choose-move.js:
 * wget https://raw.githubusercontent.com/ChrisMukherjee/bitburner/b3fcbde61731a44fd8659a782c7a1f390a6eb4ea/go/choose-move.js go-choose-move.js
 *
 * Save THIS file as ipvgo-lite.js on home. Then:
 *   run ipvgo-lite.js
 *   run ipvgo-lite.js --think 250 --hard-think 500 --yield 2
 *   run ipvgo-lite.js --opponent Daedalus --size 7 --think 400
 *   run ipvgo-lite.js --status
 *   run ipvgo-lite.js --reset-stats
 *   run ipvgo-lite.js --games 12   (stop after twelve completed games)
 *
 * Defaults: 7x7 ordinary opponents, 5x5 Illuminati; cycle each 10 games.
 * No cheats, no Singularity, no DOM, no browser Workers, no external programs.
 * CPU use: one JS search; yields to the game every ~25ms of work.
 * IMPORTANT: Original engine's published win rates are at 400ms thinking time.
 * These defaults trade some potential strength for faster/cheaper games.
 */

import { chooseMove } from "/go-choose-move.js";

const STATS_FILE = "ipvgo-lite-stats.txt";
const ALL = ["Illuminati", "Daedalus", "The Black Hand", "Tetrads", "Slum Snakes", "Netburners"];

function load(ns) {
  const base = {version: 1, games: 0, wins: 0, rounds: 0, nextIndex: 0, gamesOnTarget: 0, opponents: {}};
  try {
    const data = JSON.parse(ns.read(STATS_FILE) || "{}");
    if (!data || typeof data !== "object") return base;
    return {...base, ...data, opponents: data.opponents && typeof data.opponents === "object" ? data.opponents : {}};
  } catch { return base; }
}

function save(ns, data) {
  return ns.write(STATS_FILE, JSON.stringify(data), "w");
}

function pad(s, n = 14) { return String(s).padEnd(n); }

function report(ns, data, names) {
  ns.tprint(`IPvGO Lite: ${data.games} games, ${data.wins} wins (${data.games ? (100 * data.wins / data.games).toFixed(1) : "0.0"}%).`);
  for (const name of names) {
    const o = data.opponents[name] || {games: 0, wins: 0, seconds: 0, moves: 0, thinkMs: 0};
    const winRate = o.games ? (100 * o.wins / o.games).toFixed(1) + "%" : "n/a";
    const avgGame = o.games ? (o.seconds / o.games).toFixed(1) + "s" : "n/a";
    const avgThink = o.moves ? (o.thinkMs / o.moves).toFixed(0) + "ms" : "n/a";
    ns.tprint(`${pad(name)} ${String(o.wins).padStart(3)}/${String(o.games).padStart(3)}  W=${winRate.padStart(6)}  game=${avgGame}  think=${avgThink}`);
  }
}

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");
  if (ns.getHostname() !== "home") { ns.tprint("Run IPvGO Lite on home."); return; }

  const F = ns.flags([
    ["opponent", ""],
    ["opponents", ALL.join(",")],
    ["size", 7],
    ["illuminati-size", 5],
    ["think", 300],              // base thinking budget, milliseconds per move
    ["hard-think", 450],         // harder opponents, usually Illuminati / Daedalus
    ["yield", 2],                // how long to release JS thread every search slice
    ["games-per-opponent", 10],
    ["games", 0],                // zero means play indefinitely
    ["status", false],
    ["reset-stats", false],
    ["tail", false],
  ]);

  const requested = String(F.opponent || "").trim();
  const names = requested ? [requested] : String(F.opponents).split(",").map(s => s.trim()).filter(Boolean);
  if (!names.length || names.some(n => !ALL.includes(n))) {
    ns.tprint("Choose valid opponents: " + ALL.join(", "));
    return;
  }
  const size = Number(F.size), illumSize = Number(F["illuminati-size"]);
  if (![5,7,9,13].includes(size) || ![5,7,9,13].includes(illumSize)) {
    ns.tprint("Board size must be 5, 7, 9 or 13."); return;
  }
  const baseThink = Math.max(25, Math.min(2000, Math.floor(Number(F.think) || 300)));
  const hardThink = Math.max(baseThink, Math.min(3000, Math.floor(Number(F["hard-think"]) || 450)));
  const yieldMs = Math.max(0, Math.min(30, Math.floor(Number(F.yield) || 0)));
  const rotateEvery = Math.max(1, Math.floor(Number(F["games-per-opponent"]) || 10));
  const limit = Math.max(0, Math.floor(Number(F.games) || 0));

  if (F["reset-stats"]) {
    await save(ns, loadEmpty());
    ns.tprint("IPvGO Lite statistics reset.");
    return;
  }
  const data = load(ns);
  if (F.status) { report(ns, data, names); return; }
  if (ns.ps("home").filter(p => p.filename === ns.getScriptName()).length > 1) {
    ns.tprint("Another IPvGO Lite controller is running. Stop it first."); return;
  }
  if (F.tail) try { ns.ui.openTail(); } catch {}

  ns.tprint(`IPvGO LITE | ${names.length} opponents | ${size}x${size}, Illuminati ${illumSize}x${illumSize} | ${baseThink}/${hardThink}ms, 1 CPU worker`);
  ns.print("Go search engine credit: ChrisMukherjee (UCT + RAVE). Search yields to UI.");
  let finishedHere = 0;
  let cycleIndex = requested ? 0 : data.nextIndex % names.length;
  let playedOnTarget = requested ? 0 : data.gamesOnTarget;

  while (!limit || finishedHere < limit) {
    let enemy = names[cycleIndex];
    const state = ns.go.getGameState();
    const active = state.currentPlayer !== "None" && ns.go.getCurrentPlayer() !== "None";

    if (active) {
      // Do not throw away an existing match. Resetting a live board loses the streak.
      enemy = ns.go.getOpponent();
      ns.print(`Resuming existing game against ${enemy}`);
    } else {
      const boardSize = enemy === "Illuminati" ? illumSize : size;
      ns.go.resetBoardState(enemy, boardSize);
      ns.print(`Starting ${enemy}, ${boardSize}x${boardSize}`);
    }

    const start = Date.now();
    let moves = 0, thinkingMs = 0, illegal = 0;
    try {
      while (ns.go.getCurrentPlayer() !== "None") {
        const turn = ns.go.getCurrentPlayer();
        if (turn === "White") {
          await ns.go.opponentNextTurn();
          continue;
        }
        const board = ns.go.getBoardState();
        const gs = ns.go.getGameState();
        const history = ns.go.getMoveHistory();
        const prevPass = gs.previousMove === null && history.length > 0;

        // Once the opponent passes, close out a winning game immediately.
        if (prevPass && gs.blackScore >= gs.whiteScore) {
          await ns.go.passTurn();
          continue;
        }

        const hard = enemy === "Illuminati" || enemy === "Daedalus";
        const budget = hard ? hardThink : baseThink;
        const t0 = Date.now();
        const move = await chooseMove(board, "X", history, false, () => ns.sleep(yieldMs), {
          komi: gs.komi, opponentPassed: prevPass, timeMs: budget,
        });
        thinkingMs += Date.now() - t0;
        moves++;

        try {
          if (move.type === "move") await ns.go.makeMove(move.x, move.y);
          else await ns.go.passTurn();
        } catch (err) {
          illegal++;
          ns.print(`Rejected move vs ${enemy}: ${String(err)}. Passing instead.`);
          if (ns.go.getCurrentPlayer() === "Black") await ns.go.passTurn();
        }
      }
    } catch (err) {
      ns.print(`GAME ERROR vs ${enemy}: ${String(err)}`);
      await ns.sleep(2000);
      // The next iteration will attempt to resume, preserving a live game.
      continue;
    }

    const final = ns.go.getGameState();
    const win = final.blackScore >= final.whiteScore;
    const elapsed = (Date.now() - start) / 1000;
    const o = data.opponents[enemy] ||= {games: 0, wins: 0, seconds: 0, moves: 0, thinkMs: 0};
    o.games++; o.wins += Number(win); o.seconds += elapsed;
    o.moves += moves; o.thinkMs += thinkingMs;
    data.games++; data.wins += Number(win);
    finishedHere++;
    playedOnTarget++;

    ns.print(`${win ? "WIN " : "LOSS"} ${pad(enemy)} ${final.blackScore}–${final.whiteScore} | ${moves} moves, ${elapsed.toFixed(1)}s, ${Math.round(thinkingMs / Math.max(1, moves))}ms avg search | local ${o.wins}/${o.games} | rejected ${illegal}`);

    // Rotate only after a full game, and only when this wasn't an unrelated
    // pre-existing match that we finished for safety.
    if (!requested) {
      if (names.includes(enemy) && playedOnTarget >= rotateEvery) {
        playedOnTarget = 0;
        cycleIndex = (cycleIndex + 1) % names.length;
        data.rounds++;
      }
      data.nextIndex = cycleIndex;
      data.gamesOnTarget = playedOnTarget;
    }
    await save(ns, data);
    await ns.sleep(100);
  }
  report(ns, data, names);
}

function loadEmpty() {
  return {version: 1, games: 0, wins: 0, rounds: 0, nextIndex: 0, gamesOnTarget: 0, opponents: {}};
}
