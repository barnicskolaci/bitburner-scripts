import { wireCutsFromLabels } from './soa-policy.js';
// Bitburner 3.x infiltration farm: bounded keyboard shim and diagnostics.
// This script is awesome and will autocomplete the infiltrate tasks in bitburner.
// It does not always run properly, it could be a browser issue and works 95% with game running on edge browser.
// This was copied from https://pastebin.com/7DuFYDpJ and modified to work with shadows of anarchy augments.
// Type "wget https://raw.githubusercontent.com/5p0ng3b0b/bitburner-scripts/main/autoinfiltrate.js autoinfiltrate.js" from you home terminal to download.
// Type 'run autoinfiltrate.js' from home terminal. options are --start --stop --quiet although the --start option is not required.
// Try always running it via an alias eg 'alias autoinfil="run autoinfiltrate.js --stop --quiet; run autoinfiltrate.js --quiet""
// Once the script is running, It will activate when you visit any company and click the infiltrate button.
// You can use infiltrate to quickly get alot of money early in the game or quickly earn rep for any faction.
// ecorp in Aevum is the highest earner followed by megacorp in sector-12 and then KuaiGong International in Chongqing.


const state = {
	// Name of the company that's infiltrated.
	company: "",

	// Whether infiltration started. False means, we're
	// waiting to arrive on the infiltration screen.
	started: false,

	// Details/state of the current mini game.
	// Is reset after every game.
	game: {},
};

// Speed of game actions, in milliseconds. Default 22
const speed = 25;
// Keep 25ms responsiveness during minigames, but avoid expensive idle DOM scans.
const IDLE_SCAN_MS = 150;
const perfStats = {lastTick:0, lastIdleScan:0, calls:0, totalWork:0, maxWork:0, maxGap:0};

// Small hack to save RAM.
// This will work smoothly, because the script does not use
// any "ns" functions, it's a pure browser automation tool.
const wnd = eval("window");
const doc = wnd["document"];

// List of all games and an automated solver.
const infiltrationGames = [
	{
		name: "type it",
		init: function (screen) {
			const lines = getLines(getEl(screen, "p"));
			state.game.data = lines[0].split("");
		},
		play: function (screen) {
			if (!state.game.data || !state.game.data.length) {
				delete state.game.data;
				return;
			}

			pressKey(state.game.data.shift());
		},
	},	
	{
		name: "type it backward",
		init: function (screen) {
			const lines = getLines(getEl(screen, "p"));
			state.game.data = lines[0].split("");
		},
		play: function (screen) {
			if (!state.game.data || !state.game.data.length) {
				delete state.game.data;
				return;
			}

			pressKey(state.game.data.shift());
		},
	},
	{
		name: "enter the code",
		init: function (screen) { },
		play: function (screen) {
			const h4 = getEl(screen, "h4");
			const spanElements = h4[1].querySelectorAll("span");
			// Adjust for SoA - Trickery of Hermes augmentation
			// Use the "style" attribute to identify the current code instead of its content
			const code = Array.from(spanElements)
			        .filter(span => !span.attributes.style || !span.attributes.style.textContent)
			        .map(span => span.textContent)
			        .pop();

			switch (code) {
				case "↑":
					pressKey("w");
					break;
				case "↓":
					pressKey("s");
					break;
				case "←":
					pressKey("a");
					break;
				case "→":
					pressKey("d");
					break;
			}
		},
	},
	{
		name: "close the brackets",
		init: function (screen) {
			const data = getLines(getEl(screen, "p"));
			const brackets = data.join("").split("");
			state.game.data = [];

			for (let i = brackets.length - 1; i >= 0; i--) {
				const char = brackets[i];

				if ("<" == char) {
					state.game.data.push(">");
				} else if ("(" == char) {
					state.game.data.push(")");
				} else if ("{" == char) {
					state.game.data.push("}");
				} else if ("[" == char) {
					state.game.data.push("]");
				}
			}
		},
		play: function (screen) {
			if (!state.game.data || !state.game.data.length) {
				delete state.game.data;
				return;
			}

			pressKey(state.game.data.shift());
		},
	},
	{
		name: "guarding", // attack when his guard is down
		init: function (screen) {
			state.game.data = "wait";
		},
		play: function (screen) { /* do nothing */ },
	},
	{
		name: "distracted", // attack when his guard is down
		init: function (screen) {
			state.game.data = "wait";
		},
		play: function (screen) {
			pressKey(" ");
			state.game.data = "done";
		},
	},
	{
		name: "alerted", // attack when his guard is down
		init: function (screen) {
			state.game.data = "wait";
		},
		play: function (screen) { /* do nothing */ },
	},
	{
		name: "say something nice about the guard",
		init: function (screen) { },
		play: function (screen) {
			const correct = [
				"affectionate",
				"agreeable",
				"bright",
				"charming",
				"creative",
				"determined",
				"energetic",
				"friendly",
				"funny",
				"generous",
				"polite",
				"likable",
				"diplomatic",
				"helpful",
				"giving",
				"kind",
				"hardworking",
				"patient",
				"dynamic",
				"loyal",
				"based",
				"straightforward"
			];
			const word = getLines(getEl(screen, "h5"))[1];

			if (-1 !== correct.indexOf(word)) {
				pressKey(" ");
			} else {
				pressKey("w");
			}
		},
	},
	{
		name: "remember all the mines",
		init: function (screen) {
			const rows = getEl(screen, "p");
			let gridSize = null;
			switch (rows.length) {
				case 9:
					gridSize = [3, 3];
					break;
				case 12:
					gridSize = [3, 4];
					break;
				case 16:
					gridSize = [4, 4];
					break;
				case 20:
					gridSize = [4, 5];
					break;
				case 25:
					gridSize = [5, 5];
					break;
				case 30:
					gridSize = [5, 6];
					break;
				case 36:
					gridSize = [6, 6];
					break;
			}
			if (gridSize == null) {
				return;
			}
			//12 20 30 42
			state.game.data = [];
			let index = 0;
			//for each row
			for (let y = 0; y < gridSize[1]; y++) {
				//initialize array data
				state.game.data[y] = [];
				for (let x = 0; x < gridSize[0]; x++) {
					//for each column in the row add to state data if it has a child
					if (rows[index].children.length > 0) {
						state.game.data[y].push(true);
					} else state.game.data[y].push(false);
					index += 1;
				}
			}
		},
		play: function (screen) { },
	},
	{
		name: "mark all the mines",
		init: function (screen) {
			state.game.x = 0;
			state.game.y = 0;
			state.game.cols = state.game.data[0].length;
			state.game.dir = 1;
		},
		play: function (screen) {
			let { data, x, y, cols, dir } = state.game;

			if (data[y][x]) {
				pressKey(" ");
				data[y][x] = false;
			}

			x += dir;

			if (x < 0 || x >= cols) {
				x = Math.max(0, Math.min(cols - 1, x));
				y++;
				dir *= -1;
				pressKey("s");
			} else {
				pressKey(dir > 0 ? "d" : "a");
			}

			state.game.data = data;
			state.game.x = x;
			state.game.y = y;
			state.game.dir = dir;
		},
	},
	{
		name: "match the symbols",
		init: function (screen) {
			const data = getLines(getEl(screen, "h5 span"));
			const rows = getLines(getEl(screen, "p"));
			const keypad = [];
			const targets = [];
			let gridSize = null;
			switch (rows.length) {
				case 9:
					gridSize = [3, 3];
					break;
				case 12:
					gridSize = [3, 4];
					break;
				case 16:
					gridSize = [4, 4];
					break;
				case 20:
					gridSize = [4, 5];
					break;
				case 25:
					gridSize = [5, 5];
					break;
				case 30:
					gridSize = [5, 6];
					break;
				case 36:
					gridSize = [6, 6];
					break;
			}
			if (gridSize == null) {
				return;
			}
			//build the keypad grid.
			let index = 0;
			for (let i = 0; i < gridSize[1]; i++) {
				keypad[i] = [];
				for (let y = 0; y < gridSize[0]; y++) {

					keypad[i].push(rows[index]);
					index += 1;
				}
			}
			//foreach data get coords of keypad entry
			for (let i = 0; i < data.length; i++) {
				const symbol = data[i].trim();
				//for each keypad entry
				for (let j = 0; j < keypad.length; j++) {
					const k = keypad[j].indexOf(symbol);

					if (-1 !== k) {
						targets.push([j, k]);
						break;
					}
				}
			}
			state.game.data = targets;
			state.game.x = 0;
			state.game.y = 0;
		},
		play: function (screen) {
			const target = state.game.data[0];
			let { x, y } = state.game;

			if (!target) {
				return;
			}

			const to_y = target[0];
			const to_x = target[1];

			if (to_y < y) {
				y--;
				pressKey("w");
			} else if (to_y > y) {
				y++;
				pressKey("s");
			} else if (to_x < x) {
				x--;
				pressKey("a");
			} else if (to_x > x) {
				x++;
				pressKey("d");
			} else {
				pressKey(" ");
				state.game.data.shift();
			}

			state.game.x = x;
			state.game.y = y;
		},
	},
	{
		name: "cut the wires with the following properties",
		init: function (screen) {
			let numberHack = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
			const colors = {
				red: "red",
				white: "white",
				blue: "blue",
				"rgb(255, 193, 7)": "yellow",
			};
			const wireColor = {
				red: [],
				white: [],
				blue: [],
				yellow: [],
			};
			//gather the instructions
			var instructions = []
			for (let child of screen.children) instructions.push(child);
			var wiresData = instructions.pop();
			instructions.shift();
			instructions = getLines(instructions);
			//get the wire information
			const samples = getEl(wiresData, "p");
			const wires = [];
			//get the amount of wires
			let wireCount = 0;
			for (let i = wireCount; i < samples.length; i++) {
				if (numberHack.includes(samples[i].innerText)) wireCount += 1;
				else break;
			}
			// Apollo dims incorrect wires; decode the actual repeated color labels.
            const labelCuts=wireCutsFromLabels(instructions,
                Array.from(samples).slice(0,wireCount).map(n=>n.textContent),
                Array.from(samples).slice(wireCount).map(n=>n.textContent));
            if(labelCuts!==null){state.game.data=labelCuts;return;}
            let index = wireCount;
			//get just the first 3 rows of wires.
			for (let i = 0; i < 3; i++) {
				//for each row
				for (let j = 0; j < wireCount; j++) {
					const node = samples[index];
					const color = colors[node?.style?.color];
					if (!color) {
						index += 1;
						continue;
					}
					wireColor[color].push(j + 1);
					index += 1;
				}
			}

			for (let i = 0; i < instructions.length; i++) {
				const line = instructions[i].trim().toLowerCase();

				if (!line || line.length < 10) {
					continue;
				}
				if (-1 !== line.indexOf("cut wire number")) {
					const parts = line.split(/(number\s*|\.)/);
					wires.push(parseInt(parts[2]));
				}
				if (-1 !== line.indexOf("cut all wires colored")) {
					const parts = line.split(/(colored\s*|\.)/);
					const color = parts[2];

					if (!wireColor[color]) {
						// should never happen.
						continue;
					}

					wireColor[color].forEach((num) => wires.push(num));
				}
			}

			// new Set() removes duplicate elements.
			state.game.data = [...new Set(wires)];
		},
		play: function (screen) {
			const wire = state.game.data;
			//state.game.data.shift();
			if (!wire) {
				return;
			}
			for (let i = 0; i < wire.length; i++) {
				pressKey(wire[i].toString());
			}
		},
	},
];

/**
 * AUTO-INFILTRATE + FACTION REP FARM (Bitburner v3.0.1)
 * Preserves the supplied game's minigame solvers.
 * v3.0.1: bounded keydown-only shim, idle throttling, cached faction goals.
 *
 * RUN:
 *   run autoinfiltrate-farm.js             Opens live log + starts farming
 *   run autoinfiltrate-farm.js --farm      Same as above
 *   run autoinfiltrate-farm.js --manual    Original trigger-on-click solver
 *   run autoinfiltrate-farm.js --rank
 *   run auto-infiltrate-coop-money.js --company-coop          (faction rep)
 *   run auto-infiltrate-coop-money.js --money                 (automatic cash farming)
 *   run auto-infiltrate-coop-money.js --money --company-coop  (cash farming with job handoffs)
 *   run auto-infiltrate-coop-money.js --rank --money          (rank by cash payout)
 *   run autoinfiltrate-farm.js --stop
 *   run autoinfiltrate-farm.js --status
 *
 * --farm            Full automatic loop (now default; no Singularity)
 * --money           Sell each successful infiltration for money instead of faction rep
 *                   (does not scan factions; --company-coop still works)
 * --manual          Only solve infiltrations manually opened by the player
 * --max-difficulty  3.45 by default; above 3.5 is impossible
 * --refresh-every   Full faction rescan every N missions (default 0: only on goal/member changes)
 * --quiet           Suppress noncritical log messages
 * Only refreshes faction targets at startup, on membership/goal changes,
 * or after --refresh-every completed missions.
 * --rank            List achievable infiltration locations only
 *
 * Important: This is unofficial DOM automation. It WILL navigate the UI,
 * unfocus active work, and may break if the game UI changes. Travel costs money.
 * It does not buy any augmentations. NFG is intentionally excluded because
 * its rep target increases with repeated purchases.
 */
/** @param {NS} ns **/
export async function main(ns) {
  const flags = ns.flags([
    ["farm", false], ["manual", false], ["rank", false], ["start", false],
    ["stop", false], ["status", false], ["quiet", false],
    ["max-difficulty", 3.45], ["refresh-every", 0], ["company-coop", false],
    ["money", false],
  ]);
  ns.disableLog("ALL");
  const say = (s) => {
    if (!flags.quiet) {
      ns.print("[INF-FARM] " + s);
    }
  };
  const warn = (s) => {
    ns.print("[INF-FARM] " + s);
    ns.tprint("[INF-FARM] " + s);
  };

  if (flags.status) {
    ns.tprint(`[INF-FARM] Solver=${!!wnd.tmrAutoInf}, ` +
      `farm=${!!wnd.autoInfFarmOwner}, ` +
      `company=${wnd.autoInfFarmCompany || "(none)"}`);
    return;
  }
  if (flags.stop) {
    wnd.autoInfFarmStop = true;
    if (wnd.tmrAutoInf) clearInterval(wnd.tmrAutoInf);
    delete wnd.tmrAutoInf;
    if (!wnd.autoInfFarmOwner) unwrapEventListeners();
    ns.tprint("[INF-FARM] Stop requested. Restart the game tab if a prior listener wrapper remains.");
    return;
  }
  // Do not let two simultaneous solvers / farm loops fight over the DOM.
  if (wnd.autoInfFarmOwner && wnd.autoInfFarmOwner !== ns.pid) {
    ns.tprint("[INF-FARM] Another farm is running. Stop it first.");
    return;
  }
  if (wnd.tmrAutoInf) clearInterval(wnd.tmrAutoInf);
  delete wnd.tmrAutoInf;
  unwrapEventListeners();

  if (flags.rank) {
    for (const item of rankLocations(ns, Number(flags["max-difficulty"]), flags.money).slice(0, 12)) {
      const reward = flags.money ? item.reward.sellCash : item.reward.tradeRep;
      const units = flags.money ? "cash" : "rep";
      ns.tprint(`${item.location.city} | ${item.location.name} | ` +
        `${units} ${ns.format.number(reward)} | difficulty ${item.difficulty.toFixed(2)}`);
    }
    return;
  }

  // Bitburner 3.x uses this same native tail window for stock scripts.
  // Its red stop icon kills the running script. The play icon reruns it
  // with the same arguments, including --farm or --manual.
  const farmEnabled = !flags.manual;
  if (farmEnabled) {
    ns.ui.openTail();
    ns.ui.setTailTitle(`INFILTRATION ${flags.money ? "MONEY" : "REP"} FARM | RUNNING`);
    ns.ui.resizeTail(560, 410);
    ns.ui.renderTail();
    say("Control panel online. Use STOP in this window to halt, PLAY to restart.");
    say(`Starting automatic targeting and ${flags.money ? "money" : "faction reputation"} farming...`);
  }

  endInfiltration();
  Object.assign(perfStats, {lastTick:0, lastIdleScan:0, calls:0,
    totalWork:0, maxWork:0, maxGap:0});
  // Don't register all document event types; only infiltration keydowns.
  wrapEventListeners();
  wnd.tmrAutoInf = setInterval(infLoop, speed);

  if (!farmEnabled) {
    ns.tprint("[INF-FARM] Manual-trigger solver enabled; use --farm for the automatic loop.");
    return; // Preserve original detached timer behaviour.
  }

  wnd.autoInfFarmStop = false;
  wnd.autoInfFarmOwner = ns.pid;
  const cleanup = () => {
    if (wnd.autoInfFarmOwner !== ns.pid) return;
    if (wnd.tmrAutoInf) clearInterval(wnd.tmrAutoInf);
    delete wnd.tmrAutoInf;
    unwrapEventListeners();
    delete wnd.autoInfFarmOwner;
    delete wnd.autoInfFarmCompany;
    wnd.autoInfFarmStop = true;
  };
  ns.atExit(cleanup);

  // Cooperative UI pause: the company worker only takes control between missions.
  // This does not pause the solver during an infiltration or cut short a reward.
  async function cooperateWithCompany() {
    if (!flags["company-coop"]) return;
    const lock = wnd.__companyRep55k;
    if (!lock || !lock.active || !lock.pauseRequested) return;
    lock.paused = true;
    lock.pauseAck = Date.now();
    say("Pausing UI between infiltrations for company job/reputation check.");
    try {
      while (lock.active && lock.pauseRequested && !wnd.autoInfFarmStop) {
        await ns.sleep(200);
      }
    } finally {
      lock.paused = false;
    }
  }

  const maxDifficulty = Math.min(3.49, Math.max(0, Number(flags["max-difficulty"]) || 3.45));
  const refreshEvery = Number.isFinite(Number(flags["refresh-every"]))
    ? Math.max(0, Math.floor(Number(flags["refresh-every"])))
    : 0;
  let targets = [];
  let missionCount = 0;
  let moneyEarned = 0;
  const blocked = new Set();
  let failures = 0;
  // Reading augmentation pages is slow and changes the game UI. Cache them.
  // ns.getPlayer().factions is an inexpensive way to detect newly joined factions.
  const membershipKey = () => ns.getPlayer().factions.slice().sort().join("\u0000");
  let scannedMembers = "";
  async function refreshFactions(reason) {
    say(`Refreshing faction goals (${reason})...`);
    targets = await readFactionTargets(ns);
    scannedMembers = membershipKey();
    blocked.clear();
    printTargets(ns, targets);
  }
  function awardCachedRep(faction, amount) {
    if (!faction || !(amount > 0)) return false;
    const target = targets.find(t => t.name === faction);
    if (!target) return false;
    const hadNeed = target.need > 0.01;
    target.current += amount;
    target.need = Math.max(0, target.goal - target.current);
    return hadNeed && target.need <= 0.01;
  }
  say("Autofarm started. The game UI will be controlled by the script.");
  if (flags.money) {
    say("MONEY mode: faction UI scans disabled; all victories sold for cash.");
  } else {
    say(`Faction goals cached; scheduled full scan every ${refreshEvery || "never"} mission(s).`);
  }
  try {
    await cooperateWithCompany();
    if (wnd.autoInfFarmStop) return;
    if (!flags.money) await refreshFactions("startup");
    while (!wnd.autoInfFarmStop) {
      await cooperateWithCompany();
      if (wnd.autoInfFarmStop) break;
      if (!flags.money && membershipKey() !== scannedMembers) {
        await refreshFactions("faction membership changed");
      }
      if (!flags.money && !targets.some(t => t.need > 0.01)) {
        say("All joined factions' non-NeuroFlux augmentation reputation thresholds reached. Stopping.");
        break;
      }

      const choices = rankLocations(ns, maxDifficulty, flags.money);
      if (!choices.length) {
        warn("No infiltratable companies at current stats/difficulty. Stopping.");
        break;
      }
      // Travel affordability fallback: stay in current city if cash is tight.
      const p = ns.getPlayer();
      const chosen = choices.find(x => x.location.city === p.city || p.money >= 200000);
      if (!chosen) {
        warn("Cannot afford travel to the best target; no local target. Stopping.");
        break;
      }
      wnd.autoInfFarmCompany = chosen.location.name;
      const baseReward = flags.money ? chosen.reward.sellCash : chosen.reward.tradeRep;
      say(`Target: ${chosen.location.name} (${chosen.location.city}), ` +
        `base ${flags.money ? "cash" : "rep"} ${ns.format.number(baseReward)}, difficulty ${chosen.difficulty.toFixed(2)}`);
      if (!(await goToInfiltration(ns, chosen.location))) {
        warn("Could not open/start the chosen infiltration. See logs; stopping safely.");
        break;
      }
      const outcome = await awaitVictory(ns, 240000);
      if (outcome !== "victory") {
        failures++;
        warn(`Mission ${outcome}. Failure count ${failures}/3.`);
        say(performanceReport());
        if (failures >= 3) break;
        await ns.sleep(3000);
        continue;
      }
      failures = 0;

      // Victory UI shows the extra Shadows of Anarchy payout separately.
      // Record it before trading the main reward, so its progress can also
      // be estimated from memory without reopening all faction pages.
      const shadowsReward = readShadowsVictoryReward();
      const selected = flags.money
        ? await claimMoneyVictory(ns)
        : await claimVictory(ns, targets, blocked);
      if (!selected) {
        warn("No eligible target could be selected at the reward screen. Stopping.");
        break;
      }
      // Victory has been claimed and the infiltration UI has closed.
      // Reset the minigame solver, but retain the keyboard shim so that
      // future React event listeners mount and unmount symmetrically.
      endInfiltration();
      missionCount++;
      const goalReachedByTrade = flags.money ? false : awardCachedRep(selected.name, selected.rep);
      const goalReachedByShadows = flags.money ? false : awardCachedRep("Shadows of Anarchy", shadowsReward);
      if (flags.money) {
        moneyEarned += selected.cash;
        say(`Mission ${missionCount}: +$${ns.format.number(selected.cash)} cash; ` +
          `total $${ns.format.number(moneyEarned)}; ` +
          `balance $${ns.format.number(selected.balance)}`);
      } else if (selected.name && selected.rep > 0) {
        say(`Mission ${missionCount}: ${ns.format.number(selected.rep)} rep -> ${selected.name}`);
      } else {
        say(`Mission ${missionCount}: Shadows of Anarchy automatic-rep run / quit.`);
      }
      if (shadowsReward > 0) {
        say(`Additional Shadows of Anarchy rep: ${ns.format.number(shadowsReward)} (cached)`);
      }
      if (missionCount % 3 === 0) say(performanceReport());

      // Do NOT scan every victory. The old `!selected.name` condition caused
      // a full scan on every Shadows-only mission; the default 3-mission
      // periodic refresh also caused significant repeated DOM traversal.
      const goalReached = goalReachedByTrade || goalReachedByShadows;
      if (!flags.money && goalReached) {
        await refreshFactions("reputation goal reached: verify exact UI values");
      } else if (!flags.money && refreshEvery && missionCount % refreshEvery === 0) {
        await refreshFactions(`periodic check at mission ${missionCount}`);
      }
      // Infiltration's market demand decreases with rapid repetitions.
      // Brief natural delay; zero-reward missions trigger a longer cooldown.
      if (flags.money ? selected.cash === 0 : (selected.rep === 0 && selected.name)) {
        say("Zero infiltration reward: waiting 60 seconds for market demand to recover.");
        await ns.sleep(60000);
      } else {
        await ns.sleep(1500);
      }
    }
  } catch (err) {
    warn("Stopped on error: " + String(err));
  } finally {
    cleanup();
    ns.ui.setTailTitle(`INFILTRATION ${flags.money ? "MONEY" : "REP"} FARM | STOPPED`);
    say("Farmer stopped. Use the window PLAY button to start it again.");
  }
}

// ------------- Automation additions: intentionally no Singularity calls -----

function rankLocations(ns, maxDifficulty, moneyMode = false) {
  const results = [];
  for (const loc of ns.infiltration.getPossibleLocations()) {
    try {
      const detail = ns.infiltration.getInfiltration(loc.name);
      const reward = moneyMode ? detail.reward.sellCash : detail.reward.tradeRep;
      if (detail.difficulty < 3.5 && detail.difficulty <= maxDifficulty &&
          Number.isFinite(reward) && reward > 0) {
        results.push(detail);
      }
    } catch (_) { /* Skip inaccessible or removed locations. */ }
  }
  const metric = moneyMode ? "sellCash" : "tradeRep";
  return results.sort((a,b) => b.reward[metric] - a.reward[metric]);
}

function uiText(el) { return (el?.innerText || el?.textContent || "").trim(); }
function visibleButton(label, root=doc) {
  return [...root.querySelectorAll("button")].find(el => !el.disabled && uiText(el) === label);
}
function sidebarEntry(name) {
  return [...doc.querySelectorAll(".MuiDrawer-root .MuiListItem-root")]
    .find(el => uiText(el) === name);
}
async function openPage(ns, page) {
  let el = sidebarEntry(page);
  if (!el) {
    sidebarEntry(page === "Factions" ? "Character" : "World")?.click();
    await ns.sleep(150);
    el = sidebarEntry(page);
  }
  if (!el) throw Error("Sidebar page unavailable: " + page);
  el.click();
  await ns.sleep(250);
}

async function travel(ns, city) {
  if (ns.getPlayer().city === city) return;
  if (ns.getPlayer().money < 200000) throw Error("Insufficient travel funds");
  await openPage(ns, "Travel");
  const txt = "Travel to " + city;
  let el = visibleButton(txt);
  if (!el) {
    el = [...doc.querySelectorAll("span")].find(x =>
      uiText(x) === city[0] && !x.closest(".MuiDrawer-root") &&
      wnd.getComputedStyle(x).cursor === "pointer");
  }
  if (!el) throw Error("City travel control not found: " + city);
  el.click();
  await ns.sleep(200);
  const dialog = [...doc.querySelectorAll(".MuiModal-root")]
    .find(x => uiText(x).includes("Would you like to travel to " + city));
  if (dialog) {
    const button = visibleButton("Travel", dialog);
    if (!button) throw Error("Travel confirmation button missing");
    button.click();
    await ns.sleep(200);
  }
  if (ns.getPlayer().city !== city) throw Error("Travel failed: " + city);
  // The optional non-blocking travel notification may cover the UI.
  for (const popup of doc.querySelectorAll(".MuiModal-root")) {
    if (/You are now in /.test(uiText(popup))) popup.querySelector("button")?.click();
  }
}

function locationLink(name) {
  return [...doc.querySelectorAll("span[aria-label]")]
    .find(x => x.getAttribute("aria-label") === name)
    || [...doc.querySelectorAll("button")].find(x => uiText(x) === name);
}

// In v3.0.1, CompanyLocation checks event.isTrusted for Infiltrate Company.
// React's installed onClick function can be invoked with a trusted-looking
// event object, bypassing that UI guard. This is an unofficial exploit.
function clickInfiltrate(el) {
  const reactKey = Object.keys(el).find(k => k.startsWith("__reactProps$"));
  const handler = reactKey && el[reactKey]?.onClick;
  if (typeof handler !== "function") return false;
  handler({
    isTrusted: true, currentTarget: el, target: el,
    preventDefault() {}, stopPropagation() {},
  });
  return true;
}

async function goToInfiltration(ns, loc) {
  await travel(ns, loc.city);
  await openPage(ns, "City");
  const link = locationLink(loc.name);
  if (!link) throw Error(`Company ${loc.name} not shown on ${loc.city} map`);
  link.click();
  // Never compare the company heading: Bitburner deliberately scrambles its
  // <CorruptibleText> letters while text effects are enabled.
  // Instead check the actual player location (stable internal state), plus
  // two controls unique to a rendered company location page.
  let button = null;
  for (let attempt = 0; attempt < 25; attempt++) {
    button = visibleButton("Infiltrate Company");
    if (ns.getPlayer().city === loc.city &&
        ns.getPlayer().location === loc.name &&
        visibleButton("Return to World") && button) break;
    button = null;
    await ns.sleep(100);
  }
  if (!button) {
    throw Error("Company page not ready: " + loc.name +
      " (player location=" + ns.getPlayer().location + ")");
  }
  if (!clickInfiltrate(button)) {
    throw Error("Trusted React infiltration button handler unavailable");
  }
  // Original solver is on a 25ms interval and presses Start automatically.
  for (let i=0; i<40; i++) {
    if (state.started || [...doc.querySelectorAll("h4")]
      .some(x => /^Infiltrat(?:ing|ion successful)/i.test(uiText(x)))) {
      return true;
    }
    await ns.sleep(100);
  }
  return false;
}

async function awaitVictory(ns, timeoutMs) {
  const began = Date.now();
  while (!wnd.autoInfFarmStop && Date.now() - began < timeoutMs) {
    const heading = [...doc.querySelectorAll("h4")].map(uiText);
    if (heading.some(x => /^Infiltration successful!/i.test(x))) return "victory";
    if (heading.some(x => /^Infiltration failed/i.test(x))) return "failure";
    // The game routes back to City after a failed infiltration / hospitalization.
    if (!state.started && Date.now() - began > 4000 &&
        !heading.some(x => /^Infiltrating/i.test(x)) &&
        ![...doc.querySelectorAll("h5")].some(x => /^Level \d+\s*\/\s*\d+/.test(uiText(x)))) {
      return "interrupted";
    }
    await ns.sleep(200);
  }
  return wnd.autoInfFarmStop ? "stopped" : "timeout";
}

function parseCompact(value) {
  const m = String(value).replace(/,/g, "").replace(/\s+/g, "")
    .match(/^([+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?)([kmbtqQsSon]?)$/);
  if (!m) return NaN;
  const suffixes = ["", "k", "m", "b", "t", "q", "Q", "s", "S", "o", "n"];
  const exp = suffixes.indexOf(m[2]);
  return Number(m[1]) * (exp < 0 ? NaN : 1000 ** exp);
}
function repValue(text) {
  const match = String(text).match(/([\d,.]+(?:e[+-]?\d+)?\s*[kmbtqQsSon]?)\s+rep\b/i);
  return match ? parseCompact(match[1]) : NaN;
}

async function readFactionTargets(ns) {
  await openPage(ns, "Factions");
  const joined = doc.querySelector(".factions-joined");
  if (!joined) throw Error("Cannot find Your Factions panel in UI");
  const members = ns.getPlayer().factions;
  if (!members.length) throw Error("Join a faction before running an infiltration rep farm");
  const result = [];
  for (const fac of members) {
    // Grouped UI cards contain one faction name + Augments button.
    await openPage(ns, "Factions");
    const panel = doc.querySelector(".factions-joined");
    const card = [...panel.querySelectorAll(".MuiPaper-root")].find(x =>
      [...x.querySelectorAll("h6")].some(el => uiText(el) === fac));
    if (!card) throw Error("Cannot locate joined faction card: " + fac);
    const current = repValue(uiText(card));
    if (!Number.isFinite(current)) throw Error("Cannot parse current rep for " + fac);
    const augButton = visibleButton("Augments", card);
    if (!augButton) throw Error("Augments button missing: " + fac);
    augButton.click();
    await ns.sleep(260);
    if (![...doc.querySelectorAll("h4")]
      .some(x => uiText(x) === "Faction Augmentations - " + fac)) {
      throw Error("Augmentation page did not open: " + fac);
    }
    let goal = 0, unowned = 0;
    const buyButtons = [...doc.querySelectorAll("button")]
      .filter(x => uiText(x) === "Buy"); // Disabled Buy buttons still count.
    for (const btn of buyButtons) {
      const augCard = btn.closest(".MuiPaper-root");
      if (!augCard) continue;
      const augTitle = uiText(augCard.querySelector(".MuiTypography-root"));
      if (/^NeuroFlux Governor(?:\s*-|$)/i.test(augTitle)) continue;
      // Locked-but-not-owned augs must count, regardless of canPurchase().
      const required = repValue(uiText(augCard));
      if (!Number.isFinite(required)) {
        throw Error(`Could not read rep requirement for ${fac}: ${augTitle}`);
      }
      goal = Math.max(goal, required);
      unowned++;
    }
    // Rounded UI figures (3 decimal places) may understate exact values.
    // Add 0.1%, then verify against UI on next refresh.
    if (unowned && goal > 0) goal *= 1.001;
    result.push({name:fac, current, goal, unowned, need:Math.max(0,goal-current)});
  }
  return result;
}
function printTargets(ns, targets) {
  for (const t of targets) {
    ns.print(`[INF-FARM] ${t.name}: ${ns.format.number(t.current)} / ` +
      `${ns.format.number(t.goal)} rep; need ${ns.format.number(t.need)}, ` +
      `${t.unowned} unowned augmentation(s)`);
  }
}

async function chooseFactionInVictory(ns, faction) {
  // MUI Select renders a combobox and portal-hosted listbox options.
  const combo = [...doc.querySelectorAll('[role="combobox"]')]
    .find(el => el.closest(".MuiPaper-root"));
  if (!combo) throw Error("Infiltration reward faction dropdown not found");
  // MUI Select opens on mousedown rather than click.
  combo.dispatchEvent(new MouseEvent("mousedown", { bubbles:true, button:0 }));
  await ns.sleep(130);
  const option = [...doc.querySelectorAll('[role="option"]')]
    .find(el => uiText(el) === faction);
  if (!option) {
    // Never dispatch an untrusted keydown during infiltration: the game
    // detects that as automation and immediately hospitalizes the player.
    // Choose the already-selected option (or first option) to close MUI.
    const options = [...doc.querySelectorAll('[role="option"]')];
    (options.find(x => x.getAttribute("aria-selected") === "true") || options[0])?.click();
    await ns.sleep(100);
    return false;
  }
  option.click();
  await ns.sleep(130);
  return true;
}

// Victory.tsx uses formatNumberNoSuffix(rep, 2), not the k/m suffix.
// Read this before clicking Trade or Quit, which closes the screen.
function readShadowsVictoryReward() {
  const headings = [...doc.querySelectorAll("h5")].map(uiText).join(" ");
  const match = headings.match(/have gained\s+([\d,.]+)\s+rep\s+for\s+Shadows of Anarchy/i);
  if (!match) return 0;
  const amount = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

// Collect the cash reward without touching the faction selector or faction augmentation pages.
// The cash value comes from the actual victory UI, including current market demand.
async function claimMoneyVictory(ns) {
  const btn = [...doc.querySelectorAll("button")]
    .find(x => !x.disabled && /^Sell for\b/i.test(uiText(x)));
  if (!btn) throw Error("Sell for money button not found at infiltration victory");
  const label = uiText(btn);
  const formattedCash = label.replace(/^Sell for\s*/i, "")
    .replace(/[$£€¥,\s]/g, "");
  const cash = parseCompact(formattedCash);
  if (!Number.isFinite(cash) || cash < 0) {
    throw Error("Could not parse cash reward: " + label);
  }
  btn.click();
  await ns.sleep(250);
  if ([...doc.querySelectorAll("h4")].some(x => /^Infiltration successful!/i.test(uiText(x)))) {
    throw Error("Sell click did not close reward screen");
  }
  return {cash, balance: ns.getPlayer().money};
}

async function claimVictory(ns, targets, blocked) {
  const needs = targets.filter(t => t.need > 0.01 && t.name !== "Shadows of Anarchy" &&
    !blocked.has(t.name)).sort((a,b) => a.need - b.need);
  for (const t of needs) {
    if (!(await chooseFactionInVictory(ns, t.name))) {
      blocked.add(t.name);
      ns.print("[INF-FARM] Unavailable in infiltration rewards: " + t.name);
      continue;
    }
    const btn = [...doc.querySelectorAll("button")]
      .find(x => !x.disabled && /^Trade for/i.test(uiText(x)));
    if (!btn) throw Error("Trade for reputation button not found");
    const m = uiText(btn).match(/Trade for\s+(.+?)\s+reputation/i);
    const gain = m ? parseCompact(m[1]) : NaN;
    if (!Number.isFinite(gain)) {
      throw Error("Could not read reputation reward from: " + uiText(btn));
    }
    btn.click();
    await ns.sleep(250);
    if ([...doc.querySelectorAll("h4")].some(x => /^Infiltration successful!/i.test(uiText(x)))) {
      throw Error("Trade click did not close reward screen");
    }
    return {name:t.name,rep:gain};
  }
  // Shadows of Anarchy receives a separate reputation payout on every
  // completed infiltration; even 'Quit' triggers that payout.
  if (targets.some(t => t.name === "Shadows of Anarchy" && t.need > 0.01)) {
    const quit = visibleButton("Quit");
    if (!quit) throw Error("Victory Quit button unavailable");
    quit.click();
    await ns.sleep(200);
    return {name:null,rep:0};
  }
  return null;
}

/**
 * The infiltration loop, which is called at a rapid interval
 */
function infLoop() {
  const clock = wnd.performance;
  const now = clock?.now?.() ?? Date.now();
  if (perfStats.lastTick) {
    perfStats.maxGap = Math.max(perfStats.maxGap, now - perfStats.lastTick);
  }
  perfStats.lastTick = now;
  const began = now;
  try {
    if (!state.started) {
      // The rest of the game should not pay 40 full DOM scans a second.
      if (now - perfStats.lastIdleScan < IDLE_SCAN_MS) return;
      perfStats.lastIdleScan = now;
      waitForStart();
    } else {
      playGame();
    }
  } catch (err) {
    console.error('[INF-FARM] Solver tick error:', err);
    // Don't throw out of setInterval: leave failure handling to main loop.
    endInfiltration();
  } finally {
    const spent = (clock?.now?.() ?? Date.now()) - began;
    perfStats.calls++;
    perfStats.totalWork += spent;
    perfStats.maxWork = Math.max(perfStats.maxWork, spent);
  }
}

function performanceReport() {
  const active = doc.__infFarmKeyShim?.count?.() ?? 0;
  const heap = wnd.performance?.memory?.usedJSHeapSize;
  const heapText = Number.isFinite(heap)
    ? `, heap ${(heap / 1024 / 1024).toFixed(0)} MiB`
    : '';
  const calls = Math.max(1, perfStats.calls);
  const info = `Perf: ${active} keydown listener(s), ` +
    `avg DOM tick ${(perfStats.totalWork/calls).toFixed(2)}ms, ` +
    `max tick ${perfStats.maxWork.toFixed(1)}ms, ` +
    `max scheduling gap ${perfStats.maxGap.toFixed(0)}ms` + heapText;
  Object.assign(perfStats, {lastTick:0, calls:0,
    totalWork:0, maxWork:0, maxGap:0});
  return info;
}

/**
 * Returns a list of DOM elements from the main game
 * container.
 */
function getEl(parent, selector) {
	let prefix = ":scope";

	if ("string" === typeof parent) {
		selector = parent;
		parent = doc;

		prefix = ".MuiBox-root>.MuiBox-root>.MuiBox-root";

		if (!doc.querySelectorAll(prefix).length) {
			prefix = ".MuiBox-root>.MuiBox-root>.MuiGrid-root";
		}
		if (!doc.querySelectorAll(prefix).length) {
			prefix = ".MuiContainer-root>.MuiPaper-root";
		}
		if (!doc.querySelectorAll(prefix).length) {
			return [];
		}
	}

	selector = selector.split(",");
	selector = selector.map((item) => `${prefix} ${item}`);
	selector = selector.join(",");

	return parent.querySelectorAll(selector);
}

/**
 * Returns the first element with matching text content.
 */
function filterByText(elements, text) {
	text = text.toLowerCase();

	for (let i = 0; i < elements.length; i++) {
		const content = elements[i].textContent.toLowerCase();

		if (-1 !== content.indexOf(text)) {
			return elements[i];
		}
	}

	return null;
}

/**
 * Returns an array with the text-contents of the given elements.
 *
 * @param {NodeList} elements
 * @returns {string[]}
 */
function getLines(elements) {
	const lines = [];
	elements.forEach((el) => lines.push(el.textContent));

	return lines;
}

/**
 * Reset the state after infiltration is done.
 */
function endInfiltration() {
	// Keep the keyboard-event shim installed between missions.
	// Bitburner v3.0.1 removes its infiltration keydown listener from a
	// React effect *after* leaving the victory screen. Restoring the
	// document methods here would prevent that listener from being removed.
	state.company = "";
	state.started = false;
	state.game = {};
}

/**
 * Simulate a keyboard event (keydown + keyup).
 *
 * @param {string|int} keyOrCode A single letter (string) or key-code to send.
 */
function pressKey(keyOrCode) {
	let keyCode = 0;
	let key = "";

	if ("string" === typeof keyOrCode && keyOrCode.length > 0) {
		key = keyOrCode.toLowerCase().substr(0, 1);
		keyCode = key.charCodeAt(0);
	} else if ("number" === typeof keyOrCode) {
		keyCode = keyOrCode;
		key = String.fromCharCode(keyCode);
	}

	if (!keyCode || key.length !== 1) {
		return;
	}

	function sendEvent(event) {
		const keyboardEvent = new KeyboardEvent(event, {
			key,
			keyCode,
		});

		doc.dispatchEvent(keyboardEvent);
	}

	sendEvent("keydown");
}

/**
 * Infiltration monitor to start automatic infiltration.
 *
 * This function runs asynchronously, after the "main" function ended,
 * so we cannot use any "ns" function here!
 */
function waitForStart() {
	if (state.started) {
		return;
	}

	const h4 = getEl("h4");

	if (!h4.length) {
		return;
	}
	const title = h4[0].textContent;
	if (0 !== title.indexOf("Infiltrating")) {
		return;
	}

	const btnStart = filterByText(getEl("button"), "Start");
	if (!btnStart) {
		return;
	}

	state.company = title.substr(13);
	state.started = true;
	wrapEventListeners();

	console.log("Start automatic infiltration of", state.company);
	btnStart.click();
}

/**
 * Identify the current infiltration game.
 */
function playGame() {
	const screens = doc.querySelectorAll(".MuiContainer-root");

	if (!screens.length) {
		endInfiltration();
		return;
	}
	if (screens[0].children.length < 3) {
		return;
	}

	const screen = screens[0].children[2];
	const h4 = getEl(screen, "h4");

	if (!h4.length) {
		endInfiltration();
		return;
	}

	const title = h4[0].textContent.trim().toLowerCase().split(/[!.(]/)[0];

	if ("infiltration successful" === title) {
		endInfiltration();
		return;
	}

	if ("get ready" === title) {
		return;
	}

	const game = infiltrationGames.find((game) => game.name === title);

	if (game) {
		if (state.game.current !== title) {
			state.game.current = title;
			game.init(screen);
		}

		game.play(screen);
	} else {
		console.error("Unknown game:", title);
	}
}

/**
 * Wrap all event listeners with a custom function that injects
 * the "isTrusted" flag.
 *
 * Is this cheating? Or is it real hacking? Don't care, as long
 * as it's working :)
 */
function wrapEventListeners() {
  if (doc.__infFarmKeyShim) return;
  // If an older version left the original broad wrapper in place, unwind it
  // once. Never stack interception layers on top of each other.
  if (doc._addEventListener && doc._removeEventListener) unwrapEventListeners();

  const nativeAdd = doc.addEventListener;
  const nativeRemove = doc.removeEventListener;
  // Only active keydown listeners are stored, and they're deleted on removal.
  // The previous version stored ALL document listeners in arrays.
  const active = new Map(); // callback -> Map(capture:boolean, wrapper)
  const captureOf = options => typeof options === 'boolean'
    ? options : !!options?.capture;

  function makeTrusted(event) {
    if (event.isTrusted) return event;
    // Preserve the original solver's synthetic-event compatibility with
    // Bitburner's `event instanceof KeyboardEvent` check.
    const proxy = {};
    for (const key in event) {
      try {
        const value = event[key];
        proxy[key] = typeof value === 'function' ? value.bind(event) : value;
      } catch (_) {}
    }
    Object.setPrototypeOf(proxy, KeyboardEvent.prototype);
    // Some KeyboardEvent fields are inherited/non-enumerable in Chromium.
    proxy.isTrusted = true;
    proxy.key = event.key;
    proxy.code = event.code;
    proxy.keyCode = event.keyCode;
    proxy.preventDefault = () => event.preventDefault?.();
    proxy.stopPropagation = () => event.stopPropagation?.();
    return proxy;
  }

  doc.addEventListener = function(type, callback, options) {
    if (type !== 'keydown' || !callback ||
        (typeof callback !== 'function' && typeof callback.handleEvent !== 'function')) {
      return nativeAdd.call(this, type, callback, options);
    }
    const capture = captureOf(options);
    let row = active.get(callback);
    if (!row) {
      row = new Map();
      active.set(callback, row);
    }
    let wrapper = row.get(capture);
    if (!wrapper) {
      wrapper = function(event) {
        const e = makeTrusted(event);
        if (typeof callback === 'function') return callback.call(this, e);
        return callback.handleEvent(e);
      };
      row.set(capture, wrapper);
    }
    return nativeAdd.call(this, type, wrapper, options);
  };

  doc.removeEventListener = function(type, callback, options) {
    if (type !== 'keydown' || !callback) {
      return nativeRemove.call(this, type, callback, options);
    }
    const capture = captureOf(options);
    const row = active.get(callback);
    const wrapper = row?.get(capture);
    if (!wrapper) return nativeRemove.call(this, type, callback, options);
    nativeRemove.call(this, type, wrapper, options);
    row.delete(capture);
    if (!row.size) active.delete(callback);
  };

  doc.__infFarmKeyShim = {
    count() {let n = 0; for (const row of active.values()) n += row.size; return n;},
    restore() {
      // Transfer surviving callbacks to the original listener identity,
      // so React cleanup can still remove them after a script stop.
      for (const [callback, row] of active) {
        for (const [capture, wrapper] of row) {
          nativeRemove.call(doc, 'keydown', wrapper, capture);
          nativeAdd.call(doc, 'keydown', callback, capture);
        }
      }
      active.clear();
      doc.addEventListener = nativeAdd;
      doc.removeEventListener = nativeRemove;
      delete doc.__infFarmKeyShim;
    },
  };
}

/**
 * Revert the "wrapEventListeners" changes.
 */
function unwrapEventListeners() {
  if (doc.__infFarmKeyShim) {
    doc.__infFarmKeyShim.restore();
    return;
  }
  // Compatibility cleanup for old full-document listener patches from the
  // original solver / our earlier farm versions. No new registries created.
  const nativeAdd = doc._addEventListener;
  const nativeRemove = doc._removeEventListener;
  if (nativeAdd && nativeRemove && doc.eventListeners) {
    for (const [type, entries] of Object.entries(doc.eventListeners)) {
      for (const entry of entries) {
        if (!entry.wrapped) continue;
        nativeRemove.call(doc, type, entry.wrapped, entry.useCapture);
        nativeAdd.call(doc, type, entry.listener, entry.useCapture);
      }
    }
  }
  if (nativeAdd) {
    doc.addEventListener = nativeAdd;
    delete doc._addEventListener;
  }
  if (nativeRemove) {
    doc.removeEventListener = nativeRemove;
    delete doc._removeEventListener;
  }
  delete doc.eventListeners;
}
