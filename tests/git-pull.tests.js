import assert from 'node:assert/strict';
import { autocomplete, main, rewriteFileForSubfolder } from '../git-pull.js';

function createNs(options, { scriptName = 'git-pull.js', files = {} } = {}) {
  const output = { downloads: [], prints: [], terminal: [], runs: [], writes: [] };
  const disk = new Map(Object.entries(files));
  return {
    args: [],
    output,
    flags: () => options,
    getScriptName: () => scriptName,
    print: (message) => output.prints.push(message),
    tprint: (message) => output.terminal.push(message),
    async wget(url, path) {
      output.downloads.push({ url, path });
      return true;
    },
    run: (path) => output.runs.push(path),
    ls: (host) => host === 'home' ? ['main.js', 'data.txt', 'Temp/cache.js', 'benchmark-local.txt', 'notes.md'] : [],
    read: (path) => disk.get(path) ?? '',
    write(path, contents, mode) {
      output.writes.push({ path, contents, mode });
      disk.set(path, contents);
      return true;
    },
  };
}

function options(overrides = {}) {
  return {
    github: 'user',
    repository: 'repo',
    branch: 'test-branch',
    download: [],
    'new-file': [],
    subfolder: '',
    extension: ['.js', '.ns', '.txt', '.script'],
    'omit-folder': ['Temp/'],
    'status-file': '',
    'strict-listing': false,
    'skip-cleanup': false,
    'preserve-config': false,
    parallel: 8,
    ...overrides,
  };
}

const autocompleteCalls = [];
const completionData = {
  scripts: ['main.js', 'worker.js'],
  flags(schema) { autocompleteCalls.push(schema); },
};
assert.deepEqual(autocomplete(completionData, ['git-pull', '--download', '']), completionData.scripts);
assert.deepEqual(autocomplete(completionData, ['git-pull', '--branch']), []);
assert.equal(autocompleteCalls.length, 2);

const directNs = createNs(options({
  download: ['worker.js'],
  'new-file': ['config.txt', 'worker.js'],
  subfolder: '/sandbox/',
}));
const originalFetch = globalThis.fetch;
let fetchCalls = 0;
globalThis.fetch = async () => {
  fetchCalls++;
  throw new Error('unexpected listing request');
};
try {
  await main(directNs);
} finally {
  globalThis.fetch = originalFetch;
}
assert.equal(fetchCalls, 0, 'an explicit download list skips repository discovery');
assert.deepEqual(directNs.output.downloads.map(({ path }) => path), ['sandbox/config.txt', 'sandbox/worker.js']);
assert.ok(directNs.output.downloads[0].url.startsWith('https://raw.githubusercontent.com/user/repo/test-branch/config.txt?ts='));
assert.deepEqual(directNs.output.runs, ['sandbox/cleanup.js']);

const requiredFiles = [
  'refresh.js', 'harvest-launch.js', 'intelligence-harvest.js', 'soa-surplus.js', 'soa-policy.js',
  'progression-investment-policy.js', 'victory-policy.js', 'benchmark-policy.js',
  'infiltration-reward-policy.js', 'stock-influence-policy.js', 'stock-coordination.js',
];
const defaultRepoNs = createNs(options({ github: 'barnicskolaci', repository: 'bitburner-scripts' }));
globalThis.fetch = async () => ({ json: async () => [] });
try {
  await main(defaultRepoNs);
} finally {
  globalThis.fetch = originalFetch;
}
assert.deepEqual(defaultRepoNs.output.downloads.map(({ path }) => path), requiredFiles,
  'the curated default-repository compatibility list is always included');

const recursiveNs = createNs(options({ subfolder: 'mirror' }));
const listingCalls = [];
globalThis.fetch = async (url) => {
  listingCalls.push(url);
  let body;
  if (url.endsWith('/contents/?ref=test-branch')) {
    body = [
      { type: 'file', path: 'root.js' },
      { type: 'file', path: 'benchmark-local.txt' },
      { type: 'dir', path: 'folder' },
      { type: 'dir', path: 'Temp' },
    ];
  } else if (url.endsWith('/contents/folder?ref=test-branch')) {
    body = [
      { type: 'file', path: 'folder/data.txt' },
      { type: 'dir', path: 'folder/nested' },
    ];
  } else if (url.endsWith('/contents/folder/nested?ref=test-branch')) {
    body = [{ type: 'file', path: 'folder/nested/worker.script' }];
  } else {
    throw new Error(`Unexpected listing URL: ${url}`);
  }
  return { json: async () => body };
};
try {
  await main(recursiveNs);
} finally {
  globalThis.fetch = originalFetch;
}
// One git-trees attempt (rejected by this mock), then three recursive contents listings.
assert.equal(listingCalls.length, 4, 'repository folders are discovered recursively');
assert.deepEqual(recursiveNs.output.downloads.map(({ path }) => path), [
  'mirror/root.js',
  'mirror/folder/data.txt',
  'mirror/folder/nested/worker.script',
]);

const fallbackNs = createNs(options());
globalThis.fetch = async () => { throw new Error('API limit'); };
try {
  await main(fallbackNs);
} finally {
  globalThis.fetch = originalFetch;
}
assert.deepEqual(fallbackNs.output.downloads.map(({ path }) => path), ['main.js', 'data.txt']);
assert.ok(fallbackNs.output.terminal.some((message) => message.includes('Failed to get a repository listing')));

const rewriteNs = createNs(options({ subfolder: 'mirror' }), {
  files: {
    'mirror/script.js': "const subfolder = '';\nimport helper from './helper.js';\nimport shared from '../shared.js';",
  },
});
await main(rewriteNs);
rewriteFileForSubfolder(rewriteNs, 'mirror/script.js');
assert.equal(rewriteNs.output.writes.at(-1)?.contents,
  "const subfolder = 'mirror/';\nimport helper from 'mirror/helper.js';\nimport shared from '../shared.js';");
assert.equal(rewriteNs.output.writes.at(-1)?.mode, 'w');

console.log('git-pull autocomplete, direct selection, recursive listing, fallback, omission, and subfolder rewrite checks passed');
