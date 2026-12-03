const assert = require("node:assert/strict");
const { main } = require("../worker.js");

async function run() {
    const calls = [];
    let ramChecks = 0;
    const ns = {
        getHostname: () => "darkweb",
        dnet: {
            getBlockedRam: host => {
                calls.push(["blocked", host]);
                return ++ramChecks < 3 ? 4 : 0;
            },
            memoryReallocation: async host => calls.push(["reallocate", host]),
            openCache: async file => calls.push(["open", file]),
            phishingAttack: async () => calls.push(["phish"]),
        },
        ls: async (host, suffix) => {
            calls.push(["ls", host, suffix]);
            return ["one.cache", "two.cache"];
        },
    };

    await main(ns);
    assert.deepEqual(calls, [
        ["blocked", "darkweb"],
        ["reallocate", "darkweb"],
        ["blocked", "darkweb"],
        ["reallocate", "darkweb"],
        ["blocked", "darkweb"],
        ["ls", "darkweb", ".cache"],
        ["open", "one.cache"],
        ["open", "two.cache"],
    ]);

    let phishingCalls = 0;
    const stop = new Error("stop after first phishing attempt");
    const phishingNs = {
        getHostname: () => "n00dles",
        dnet: {
            getBlockedRam: () => 0,
            memoryReallocation: async () => {},
            openCache: async () => {},
            phishingAttack: async () => {
                phishingCalls += 1;
                throw stop;
            },
        },
        ls: async () => [],
    };
    await assert.rejects(main(phishingNs), error => error === stop);
    assert.equal(phishingCalls, 1);
    process.stdout.write("2 Darknet worker cache and phishing flow checks passed\n");
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
