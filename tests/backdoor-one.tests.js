import assert from 'node:assert/strict';
import { main } from '../Tasks/backdoor-all-servers.js.backdoor-one.js';

const success = { installed: 0, toasts: [] };
await main({
    args: ['n00dles'],
    singularity: { installBackdoor: async () => { success.installed++; } },
    toast: (...args) => success.toasts.push(args),
});
assert.equal(success.installed, 1);
assert.deepEqual(success.toasts, [['Backdoored n00dles', 'success']]);

const failure = new Error('not rooted');
const printed = [];
await assert.rejects(main({
    args: [],
    singularity: { installBackdoor: async () => { throw failure; } },
    toast: () => assert.fail('failed installation must not toast success'),
    tprint: message => printed.push(message),
}), error => error === failure);
assert.match(printed[0], /intended for \(unspecified server\)/);
assert.match(printed[0], /not rooted/);
console.log('3 backdoor child success and error checks passed');