const assert = require("node:assert/strict");
const { main } = require("../home-share.js");

async function run() {
    const printed = [];
    let writes = 0;
    await main({
        disableLog: () => {},
        getHostname: () => "n00dles",
        tprint: value => printed.push(value),
        write: async () => { writes += 1; },
    });
    assert.deepEqual(printed, ["Run this on home."]);
    assert.equal(writes, 0);

    printed.length = 0;
    await main({
        disableLog: () => {},
        getHostname: () => "home",
        getScriptName: () => "home-share.js",
        ps: () => [{ filename: "home-share.js" }, { filename: "home-share.js" }],
        tprint: value => printed.push(value),
        write: async () => { writes += 1; },
    });
    assert.deepEqual(printed, ["Share manager already running."]);
    assert.equal(writes, 0);

    const calls = [];
    const stop = new Error("stop after one manager cycle");
    const ns = {
        disableLog: () => {},
        getHostname: () => "home",
        getScriptName: () => "home-share.js",
        ps: host => {
            calls.push(["ps", host]);
            return [];
        },
        write: async (file, text, mode) => calls.push(["write", file, text.includes("await ns.share()"), mode]),
        getScriptRam: () => 2,
        tprint: message => calls.push(["tprint", message]),
        getServerMaxRam: () => 1024,
        getServerUsedRam: () => 100,
        run: (file, threads) => {
            calls.push(["run", file, threads]);
            return 123;
        },
        print: message => calls.push(["print", message]),
        clearLog: () => calls.push(["clearLog"]),
        getSharePower: () => 1.25,
        sleep: async () => { throw stop; },
    };
    await assert.rejects(main(ns), error => error === stop);
    assert(calls.some(call => call[0] === "write" && call[1] === "share-home-worker.js" && call[2] && call[3] === "w"));
    assert(calls.some(call => call[0] === "run" && call[1] === "share-home-worker.js" && call[2] === 359));
    assert(calls.some(call => call[0] === "print" && call[1] === "Sharing with 359 threads"));
    assert(calls.some(call => call[0] === "clearLog"));
    process.stdout.write("3 home share admission and RAM sizing checks passed\n");
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
