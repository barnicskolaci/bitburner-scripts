const assert = require("node:assert/strict");
const { autocomplete, main } = require("../grep.js");

async function run() {
    const printed = [];
    const ns = {
        args: [],
        tprint: value => printed.push(value),
        read: file => file === "notes.txt" ? "alpha\nbeta alpha\ngamma" : "",
        ls: host => host === "home" ? ["notes.txt"] : [],
    };

    await main(ns);
    assert.match(printed.pop(), /^INFO: Searches for text in files\./);

    ns.args = ["notes.txt", "alpha"];
    await main(ns);
    assert.equal(printed.pop(), 'Found 2 occurrences of the string "alpha" in file notes.txt:\n  1: alpha\n  2: beta alpha');

    ns.args = ["gamma"];
    await main(ns);
    assert.equal(printed.pop(), 'Found 1 occurrences of the string "gamma" in file notes.txt:\n  3: gamma');

    ns.args = ["missing.txt", "alpha"];
    await main(ns);
    assert.match(printed.pop(), /^ERROR: File not found: "missing\.txt"/);

    assert.deepEqual(autocomplete({ scripts: ["a.js"] }, ["grep.js"]), ["a.js"]);
    assert.deepEqual(autocomplete({ scripts: ["a.js"] }, ["grep.js", "a.js"]), []);
    process.stdout.write("6 grep usage, search, missing-file, and autocomplete checks passed\n");
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
