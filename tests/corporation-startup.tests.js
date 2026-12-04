import assert from 'node:assert/strict';
import { main } from '../corporation.js';

function makeNs() {
  const events = [];
  const files = new Map();
  const exit = new Error('expected corporation startup gate');
  const ns = {
    pid: 17,
    flags: schema => Object.fromEntries(schema),
    print: message => events.push(['print', message]),
    tprint: message => events.push(['tprint', message]),
    write: (path, contents) => { files.set(path, String(contents)); },
    read: path => files.get(path) ?? '',
    disableLog: name => events.push(['disableLog', name]),
    sleep: async () => {},
    run: scriptPath => {
      const script = files.get(scriptPath) ?? '';
      const resultPath = script.match(/const f="([^"]+)"/)?.[1];
      if (!resultPath) return 0;
      const result = script.includes('getOwnedSourceFiles')
        ? []
        : script.includes('getResetInfo')
          ? { currentNode: 1 }
          : null;
      files.set(resultPath, JSON.stringify(result));
      return 23;
    },
    getResetInfo: () => ({ currentNode: 1 }),
    ui: { openTail: pid => events.push(['openTail', pid]) },
    exit: () => { throw exit; },
    corporation: new Proxy({}, {
      get: (_target, method) => { throw new Error(`Corporation API should not be read before the SF3 gate: ${String(method)}`); },
    }),
  };
  return { ns, events, exit };
}

{
  const { ns, events, exit } = makeNs();
  await assert.rejects(main(ns), error => error === exit);
  assert.ok(events.some(event => event[0] === 'print' && event[1].includes('Corporation API is unavailable')));
  assert.ok(events.some(event => event[0] === 'openTail' && event[1] === 17));
}

console.log('Corporation Source-File startup gate passed');
