/** @param {NS} ns */
export async function main(ns) {
    const target = String(ns.args[0] || "The-Cave");
    const queue = ["home"];
    const parents = new Map([["home", null]]);
    for (let i = 0; i < queue.length; i++) {
        const host = queue[i];
        if (host === undefined)
            continue;
        for (const next of ns.scan(host)) {
            if (parents.has(next))
                continue;
            parents.set(next, host);
            queue.push(next);
        }
    }
    if (!parents.has(target)) {
        ns.tprint(`ERROR: ${target} not found on the network.`);
        return;
    }
    const path = [];
    let host = target;
    while (host != null) {
        path.unshift(host);
        host = parents.get(host);
    }
    ns.tprint("PATH: " + path.join(" -> "));
    ns.tprint("CONNECT COMMANDS:");
    for (const host of path.slice(1)) {
        ns.tprint(`connect ${host}`);
    }
}
