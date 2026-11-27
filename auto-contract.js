/**
 * contracts-auto.js | Bitburner 3.0.1 coding-contract autopilot
 *
 * Paste this file into Bitburner's script editor as contracts-auto.js.
 * Run on home: run contracts-auto.js
 * Optional: run contracts-auto.js --once
 * Optional: run contracts-auto.js --dry-run --once
 * Optional: run contracts-auto.js --interval=120000
 *
 * - Finds .cct files throughout the network without rooting every host.
 * - Handles all 30 contract types in Bitburner 3.0.1.
 * - Preserves native answer types (arrays, numbers, strings, BigInt).
 * - Never guesses on unknown types or retries known failed answers.
 * - Stores failed-case fingerprints in contracts-auto-failures.txt.
 * - Continuous mode scans every 60 seconds. One thread is enough.
 */

const FAILURE_FILE = 'contracts-auto-failures.txt';

function scanHosts(ns) {
  const seen = new Set(['home']);
  const queue = ['home'];
  for (let i = 0; i < queue.length; ++i) {
    for (const host of ns.scan(queue[i])) {
      if (!seen.has(host)) { seen.add(host); queue.push(host); }
    }
  }
  return queue;
}

function largestPrimeFactor(value) {
  let n = value, best = 1;
  while (n % 2 === 0) { best = 2; n /= 2; }
  for (let p = 3; p * p <= n; p += 2) {
    while (n % p === 0) { best = p; n /= p; }
  }
  return n > 1 ? n : best;
}

function maxSubarray(a) {
  let best = -Infinity, cur = 0;
  for (const x of a) { cur = Math.max(x, cur + x); best = Math.max(best, cur); }
  return best;
}

function totalWays(n, coins) {
  const ways = new Array(n + 1).fill(0);
  ways[0] = 1;
  for (const c of coins) {
    for (let x = c; x <= n; x++) ways[x] += ways[x - c];
  }
  return ways[n];
}

function spiral(a) {
  const out = [];
  if (!a.length || !a[0].length) return out;
  let top = 0, bottom = a.length - 1, left = 0, right = a[0].length - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) out.push(a[top][c]);
    top++;
    for (let r = top; r <= bottom; r++) out.push(a[r][right]);
    right--;
    if (top <= bottom) { for (let c = right; c >= left; c--) out.push(a[bottom][c]); bottom--; }
    if (left <= right) { for (let r = bottom; r >= top; r--) out.push(a[r][left]); left++; }
  }
  return out;
}

function canJump(a) {
  let reachable = 0;
  for (let i = 0; i < a.length && i <= reachable; i++) reachable = Math.max(reachable, i + a[i]);
  return +(reachable >= a.length - 1);
}

function minJumps(a) {
  const n = a.length;
  if (n <= 1) return 0;
  let jumps = 0, end = 0, far = 0;
  for (let i = 0; i < n - 1; i++) {
    if (i > far) return 0;
    far = Math.max(far, i + a[i]);
    if (i === end) {
      if (far <= i) return 0;
      jumps++;
      end = far;
      if (end >= n - 1) return jumps;
    }
  }
  return end >= n - 1 ? jumps : 0;
}

function mergeIntervals(intervals) {
  const a = intervals.map(x => [...x]).sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const v of a) {
    if (out.length && v[0] <= out[out.length - 1][1]) {
      out[out.length - 1][1] = Math.max(v[1], out[out.length - 1][1]);
    } else out.push(v);
  }
  return out;
}

function validIPs(s) {
  const out = [];
  for (let a = 1; a <= 3; a++) for (let b = 1; b <= 3; b++) {
    for (let c = 1; c <= 3; c++) {
      const d = s.length - a - b - c;
      if (d < 1 || d > 3) continue;
      const parts = [s.slice(0,a), s.slice(a,a+b), s.slice(a+b,a+b+c), s.slice(a+b+c)];
      if (parts.every(v => (v.length === 1 || v[0] !== '0') && Number(v) <= 255)) out.push(parts.join('.'));
    }
  }
  return out;
}

function trader(k, prices) {
  if (k <= 0 || !prices.length) return 0;
  if (k >= Math.floor(prices.length / 2)) {
    let sum = 0;
    for (let i = 1; i < prices.length; i++) sum += Math.max(0, prices[i] - prices[i - 1]);
    return sum;
  }
  const buy = new Array(k + 1).fill(-Infinity);
  const sell = new Array(k + 1).fill(0);
  for (const p of prices) for (let j = 1; j <= k; j++) {
    buy[j] = Math.max(buy[j], sell[j - 1] - p);
    sell[j] = Math.max(sell[j], buy[j] + p);
  }
  return sell[k];
}

function trianglePath(t) {
  const a = [...t[t.length - 1]];
  for (let r = t.length - 2; r >= 0; r--)
    for (let c = 0; c < t[r].length; c++) a[c] = t[r][c] + Math.min(a[c], a[c+1]);
  return a[0];
}

function uniquePathsI([rows, cols]) {
  const dp = new Array(cols).fill(1);
  for (let r = 1; r < rows; r++) for (let c = 1; c < cols; c++) dp[c] += dp[c-1];
  return dp[cols-1];
}

function uniquePathsII(grid) {
  const dp = new Array(grid[0].length).fill(0);
  dp[0] = grid[0][0] === 0 ? 1 : 0;
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === 1) dp[c] = 0;
      else if (c > 0) dp[c] += dp[c-1];
    }
  }
  return dp[dp.length-1];
}

function shortestGrid(grid) {
  const h = grid.length, w = grid[0].length;
  if (grid[0][0] || grid[h-1][w-1]) return '';
  const queue = [[0,0,'']];
  const visited = new Set(['0,0']);
  const dirs = [[1,0,'D'],[-1,0,'U'],[0,1,'R'],[0,-1,'L']];
  for (let i = 0; i < queue.length; i++) {
    const [r,c,path] = queue[i];
    if (r === h-1 && c === w-1) return path;
    for (const [dr,dc,ch] of dirs) {
      const nr = r+dr, nc = c+dc, key = `${nr},${nc}`;
      if (nr >= 0 && nr < h && nc >= 0 && nc < w && !grid[nr][nc] && !visited.has(key)) {
        visited.add(key); queue.push([nr,nc,path+ch]);
      }
    }
  }
  return '';
}

function sanitize(s) {
  const isValid = (v) => {
    let bal = 0;
    for (const ch of v) {
      if (ch === '(') bal++;
      else if (ch === ')') {if (--bal < 0) return false;}
    }
    return bal === 0;
  };
  let layer = new Set([s]);
  while (layer.size) {
    const good = [...layer].filter(isValid);
    if (good.length) return good.sort();
    const next = new Set();
    for (const v of layer) for (let i = 0; i < v.length; i++) {
      if (v[i] !== '(' && v[i] !== ')') continue;
      next.add(v.slice(0,i)+v.slice(i+1));
    }
    layer = next;
  }
  return [''];
}

function mathExpressions([digits, target]) {
  const result = [];
  function dfs(pos, path, value, last) {
    if (pos === digits.length) {
      if (value === target) result.push(path);
      return;
    }
    for (let end = pos+1; end <= digits.length; end++) {
      if (digits[pos] === '0' && end > pos+1) break;
      const raw = digits.slice(pos,end), val = Number(raw);
      if (pos === 0) dfs(end,raw,val,val);
      else {
        dfs(end,path+'+'+raw,value+val,val);
        dfs(end,path+'-'+raw,value-val,-val);
        dfs(end,path+'*'+raw,value-last+last*val,last*val);
      }
    }
  }
  dfs(0,'',0,0);
  return result;
}

function hammingEncode(number) {
  const data = number.toString(2);
  const b = [0];
  let j = 0;
  for (let i = 1; j < data.length; i++) {
    b[i] = (i & (i-1)) === 0 ? 0 : Number(data[j++]);
  }
  let parity = 0;
  for (let i = 1; i < b.length; i++) if (b[i]) parity ^= i;
  for (let i = 1; i < b.length; i *= 2) b[i] = (parity & i) ? 1 : 0;
  b[0] = b.reduce((sum, v) => sum + v, 0) % 2;
  return b.join('');
}

function hammingDecode(str) {
  const b = [...str].map(Number);
  let err = 0;
  for (let i = 0; i < b.length; i++) if (b[i]) err ^= i;
  if (err > 0 && err < b.length) b[err] ^= 1;
  let data = '';
  for (let i = 1; i < b.length; i++) if ((i & (i-1)) !== 0) data += b[i];
  return parseInt(data || '0',2);
}

function twoColor([n, edges]) {
  const adj = Array.from({length:n}, () => []);
  for (const [a,b] of edges) { adj[a].push(b); adj[b].push(a); }
  const color = Array(n).fill(-1);
  for (let root = 0; root < n; root++) {
    if (color[root] >= 0) continue;
    color[root] = 0;
    const queue = [root];
    for (let i = 0; i < queue.length; i++) for (const v of adj[queue[i]]) {
      if (color[v] === color[queue[i]]) return [];
      if (color[v] < 0) {color[v] = 1 - color[queue[i]]; queue.push(v);}
    }
  }
  return color;
}

function rle(s) {
  let out = '';
  for (let i = 0; i < s.length;) {
    let j = i+1;
    while (j < s.length && s[j] === s[i] && j-i < 9) j++;
    out += (j-i) + s[i]; i = j;
  }
  return out;
}

function lzDecode(s) {
  let out = '', i = 0, literal = true;
  while (i < s.length) {
    const len = Number(s[i++]);
    if (!Number.isInteger(len) || len < 0 || len > 9) throw Error('Invalid LZ length');
    if (literal) {
      if (i+len > s.length) throw Error('Invalid LZ literal');
      out += s.slice(i,i+len); i += len;
    } else if (len > 0) {
      const offset = Number(s[i++]);
      if (!Number.isInteger(offset) || offset < 1 || offset > 9 || offset > out.length)
        throw Error('Invalid LZ offset');
      for (let j = 0; j < len; j++) out += out[out.length-offset];
    }
    literal = !literal;
  }
  return out;
}

// Shortest-path search for a provably minimum-length Bitburner LZ encoding.
// State (position, next chunk kind); an explicit '0' switches kinds.
function lzEncode(s) {
  const n = s.length, size = 2*(n+1);
  if (!n) return '';
  const cost = Array(size).fill(Infinity), path = Array(size).fill(null);
  const visited = new Uint8Array(size);
  cost[0] = 0; path[0] = '';
  const update = (from, to, piece) => {
    const nc = cost[from] + piece.length;
    if (nc < cost[to]) {cost[to] = nc; path[to] = path[from] + piece;}
  };
  for (let iter = 0; iter < size; iter++) {
    let u = -1;
    for (let v = 0; v < size; v++) if (!visited[v] && (u < 0 || cost[v] < cost[u])) u = v;
    if (u < 0 || cost[u] === Infinity) break;
    visited[u] = 1;
    const pos = Math.floor(u/2), kind = u%2;
    if (pos === n) return path[u];
    update(u, pos*2+(1-kind), '0');
    if (kind === 0) {
      for (let len = 1; len <= 9 && pos+len <= n; len++)
        update(u, (pos+len)*2+1, String(len)+s.slice(pos,pos+len));
    } else {
      for (let offset = 1; offset <= 9 && offset <= pos; offset++) {
        for (let len = 1; len <= 9 && pos+len <= n; len++) {
          if (s[pos+len-1] !== s[pos+len-1-offset]) break;
          update(u,(pos+len)*2, String(len)+String(offset));
        }
      }
    }
  }
  throw Error('LZ encoder could not find solution');
}

function caesar([plain,shift]) {
  return [...plain].map(ch => ch === ' ' ? ' ' :
    String.fromCharCode(65+((ch.charCodeAt(0)-65-shift)%26+26)%26)).join('');
}

function vigenere([plain,key]) {
  return [...plain].map((ch,i) => String.fromCharCode(65+
    (ch.charCodeAt(0)-65+key.charCodeAt(i%key.length)-65)%26)).join('');
}

function bigSqrtNearest(input) {
  const n = BigInt(input);
  if (n < 0n) throw Error('Negative square root');
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length/2));
  while (true) {
    const next = (x + n/x) >> 1n;
    if (next >= x) break;
    x = next;
  }
  const lower = n - x*x, upper = (x+1n)*(x+1n)-n;
  return lower < upper ? x : x+1n;
}

function primesInRange([lower,upper]) {
  if (upper < 2 || upper < lower) return 0;
  const lo = Math.max(2,lower);
  const max = Math.floor(Math.sqrt(upper));
  const composite = new Uint8Array(max+1);
  const primes = [];
  for (let p = 2; p <= max; p++) {
    if (composite[p]) continue;
    primes.push(p);
    for (let k = p*p; k <= max; k+=p) composite[k] = 1;
  }
  const block = new Uint8Array(upper-lo+1);
  for (const p of primes) {
    const start = Math.max(p*p, Math.ceil(lo/p)*p);
    for (let k = start; k <= upper; k+=p) block[k-lo] = 1;
  }
  let count = 0;
  for (const flag of block) if (!flag) count++;
  return count;
}

function largestZeroRectangle(grid) {
  const rows = grid.length, cols = grid[0].length;
  const heights = new Array(cols).fill(0);
  let bestArea = 0, result = [[0,0],[0,0]];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) heights[c] = grid[r][c] === 0 ? heights[c]+1 : 0;
    const stack = [];
    for (let c = 0; c <= cols; c++) {
      const current = c === cols ? 0 : heights[c];
      while (stack.length && heights[stack[stack.length-1]] > current) {
        const index = stack.pop(), h = heights[index];
        const left = stack.length ? stack[stack.length-1]+1 : 0;
        const area = h * (c-left);
        if (area > bestArea) {
          bestArea = area;
          result = [[r-h+1,left],[r,c-1]];
        }
      }
      stack.push(c);
    }
  }
  if (bestArea === 0) throw Error('No zero rectangle');
  return result;
}

const SOLVERS = {
  'Find Largest Prime Factor': largestPrimeFactor,
  'Subarray with Maximum Sum': maxSubarray,
  'Total Ways to Sum': n => totalWays(n, Array.from({length:n-1},(_,i)=>i+1)),
  'Total Ways to Sum II': ([n,coins]) => totalWays(n,coins),
  'Spiralize Matrix': spiral,
  'Array Jumping Game': canJump,
  'Array Jumping Game II': minJumps,
  'Merge Overlapping Intervals': mergeIntervals,
  'Generate IP Addresses': validIPs,
  'Algorithmic Stock Trader I': p => trader(1,p),
  'Algorithmic Stock Trader II': p => trader(Math.floor(p.length/2),p),
  'Algorithmic Stock Trader III': p => trader(2,p),
  'Algorithmic Stock Trader IV': ([k,p]) => trader(k,p),
  'Minimum Path Sum in a Triangle': trianglePath,
  'Unique Paths in a Grid I': uniquePathsI,
  'Unique Paths in a Grid II': uniquePathsII,
  'Shortest Path in a Grid': shortestGrid,
  'Sanitize Parentheses in Expression': sanitize,
  'Find All Valid Math Expressions': mathExpressions,
  'HammingCodes: Integer to Encoded Binary': hammingEncode,
  'HammingCodes: Encoded Binary to Integer': hammingDecode,
  'Proper 2-Coloring of a Graph': twoColor,
  'Compression I: RLE Compression': rle,
  'Compression II: LZ Decompression': lzDecode,
  'Compression III: LZ Compression': lzEncode,
  'Encryption I: Caesar Cipher': caesar,
  'Encryption II: Vigenère Cipher': vigenere,
  'Square Root': bigSqrtNearest,
  'Total Number of Primes': primesInRange,
  'Largest Rectangle in a Matrix': largestZeroRectangle,
};

function keyOf(host, file, type, data) {
  const str = JSON.stringify([host,file,type,data],(_,v)=>
    typeof v === 'bigint' ? v.toString()+'n' : v);
  // Store complete fingerprint, not a weak hash that could collide.
  return str;
}

function answerIsUsable(type, data, answer) {
  if (answer === undefined || answer === null) return false;
  if (typeof answer === 'number') return Number.isFinite(answer);
  if (typeof answer === 'bigint') return type === 'Square Root' && answer >= 0n;
  if (typeof answer === 'string') {
    if (type === 'Compression III: LZ Compression') return lzDecode(answer) === data;
    if (type === 'HammingCodes: Integer to Encoded Binary') return /^[01]+$/.test(answer);
    return true;
  }
  if (Array.isArray(answer)) return true;
  return false;
}

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  if (ns.getHostname() !== 'home') {
    ns.tprint('Run contracts-auto.js on home so failure history is persistent.');
    return;
  }
  const args = ns.args.map(String);
  const once = args.includes('--once');
  const dryRun = args.includes('--dry-run');
  const verbose = args.includes('--verbose');
  const intervalArg = args.find(x => x.startsWith('--interval='));
  const interval = intervalArg ? Number(intervalArg.split('=')[1]) : 60000;
  if (!Number.isFinite(interval) || interval < 5000) {
    ns.tprint('Invalid interval; use --interval=60000 or higher.');
    return;
  }
  const instances = ns.ps('home').filter(p => p.filename === ns.getScriptName());
  if (instances.some(p => p.pid !== ns.pid)) {
    ns.tprint('contracts-auto.js is already running; stopping duplicate.');
    return;
  }
  const failed = new Set();
  try {
    const raw = ns.read(FAILURE_FILE);
    if (raw) for (const key of JSON.parse(raw)) failed.add(key);
  } catch {ns.print('Failed-case history unreadable; starting fresh.');}

  const counters = {solved:0, failed:0, unsupported:0, skipped:0, errors:0};
  ns.tprint(`CONTRACTS AUTO ONLINE | ${Object.keys(SOLVERS).length} types | ${dryRun?'DRY RUN':once?'ONE PASS':'CONTINUOUS'}`);
  while (true) {
    const hosts = scanHosts(ns);
    let found = 0, solvedNow = 0;
    for (const host of hosts) {
      const files = ns.ls(host, '.cct').filter(f => f.endsWith('.cct'));
      for (const file of files) {
        found++;
        try {
          const type = ns.codingcontract.getContractType(file,host);
          const solve = SOLVERS[type];
          if (!solve) {
            counters.unsupported++;
            if (verbose) ns.print(`UNKNOWN ${host}/${file}: ${type}`);
            continue;
          }
          const data = ns.codingcontract.getData(file,host);
          const key = keyOf(host,file,type,data);
          if (failed.has(key)) {counters.skipped++; continue;}
          let answer = solve(data);
          if (!answerIsUsable(type,data,answer)) {
            counters.errors++;
            ns.print(`SKIP invalid answer: ${type} ${host}/${file}`);
            continue;
          }
          if (dryRun) {
            ns.tprint(`DRY RUN ${host}/${file} (${type}): ${typeof answer==='bigint'?answer.toString():JSON.stringify(answer)}`);
            continue;
          }
          const triesBefore = ns.codingcontract.getNumTriesRemaining(file,host);
          const reward = ns.codingcontract.attempt(answer,file,host);
          if (reward) {
            counters.solved++; solvedNow++;
            ns.tprint(`SOLVED ${type} @ ${host}/${file}: ${reward}`);
          } else {
            counters.failed++;
            failed.add(key);
            await ns.write(FAILURE_FILE,JSON.stringify([...failed].slice(-2000)),'w');
            ns.tprint(`FAILED ${type} @ ${host}/${file}. No automatic retry; remaining attempts: ${Math.max(0,triesBefore-1)}`);
          }
        } catch(e) {
          counters.errors++;
          ns.print(`ERROR ${host}/${file}: ${String(e)}`);
        }
        await ns.sleep(0);
      }
    }
    ns.print(`Scanned ${hosts.length} servers; ${found} contracts; solved this scan: ${solvedNow}; total solved: ${counters.solved}; failed: ${counters.failed}; skipped: ${counters.skipped}; unsupported: ${counters.unsupported}; errors: ${counters.errors}`);
    if (once) break;
    await ns.sleep(interval);
  }
}
