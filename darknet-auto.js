/**
 * DARKNET AUTO v1.1 | Bitburner 3.0.1
 *
 * One file to paste: run darknet-auto.js
 * It creates dn-agent.js, dn-phish.js, dn-promote.js, dn-stasis.js and distributes them.
 *
 * Features: distributed exploration, reusable credentials, opportunistic auth,
 * cache opening, owner-RAM recovery, phishing (money + charisma), stock volatility
 * promotion for strongly forecast held positions, optional stasis footholds,
 * restart recovery and compact status reports.
 *
 * IMPORTANT: Some Darknet password models are intentionally puzzle-specific.
 * This automates ZeroLogon, explicit credentials and clearly revealed passwords,
 * not imaginary universal cracking. Add a password discovered manually with:
 *   run darknet-auto.js --add HOSTNAME PASSWORD
 * See: run darknet-auto.js --status
 * Optional: run darknet-auto.js --no-stasis --no-promo --no-phish
 * Existing stasis links remain in place when --no-stasis is selected.
 * Updating from v1: stop the old master and run this v1.1 master. Reachable
 * outdated agents are upgraded automatically as they are rediscovered.
 */

const CFG = {
  port: 19,                // reserved for this Darknet system
  scanMs: 10000,
  agentScanMs: 15000,
  heartbeatMs: 60000,
  authRetryMs: 180000,
  authAttemptsPerHost: 5,
  authResetMs: 15 * 60000, // retry exhausted passwords after 15 min (or on challenge change)
  maxDeployPerCycle: 6,
  maxRecoverPerCycle: 8,
  allowStasis: true,
  minStasisNeighbors: 3,  // avoid spending scarce stasis slots on shallow dead ends
  phishFraction: 0.62,    // of remaining host RAM after agent
  promoteFraction: 0.22,
  minPromoExposure: 1e9,
  minForecastEdge: 0.075,
  maxAgentRamFraction: 0.95,
  showTail: true
};

const AGENT = 'dn-agent.js';
const AGENT_VERSION = 'v1.1';
const PHISH = 'dn-phish.js';
const PROMOTE = 'dn-promote.js';
const STASIS = 'dn-stasis.js';
const PASSFILE = 'dn-passwords.txt';
const MAPFILE = 'dn-map.txt';
const EVENTS = 'dn-events.txt';
const PROGRAM = 'DarkscapeNavigator.exe';
const DEPLOY = [AGENT, PHISH, PROMOTE, STASIS, PASSFILE];

// The small agents do not rely on the ordinary ns.scan() network.
// They operate where they are running and authenticate *adjacent* Darknet hosts.
const AGENT_CODE = `
const P = __PORT__;
const VERSION = '__VERSION__';
const CONFIG = {
  scanMs: __AGENT_SCAN_MS__, retryMs: __AUTH_RETRY_MS__,
  authResetMs: __AUTH_RESET_MS__, attempts: __AUTH_ATTEMPTS__,
  deployPerCycle: __MAX_DEPLOY__, heartbeatMs: __HEARTBEAT_MS__,
  minStasisNeighbors: __MIN_STASIS_NEIGHBORS__, stasis: __STASIS__,
  phish: __PHISH__, promo: __PROMO__,
  phishFraction: __PHISH_FRACTION__, promoteFraction: __PROMOTE_FRACTION__,
  maxAgentRamFraction: __MAX_AGENT_RAM_FRACTION__
};
const FILES = ['dn-agent.js','dn-phish.js','dn-promote.js','dn-stasis.js','dn-passwords.txt'];
const AGENT = 'dn-agent.js';
const PASSFILE = 'dn-passwords.txt';

async function emit(ns,kind,detail={}) {
  try {
    await ns.writePort(P,JSON.stringify({kind,from:ns.getHostname(),at:Date.now(),...detail}));
  } catch {}
}
function load(ns) {
  try {const x=JSON.parse(ns.read(PASSFILE)||'{}');return x && typeof x==='object'?x:{};}
  catch {return {};}
}
async function save(ns,db) {
  await ns.write(PASSFILE,JSON.stringify(db),'w');
}
function canInspect(ns,h) {
  try {const x=ns.dnet.getServerDetails(h);return x?.isOnline && x?.isConnectedToCurrentServer ? x:null;}
  catch {return null;}
}
function literalCandidates(hint) {
  const out=[];
  if (typeof hint!=='string') return out;
  const patterns=[
    /(?:password|passcode|passwd|credential)\\s*(?:is|=|:|->)\\s*["']?([a-zA-Z0-9_!@#$%+.-]{1,64})/i,
    /(?:use|try)\\s+(?:the\\s+)?(?:password\\s+)?["']([^"']{1,64})["']/i
  ];
  for(const re of patterns) {const m=hint.match(re);if(m) out.push(m[1]);}
  return out;
}
function discoverWords(ns,h) {
  const out=[];
  // Local clues only. We deliberately do not guess arbitrary hint strings.
  for(const f of ns.ls(ns.getHostname()).filter(s=>/\\.(lit|txt|msg)$/i.test(s)).slice(0,100)) {
    if(f===PASSFILE)continue;
    let text='';try{text=ns.read(f).slice(0,20000);}catch{}
    if(!text || !text.includes(h))continue;
    for(const line of text.split('\\n')) {
      if(!line.includes(h))continue;
      const m=line.match(/(?:password|passwd|passcode|pw)\\s*(?:is|:|=)\\s*["\\x27]?([^\\s"\\x27,;]{1,64})/i);
      if(m)out.push(m[1]);
    }
  }
  return out;
}
function readHintLogs(r) {
  if(!r)return '';
  try{return typeof r.logs==='string'?r.logs:JSON.stringify(r.logs||r.data||'');}catch{return '';}
}
// Authentication strategies intentionally stop at supported puzzle families.
const COUNTRY = ['Austria','Belgium','Bulgaria','Croatia','Republic of Cyprus','Czech Republic',
  'Denmark','Estonia','Finland','France','Germany','Greece','Hungary','Ireland','Italy',
  'Latvia','Lithuania','Luxembourg','Malta','Netherlands','Poland','Portugal','Romania',
  'Slovakia','Slovenia','Spain','Sweden'];
const COMMON = ['123456','password','12345678','qwerty','123456789','12345','1234',
  '111111','1234567','dragon','123123','baseball','abc123','football','monkey',
  'letmein','696969','shadow','master','666666','qwertyuiop','123321','mustang',
  '1234567890','michael','654321','superman','1qaz2wsx','7777777','121212',
  'qazwsx','123qwe','trustno1','jordan','jennifer','zxcvbnm','asdfgh',
  'hunter','buster','soccer','harley','batman','andrew','tigger','sunshine',
  'iloveyou','2000','charlie','robert','thomas','hockey','ranger','daniel','starwars'];
function roman(s) {
  const vals={I:1,V:5,X:10,L:50,C:100,D:500,M:1000};
  if(!/^[IVXLCDM]+$/i.test(s))return null;
  let total=0,previous=0;
  for(const c of s.toUpperCase().split('').reverse()) {
    const v=vals[c];total+=v<previous?-v:v;previous=v;
  }
  return String(total);
}
function baseDecode(str) {
  const m=String(str).trim().match(/^(\\d{1,2}),([0-9A-Z]+)(?:\\.([0-9A-Z]+))?$/i);
  if(!m)return null;
  const base=Number(m[1]);if(base<2||base>36)return null;
  const digits='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';let answer=0;
  for(const c of m[2].toUpperCase()) {
    const d=digits.indexOf(c);if(d<0||d>=base)return null;
    answer=answer*base+d;
  }
  if(m[3]){
    let scale=base;
    for(const c of m[3].toUpperCase()){
      const d=digits.indexOf(c);if(d<0||d>=base)return null;
      answer+=d/scale;scale*=base;
    }
  }
  return Number.isFinite(answer)?String(answer):null;
}
function evalMath(s) {
  // Tiny arithmetic parser, no eval/Function, no calls or names.
  s=String(s).replace(/\\s/g,'');if(!/^[0-9+*/().-]+$/.test(s))return null;
  let i=0;
  function value() {
    if(s[i]==='-'){i++;return -value();}
    if(s[i]==='+'){i++;return value();}
    if(s[i]==='('){i++;const n=expr();if(s[i++]!==')')throw Error(')');return n;}
    const m=s.slice(i).match(/^\\d+(?:\\.\\d+)?/);if(!m)throw Error('number');
    i+=m[0].length;return Number(m[0]);
  }
  function product(){let n=value();while(s[i]==='*'||s[i]==='/'){
    const op=s[i++],right=value();n=op==='*'?n*right:n/right;
  }return n;}
  function expr(){let n=product();while(s[i]==='+'||s[i]==='-'){
    const op=s[i++],right=product();n=op==='+'?n+right:n-right;
  }return n;}
  try{const ans=expr();return i===s.length&&Number.isFinite(ans)?String(ans):null;}catch{return null;}
}
function derivePasswordCandidates(d) {
  const data=String(d.data??'').trim();
  switch(d.modelId) {
    case 'ZeroLogon': return [''];
    case 'DeskMemo_3.1':{
      const m=String(d.passwordHint||'').match(/([a-zA-Z0-9]+)\\s*$/);
      return m?[m[1]]:[];
    }
    case 'CloudBlare(tm)': return data?[data.replace(/\\D/g,'')]:[];
    case 'FreshInstall_1.0': return ['admin','password','0000','12345'];
    case 'Laika4': return ['fido','spot','rover','max'];
    case 'Pr0verFl0':return Number.isInteger(d.passwordLength)?['■'.repeat(d.passwordLength*2)]:[];
    case 'TopPass':return COMMON;
    case 'EuroZone Free':return COUNTRY;
    case 'BellaCuore':{
      const r=roman(data);return r?[r]:[];
    }
    case '110100100':{
      const bits=data.split(/\\s+/);
      return bits.length>0&&bits.every(x=>/^[01]{8}$/.test(x))?
        [bits.map(x=>String.fromCharCode(parseInt(x,2))).join('')]:[];
    }
    case 'OctantVoxel':{
      const x=baseDecode(data);return x?[x]:[];
    }
    case 'MathML':{
      const x=evalMath(data);return x?[x]:[];
    }
    case 'OrdoXenos':{
      const chunks=data.split(';');if(chunks.length!==2)return [];
      const masks=chunks[1].trim().split(/\\s+/);
      if(chunks[0].length!==masks.length||!masks.every(x=>/^[01]{8}$/.test(x)))return [];
      return [chunks[0].split('').map((c,i)=>String.fromCharCode(c.charCodeAt(0)^parseInt(masks[i],2))).join('')];
    }
    case 'PrimeTime 2':{
      // Factor manageable challenges. Avoid huge unbounded factorisation.
      try{
        let x=BigInt(data),big=1n;
        if(x<2n||x>1000000000000000000n)return [];
        for(let i=2n;i*i<=x&&i<=1000000n;i+=(i===2n?1n:2n)){
          while(x%i===0n){big=i;x/=i;}
        }
        if(x>1n)big=x;
        return big>1n?[String(big)]:[];
      }catch{return [];}
    }
    default:return [];
  }
}

async function authenticate(ns,host,d,db,triedByHost) {
  if(d.hasSession)return true;
  const recorded=db[host];
  if(typeof recorded==='string') {
    try {const r=ns.dnet.connectToSession(host,recorded);if(r?.success)return true;}catch{}
  }
  const set=new Set();
  for(const pw of derivePasswordCandidates(d))set.add(pw);
  if(typeof recorded==='string')set.add(recorded);
  for(const s of literalCandidates(d.passwordHint))set.add(s);
  for(const s of discoverWords(ns,host))set.add(s);
  // A few models explicitly mention factory/default credentials.
  if(/default|factory|common password/i.test(String(d.passwordHint||''))) {
    for(const s of ['admin','password','guest','1234'])set.add(s);
  }
  let tries=0;
  const tried=triedByHost.get(host)||new Set();
  triedByHost.set(host,tried);
  for(const pw of set) {
    if(tried.has(pw))continue;
    if(tries++>=CONFIG.attempts)break;
    tried.add(pw);
    try {
      const r=await ns.dnet.authenticate(host,pw);
      if(r?.success) {
        db[host]=pw;
        await save(ns,db);
        await emit(ns,'credential',{host,password:pw,model:d.modelId});
        return true;
      }
      // Auth logs sometimes contain an exact password or targeted hint.
      if(tries===1 && typeof ns.dnet.heartbleed==='function') {
        try {
          const req=ns.dnet.getServerRequiredCharismaLevel(host);
          if(ns.getPlayer().skills.charisma >= req) {
            const log=await ns.dnet.heartbleed(host,{peek:true});
            const text=readHintLogs(log);
            for(const v of literalCandidates(text))if(!set.has(v))set.add(v);
            if(text)await emit(ns,'hint',{host,model:d.modelId,log:text.slice(0,650)});
          }
        }catch{}
      }
    }catch(e) {
      await emit(ns,'issue',{host,where:'auth',message:String(e).slice(0,130)});
    }
  }
  return false;
}
async function loot(ns) {
  const host=ns.getHostname();
  for(const file of ns.ls(host,'.cache')) {
    try {
      const got=ns.dnet.openCache(file,true);
      await emit(ns,'cache',{host,file,result:String(JSON.stringify(got)||'').slice(0,500)});
    }catch(e) {await emit(ns,'issue',{where:'cache',file,message:String(e).slice(0,120)});}
  }
}
function workerCapacity(ns) {
  const host=ns.getHostname();
  const total=ns.getServerMaxRam(host);
  const used=ns.getServerUsedRam(host);
  return Math.max(0, Math.min(total*CONFIG.maxAgentRamFraction-used,total-used-1));
}
function runService(ns,file,fraction,enabled) {
  const host=ns.getHostname();
  const running=ns.ps(host).filter(p=>p.filename===file && p.args.includes('--managed'));
  if(!enabled) {
    // Only stop the workers owned by this controller, never user-started copies.
    for(const p of running)ns.kill(p.pid);
    return;
  }
  // Restart older services when their generated configuration changes.
  const current=running.some(p=>p.args.includes(VERSION));
  if(current || !ns.fileExists(file,host))return;
  for(const p of running)if(!ns.kill(p.pid))return;
  const cost=ns.getScriptRam(file,host);
  const room=workerCapacity(ns);
  if(!(cost>0))return;
  const threads=Math.floor(room*fraction/cost);
  if(threads<=0)return;
  const pid=ns.exec(file,host,threads,'--managed',VERSION);
  if(pid>0)emit(ns,'worker',{service:file,threads});
}
async function deploy(ns,host,db,tried) {
  const d=canInspect(ns,host);
  if(!d)return false;
  if(!await authenticate(ns,host,d,db,tried)) {
    await emit(ns,'uncracked',{host,model:d.modelId,hint:String(d.passwordHint||'').slice(0,160),depth:ns.dnet.getDepth(host)});
    return false;
  }
  try {
    const files=FILES.filter(f=>ns.fileExists(f,'home'));
    const copied=await ns.scp(files,host,'home');
    if(!copied)return false;
    const need=ns.getScriptRam(AGENT,'home');
    // Blocked owner RAM reduces effective available RAM. Free it when needed.
    for(let j=0;j<3 && ns.getServerMaxRam(host)-ns.getServerUsedRam(host)<need &&
        ns.dnet.getBlockedRam(host)>0;j++) {
      // Must run on the parent: dnet.memoryReallocation targets an adjacent server.
      const r=await ns.dnet.memoryReallocation(host);
      if(r?.success)await emit(ns,'memory',{host,remaining:ns.dnet.getBlockedRam(host)});
    }
    const running=ns.ps(host).filter(p=>p.filename===AGENT);
    if(running.some(p=>p.args.includes(VERSION)))return true;
    // Replace older agents in place so new logic and option changes actually apply.
    for(const p of running)if(!ns.kill(p.pid,host))return false;
    const pid=ns.exec(AGENT,host,1,'--agent',VERSION);
    if(pid>0){await emit(ns,'spawn',{host,pid});return true;}
    await emit(ns,'issue',{host,where:'spawn',message:'Agent did not start; insufficient free RAM or no session'});
    return false;
  }catch(e) {
    await emit(ns,'issue',{host,where:'deploy',message:String(e).slice(0,140)});
    return false;
  }
}
/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  const host=ns.getHostname();
  if(host==='home'){ns.tprint('Agent must run on a Darknet server.');return;}
  if(ns.ps(host).filter(p=>p.filename===AGENT).length>1)return;
  let db=load(ns);
  const lastTry=new Map();
  const tried=new Map();
  const challenges=new Map();
  let lastBeat=0, scanned=0;
  await emit(ns,'online',{host,ram:ns.getServerMaxRam(host)});
  // Stasis runs in a separate worker to keep the explorer's RAM low.
  while(true) {
    try {
      // Passwords copied from home/other agents can change while this PID runs.
      // Local changes already discovered are retained until the copy arrives.
      db={...db,...load(ns)};
      await loot(ns);
      const neighbors=ns.dnet.probe();
      // Preserve scarce stasis slots for shallow nodes with multiple connections.
      if(CONFIG.stasis && host!=='darkweb' && neighbors.length>=CONFIG.minStasisNeighbors &&
         ns.fileExists('dn-stasis.js',host)) {
        try {
          const depth=ns.dnet.getDepth(host),used=ns.dnet.getStasisLinkedServers();
          if(depth>=0 && depth<=1 && !used.includes(host) && used.length<ns.dnet.getStasisLinkLimit() &&
             !ns.ps(host).some(p=>p.filename==='dn-stasis.js') &&
             workerCapacity(ns)>=ns.getScriptRam('dn-stasis.js',host)) {
            ns.exec('dn-stasis.js',host,1,'--managed');
          }
        }catch{}
      }
      let promo=false;
      if(CONFIG.promo)try{promo=ns.stock.hasTixApiAccess() && ns.stock.has4SDataTixApi();}catch{}
      runService(ns,'dn-promote.js',CONFIG.promoteFraction,promo);
      runService(ns,'dn-phish.js',CONFIG.phishFraction,CONFIG.phish);
      let count=0;
      for(const child of neighbors) {
        if(child===host||child==='home'||child==='darkweb')continue;
        const d=canInspect(ns,child);
        if(!d)continue;
        const now=Date.now();
        const recorded=typeof db[child]==='string'?db[child]:null;
        const fingerprint=JSON.stringify([d.modelId??'',d.passwordHint??'',d.data??'',d.passwordLength??null]);
        const prior=challenges.get(child);
        if(!prior || prior.fingerprint!==fingerprint || prior.recorded!==recorded ||
           now-prior.firstSeen>=CONFIG.authResetMs) {
          // A changed challenge, newly-added password or expiry resets the attempts.
          tried.delete(child);
          lastTry.delete(child);
          challenges.set(child,{fingerprint,recorded,firstSeen:now});
        }
        if(now-(lastTry.get(child)||0)<CONFIG.retryMs)continue;
        lastTry.set(child,now);
        await emit(ns,'seen',{host:child,via:host,depth:ns.dnet.getDepth(child),model:d.modelId,hint:String(d.passwordHint||'').slice(0,140)});
        const ok=await deploy(ns,child,db,tried);
        if(ok)count++;
        if(count>=CONFIG.deployPerCycle)break;
      }
      scanned++;
      if(Date.now()-lastBeat>CONFIG.heartbeatMs) {
        lastBeat=Date.now();
        await emit(ns,'heartbeat',{host,neighbors:neighbors.length,scanned});
      }
    }catch(e){await emit(ns,'issue',{where:'agent-loop',message:String(e).slice(0,160)});}
    await ns.sleep(CONFIG.scanMs);
  }
}
`;

const PHISH_CODE = String.raw`
/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  while(true) {
    try {
      const r=await ns.dnet.phishingAttack();
      if(r?.success)await ns.writePort(__PORT__,JSON.stringify({kind:'phish',from:ns.getHostname(),at:Date.now(),message:String(r.message||'').slice(0,160)}));
    }catch {await ns.sleep(5000);}
  }
}
`;

const PROMOTE_CODE = String.raw`
/** @param {NS} ns */
const MIN_EXPOSURE=__MIN_PROMO_EXPOSURE__;
const MIN_EDGE=__MIN_FORECAST_EDGE__;
export async function main(ns) {
  ns.disableLog('ALL');
  while(true) {
    try {
      if(!ns.stock.hasTixApiAccess() || !ns.stock.has4SDataTixApi()) {
        await ns.sleep(20000);continue;
      }
      const ranked=[];
      for(const sym of ns.stock.getSymbols()) {
        const p=ns.stock.getPosition(sym);
        const total=p[0]+p[2];
        if(total<=0)continue;
        const f=ns.stock.getForecast(sym);
        if(p[0]>0 && f<0.5+MIN_EDGE)continue;
        if(p[2]>0 && f>0.5-MIN_EDGE)continue;
        const exposure=total*ns.stock.getPrice(sym);
        if(exposure<MIN_EXPOSURE)continue;
        ranked.push({sym,score:exposure*Math.abs(f-0.5)*ns.stock.getVolatility(sym)});
      }
      ranked.sort((a,b)=>b.score-a.score);
      if(ranked.length) {
        const r=await ns.dnet.promoteStock(ranked[0].sym);
        if(r?.success)await ns.writePort(__PORT__,JSON.stringify({kind:'promotion',from:ns.getHostname(),sym:ranked[0].sym,at:Date.now()}));
      }else await ns.sleep(12000);
    }catch {await ns.sleep(15000);}
  }
}
`;


const STASIS_CODE = String.raw`
/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  const host=ns.getHostname();
  try {
    const used=ns.dnet.getStasisLinkedServers();
    if(used.includes(host)||used.length>=ns.dnet.getStasisLinkLimit())return;
    const r=ns.dnet.setStasisLink(true);
    if(r?.success||r===true)await ns.writePort(__PORT__,JSON.stringify({kind:'stasis',host,from:host,at:Date.now()}));
  }catch{}
}
`;

function readJson(ns, file, fallback={}) {
  try {
    const value=JSON.parse(ns.read(file)||'{}');
    return value && typeof value==='object' && !Array.isArray(value)?value:fallback;
  }catch {return fallback;}
}
function fmt(ns,n){try{return ns.format.number(n,3);}catch{return String(n);}}
function agentBuildId(opts) {
  // An option or settings change triggers a replacement of remote running agents.
  return [AGENT_VERSION,opts.stasis,opts.phish,opts.promo,
    CFG.port,CFG.agentScanMs,CFG.authRetryMs,CFG.authResetMs,
    CFG.authAttemptsPerHost,CFG.maxDeployPerCycle,CFG.heartbeatMs,
    CFG.minStasisNeighbors,CFG.phishFraction,CFG.promoteFraction,
    CFG.maxAgentRamFraction,CFG.minPromoExposure,CFG.minForecastEdge].join('-');
}
async function writeFiles(ns,opts) {
  // Template all worker settings from CFG; avoid silent config drift.
  const values={
    __PORT__:CFG.port, __VERSION__:agentBuildId(opts),
    __AGENT_SCAN_MS__:CFG.agentScanMs, __AUTH_RETRY_MS__:CFG.authRetryMs,
    __AUTH_RESET_MS__:CFG.authResetMs, __AUTH_ATTEMPTS__:CFG.authAttemptsPerHost,
    __MAX_DEPLOY__:CFG.maxDeployPerCycle, __HEARTBEAT_MS__:CFG.heartbeatMs,
    __MIN_STASIS_NEIGHBORS__:CFG.minStasisNeighbors,
    __PHISH_FRACTION__:CFG.phishFraction, __PROMOTE_FRACTION__:CFG.promoteFraction,
    __MAX_AGENT_RAM_FRACTION__:CFG.maxAgentRamFraction,
    __MIN_PROMO_EXPOSURE__:CFG.minPromoExposure, __MIN_FORECAST_EDGE__:CFG.minForecastEdge,
    __STASIS__:opts.stasis, __PHISH__:opts.phish, __PROMO__:opts.promo
  };
  const render=template=>template.replace(/__[A-Z_]+__/g,key=>String(values[key]));
  await ns.write(AGENT,render(AGENT_CODE),'w');
  await ns.write(PHISH,render(PHISH_CODE),'w');
  await ns.write(PROMOTE,render(PROMOTE_CODE),'w');
  await ns.write(STASIS,render(STASIS_CODE),'w');
  if(!ns.fileExists(PASSFILE,'home'))await ns.write(PASSFILE,'{}','w');
  if(!ns.fileExists(MAPFILE,'home'))await ns.write(MAPFILE,'{}','w');
}

async function addPassword(ns,host,password) {
  const db=readJson(ns,PASSFILE);
  db[host]=password;
  await ns.write(PASSFILE,JSON.stringify(db,null,2),'w');
  ns.tprint('Saved credential for '+host+'. The running master will propagate it automatically.');
}

async function bootstrap(ns,host,db,stats,version) {
  if(host==='home')return false;
  let d;try{d=ns.dnet.getServerDetails(host);}catch{return false;}
  if(!d?.isOnline)return false;
  try {
    let session=!!d.hasSession;
    const pw=typeof db[host]==='string'?db[host]:host==='darkweb'?'':null;
    if(!session && pw!==null) {
      try {session=ns.dnet.connectToSession(host,pw)?.success===true;}catch{}
    }
    if(!session && d.isConnectedToCurrentServer && pw!==null) {
      try {session=(await ns.dnet.authenticate(host,pw))?.success===true;}catch{}
    }
    // Darkweb may be accessible directly even without an explicit session.
    if(!session && host!=='darkweb')return false;
    const copied=await ns.scp(DEPLOY.filter(f=>ns.fileExists(f,'home')),host,'home');
    if(!copied)return false;
    const running=ns.ps(host).filter(p=>p.filename===AGENT);
    if(running.some(p=>p.args.includes(version)))return true;
    // A remote session permits scp, but exec also requires a route.
    // Never kill a remote agent the master cannot relaunch. Its adjacent
    // parent agent will upgrade it when they reconnect.
    let canLaunch=!!d.isConnectedToCurrentServer;
    if(!canLaunch)try {
      canLaunch=ns.dnet.getStasisLinkedServers().includes(host) ||
        ns.getServer(host).backdoorInstalled===true;
    }catch {}
    if(!canLaunch)return running.length>0;
    for(const p of running)if(!ns.kill(p.pid,host))return false;
    const need=ns.getScriptRam(AGENT,'home');
    if(d.isConnectedToCurrentServer && session) {
      for(let j=0;j<3 && ns.getServerMaxRam(host)-ns.getServerUsedRam(host)<need &&
          ns.dnet.getBlockedRam(host)>0;j++) {
        await ns.dnet.memoryReallocation(host);
      }
    }
    const pid=ns.exec(AGENT,host,1,'--agent',version);
    if(pid>0){stats.spawned++;return true;}
  }catch(e){ns.print('Bootstrap '+host+': '+String(e));}
  return false;
}

async function processEvents(ns,state,stats) {
  let changed=false;
  let processed=0;
  while(processed<1000) {
    const msg=ns.readPort(CFG.port);
    if(msg==='NULL PORT DATA')break;
    processed++;
    let e;try{e=JSON.parse(msg);}catch{continue;}
    if(!e||typeof e.kind!=='string')continue;
    const host=typeof e.host==='string'?e.host:e.from;
    if(e.kind==='credential' && typeof e.password==='string' && host) {
      // Re-read before writing so --add commands do not get lost.
      const db=readJson(ns,PASSFILE);
      if(db[host]!==e.password){db[host]=e.password;await ns.write(PASSFILE,JSON.stringify(db,null,2),'w');}
      stats.credentials++;
    }
    if(e.kind==='cache')stats.caches++;
    if(e.kind==='phish')stats.phishing++;
    if(e.kind==='promotion')stats.promotions++;
    if(e.kind==='worker')stats.workers++;
    if(e.kind==='spawn')stats.spawned++;
    if(e.kind==='issue')stats.issues++;
    if(['seen','credential','online','heartbeat','spawn','uncracked','stasis','memory','hint'].includes(e.kind)&&host) {
      const old=state[host]||{};
      state[host]={...old,seen:Date.now(),via:e.via||old.via||e.from,
        depth:e.depth??old.depth,model:e.model||old.model,
        hint:e.hint||old.hint,log:e.log||old.log,status:e.kind,
        lastBeat:['online','heartbeat'].includes(e.kind)?Date.now():old.lastBeat};
      changed=true;
    }
    if(e.kind==='uncracked' && host && state[host])state[host].uncracked=true;
    if(e.kind==='credential' && host && state[host])state[host].uncracked=false;
    if(e.kind==='issue')ns.print('DNET ISSUE '+(e.from||'?')+' '+(e.where||'')+': '+(e.message||''));
    if(e.kind==='cache')ns.print('CACHE '+e.from+' '+e.file+' '+(e.result||''));
  }
  if(changed)await ns.write(MAPFILE,JSON.stringify(state,null,2),'w');
  return processed;
}

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  if(ns.getHostname()!=='home'){ns.tprint('Run darknet-auto.js on home.');return;}
  const args=ns.args.map(String);
  if(args[0]==='--add') {
    if(!args[1]||args.length<3){ns.tprint('Usage: run darknet-auto.js --add HOST PASSWORD');return;}
    await addPassword(ns,args[1],args.slice(2).join(' '));return;
  }
  if(args.includes('--status')) {
    const map=readJson(ns,MAPFILE), db=readJson(ns,PASSFILE);
    ns.tprint('DNET: '+Object.keys(map).length+' discovered; '+Object.keys(db).length+' credentials');
    for(const [host,s] of Object.entries(map).sort((a,b)=>(a[1].depth??999)-(b[1].depth??999)).slice(0,60)) {
      const alive=s.lastBeat && Date.now()-s.lastBeat<CFG.heartbeatMs*2.5;
      ns.tprint(host+' | depth '+(s.depth??'?')+' | '+(s.model||'?')+
        (Object.hasOwn(db,host)?' | password known':' | needs password')+
        (alive?' | active':' | inactive/unknown'));
    }
    return;
  }
  const copies=ns.ps('home').filter(p=>p.filename===ns.getScriptName());
  if(copies.length>1){ns.tprint('DNET master already running.');return;}
  if(!ns.fileExists(PROGRAM,'home')) {
    ns.tprint('Missing '+PROGRAM+'. Buy it on the Dark Web first.');return;
  }
  let usable=false;
  try{ns.dnet.probe();usable=true;}catch{}
  if(!usable){ns.tprint('Darknet API is not available in this save.');return;}
  const opts={
    stasis:CFG.allowStasis&&!args.includes('--no-stasis'),
    phish:!args.includes('--no-phish'),
    promo:!args.includes('--no-promo')
  };
  const version=agentBuildId(opts);
  await writeFiles(ns,opts);
  if(CFG.showTail && !args.includes('--no-tail'))try{ns.ui.openTail();}catch{}
  ns.tprint('DNET AUTO ONLINE | phishing '+opts.phish+', stock promotion '+opts.promo+', stasis '+opts.stasis);
  let map=readJson(ns,MAPFILE), lastReport=0, spin=0, recoverCursor=0;
  const stats={credentials:0,caches:0,workers:0,spawned:0,issues:0,phishing:0,promotions:0};
  while(true) {
    try {
      const count=await processEvents(ns,map,stats);
      // Read again to accept --add while master is running.
      const db=readJson(ns,PASSFILE);
      let candidates=[];
      try{candidates=ns.dnet.probe().filter(h=>h!=='home');}catch{}
      // Recovery from restarts: revisit known stasis-linked servers, then other known nodes.
      let stasis=[];
      try{stasis=ns.dnet.getStasisLinkedServers();}catch{}
      const known=[...new Set([...candidates,...stasis,...Object.keys(db),...Object.keys(map)])]
        .filter(host=>host!=='home');
      // Count attempts (not successes) and rotate the starting point each cycle.
      // Otherwise healthy early entries can permanently starve later nodes.
      const attempts=Math.min(CFG.maxRecoverPerCycle,known.length);
      let recovered=0;
      for(let i=0;i<attempts;i++) {
        const host=known[(recoverCursor+i)%known.length];
        if(await bootstrap(ns,host,db,stats,version))recovered++;
      }
      if(known.length)recoverCursor=(recoverCursor+attempts)%known.length;
      if(spin++%6===0 || count>0 || Date.now()-lastReport>30000) {
        if(Date.now()-lastReport>15000) {
          lastReport=Date.now();
          ns.clearLog();
          ns.print('========= DARKNET AUTO =========');
          const active=Object.values(map).filter(s=>s.lastBeat &&
            Date.now()-s.lastBeat<CFG.heartbeatMs*2.5).length;
          ns.print('Discovered: '+Object.keys(map).length+' | Active agents: '+active+' | Credentials: '+Object.keys(db).length);
          ns.print('New auth: '+stats.credentials+' | Caches: '+stats.caches+' | Workers: '+stats.workers);
          ns.print('Phishing successes: '+stats.phishing+' | Stock promotions: '+stats.promotions);
          ns.print('Agents deployed: '+stats.spawned+' | Issues: '+stats.issues);
          ns.print('Darknet neighbors of home: '+candidates.join(', '));
          ns.print('Stasis anchors: '+stasis.length);
          ns.print('Known unresolved: '+Object.entries(map).filter(([h,v])=>v.uncracked&&!Object.hasOwn(db,h)).length);
          ns.print('Saved data: '+PASSFILE+', '+MAPFILE);
          ns.print('Commands: --status, --add HOST PASSWORD');
          ns.print('===============================');
        }
      }
    }catch(e){ns.print('DNET MASTER ERROR: '+String(e));}
    await ns.sleep(CFG.scanMs);
  }
}
