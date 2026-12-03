import assert from 'node:assert/strict';
import { jsonReplacer } from '../helpers.js';
import { main } from '../Tasks/contractor.js.solver.js';

function createNs(contractRows, { attemptResult = 'reward' } = {}) {
    const files = new Map();
    const output = { attempts: [], prints: [], terminal: [], toasts: [], sleeps: [], writes: [] };
    return {
        args: [JSON.stringify(contractRows, jsonReplacer)],
        output,
        print: message => output.prints.push(message),
        tprint: message => output.terminal.push(message),
        toast: (...args) => output.toasts.push(args),
        read: path => files.get(path) ?? '',
        async write(path, contents, mode) {
            output.writes.push([path, contents, mode]);
            files.set(path, contents);
            return true;
        },
        async sleep(ms) { output.sleeps.push(ms); },
        codingcontract: {
            attempt(answer, contract, hostname, options) {
                output.attempts.push({ answer, contract, hostname, options });
                return attemptResult;
            },
        },
    };
}

function row(type, data, contract = type) {
    return { type, dataJson: JSON.stringify(data, jsonReplacer), contract: `${contract}.cct`, hostname: 'n00dles' };
}

async function solveAll(rows) {
    const ns = createNs(rows);
    await main(ns);
    assert.equal(ns.output.attempts.length, rows.length, 'every known contract is submitted');
    assert.ok(ns.output.attempts.every(({ options }) => options?.returnReward === true));
    assert.equal(ns.output.sleeps.length, rows.length);
    return ns.output.attempts.map(({ answer }) => answer);
}

const cases = [
    [row('Find Largest Prime Factor', 13195), 29],
    [row('Subarray with Maximum Sum', [1, 2, -1, 4]), 6],
    [row('Total Ways to Sum', 5), 6],
    [row('Total Ways to Sum II', [10, [1, 2, 5]]), 10],
    [row('Spiralize Matrix', [[1, 2, 3], [4, 5, 6]]), [1, 2, 3, 6, 5, 4]],
    [row('Array Jumping Game', [2, 0, 0]), 1],
    [row('Array Jumping Game II', [2, 0, 0]), 1],
    [row('Merge Overlapping Intervals', [[1, 3], [2, 4], [5, 8]]), '[1,4],[5,8]'],
    [row('Generate IP Addresses', '25525511135'), ['255.255.11.135', '255.255.111.35']],
    [row('Algorithmic Stock Trader I', [1, 5, 2, 6]), '5'],
    [row('Algorithmic Stock Trader II', [1, 5, 2, 6]), '8'],
    [row('Algorithmic Stock Trader III', [1, 5, 2, 6]), '8'],
    [row('Algorithmic Stock Trader IV', [2, [1, 5, 2, 6]]), 8],
    [row('Minimum Path Sum in a Triangle', [[1], [2, 3], [4, 5, 6]]), 7],
    [row('Unique Paths in a Grid I', [3, 3]), 6],
    [row('Unique Paths in a Grid II', [[0, 0], [0, 0]]), 2],
    [row('Shortest Path in a Grid', [[0, 0], [1, 0]]), 'RD'],
    [row('Sanitize Parentheses in Expression', '()())()'), ['(())()', '()()()']],
    [row('Find All Valid Math Expressions', ['123', 6]), ['1+2+3', '1*2*3']],
    [row('Proper 2-Coloring of a Graph', [3, [[0, 1], [1, 2]]]), [0, 1, 0]],
    [row('Compression I: RLE Compression', 'aaabcc'), '3a1b2c'],
    [row('Compression II: LZ Decompression', '3abc'), 'abc'],
    [row('Encryption I: Caesar Cipher', ['BCD', 1]), 'ABC'],
    [row('Encryption II: Vigenère Cipher', ['ATTACKATDAWN', 'LEMON']), 'LXFOPVEFRNHR'],
    [row('Square Root', 9n), 3n],
    [row('Largest Rectangle in a Matrix', [[0, 0], [0, 1]]), [[0, 0], [0, 1]]],
    [row('Total Number of Primes', [1, 10]), 4],
];

const invalidInput = createNs([row('Find Largest Prime Factor', 'not a number')]);
await assert.rejects(main(invalidInput), /Invalid input data for coding contract/);
assert.equal(invalidInput.output.attempts.length, 0, 'invalid contract data is never submitted');

const actualAnswers = await solveAll(cases.map(([contract]) => contract));
for (let index = 0; index < cases.length; index++) {
    const [contract, expected] = cases[index];
    assert.deepEqual(actualAnswers[index], expected, contract.type);
}

const encoded = (await solveAll([row('HammingCodes: Integer to Encoded Binary', 8)]))[0];
assert.match(encoded, /^[01]+$/);
assert.equal((await solveAll([row('HammingCodes: Encoded Binary to Integer', encoded)]))[0], 8);

const lzPlaintext = 'abracadabra';
const lzEncoded = (await solveAll([row('Compression III: LZ Compression', lzPlaintext)]))[0];
assert.equal((await solveAll([row('Compression II: LZ Decompression', lzEncoded)]))[0], lzPlaintext);

console.log(`${cases.length + 4} contract algorithms, BigInt transport, and compression round-trips passed; invalid-input guard passed`);
