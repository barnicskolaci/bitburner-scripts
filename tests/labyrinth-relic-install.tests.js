import assert from "node:assert/strict";
import { labyrinthRelicAwaitingInstall } from "../victory-policy.js";

const staff = "The St4ff of Asclepius";
const installed = ["The W1ngs of Icarus", "The B00ts of Perseus", "The H4mmer of Daedalus"];
// BN15.1 2026-12-09 20:24: St4ff queued from the uber labyrinth; installing it unlocks the Red Pill tier.
assert.equal(labyrinthRelicAwaitingInstall(15, installed, [staff]), staff);
assert.equal(labyrinthRelicAwaitingInstall(15, installed, []), null, "nothing queued");
assert.equal(labyrinthRelicAwaitingInstall(6, installed, [staff]), null, "only BN15 gates the Red Pill on the labyrinth");
assert.equal(labyrinthRelicAwaitingInstall(15, [...installed, "The Red Pill"], [staff]), null, "Red Pill already installed");
assert.equal(labyrinthRelicAwaitingInstall(15, [...installed, staff], [staff]), null, "already installed relic");
assert.equal(labyrinthRelicAwaitingInstall(15, [], ["NeuroFlux Governor"]), null);
console.log("6 labyrinth relic install checks passed");
