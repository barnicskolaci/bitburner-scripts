import { jsonReplacer } from 'helpers.js'
export async function main(ns) { let r;try{r=JSON.stringify(
    (() => {
                    const result = {
                        money: ns.getMoneySources().sinceInstall.darknet || 0,
                        max: 0, used: 0, active: 0, logs: []
                    };

                    for (const host of JSON.parse(ns.args[0])) {
                        if (!ns.dnet.isDarknetServer(host)) continue;

                        try {
                            const processes = ns.ps(host);
                            const workers = processes.filter(p =>
                                /(^|\/)darknet[^/]*\.js$/.test(p.filename)
                            );

                            if (!workers.length) continue;

                            result.active++;
                            result.max += ns.getServerMaxRam(host);
                            result.used += ns.getServerUsedRam(host);

                            for (const p of workers)
                                result.logs.push([
                                    p.pid, ns.getScriptLogs(p.pid)
                                ]);
                        } catch {}
                    }

                    return result;
                })()
, jsonReplacer);}catch(e){r="ERROR: "+(typeof e=='string'?e:e?.message??JSON.stringify(e));}
const f="/Temp/darknet-hud-sample.txt"; if(ns.read(f)!==r) ns.write(f,r,'w') }