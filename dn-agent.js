
const P = 19;
const VERSION = 'v1.1-true-true-true-19-15000-180000-900000-5-6-60000-3-0.62-0.22-0.95-1000000000-0.075';
const CONFIG = {
  scanMs: 15000, retryMs: 180000,
  authResetMs: 900000, attempts: 5,
  deployPerCycle: 6, heartbeatMs: 60000,
  minStasisNeighbors: 3, stasis: true,
  phish: true, promo: true,
  phishFraction: 0.62, promoteFraction: 0.22,
  maxAgentRamFraction: 0.95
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
    /(?:password|passcode|passwd|credential)\s*(?:is|=|:|->)\s*["']?([a-zA-Z0-9_!@#$%+.-]{1,64})/i,
    /(?:use|try)\s+(?:the\s+)?(?:password\s+)?["']([^"']{1,64})["']/i
  ];
  for(const re of patterns) {const m=hint.match(re);if(m) out.push(m[1]);}
  return out;
}
function discoverWords(ns,h) {
  const out=[];
  // Local clues only. We deliberately do not guess arbitrary hint strings.
  for(const f of ns.ls(ns.getHostname()).filter(s=>/\.(lit|txt|msg)$/i.test(s)).slice(0,100)) {
    if(f===PASSFILE)continue;
    let text='';try{text=ns.read(f).slice(0,20000);}catch{}
    if(!text || !text.includes(h))continue;
    for(const line of text.split('\n')) {
      if(!line.includes(h))continue;
      const m=line.match(/(?:password|passwd|passcode|pw)\s*(?:is|:|=)\s*["\x27]?([^\s"\x27,;]{1,64})/i);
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
  const m=String(str).trim().match(/^(\d{1,2}),([0-9A-Z]+)(?:\.([0-9A-Z]+))?$/i);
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
  s=String(s).replace(/\s/g,'');if(!/^[0-9+*/().-]+$/.test(s))return null;
  let i=0;
  function value() {
    if(s[i]==='-'){i++;return -value();}
    if(s[i]==='+'){i++;return value();}
    if(s[i]==='('){i++;const n=expr();if(s[i++]!==')')throw Error(')');return n;}
    const m=s.slice(i).match(/^\d+(?:\.\d+)?/);if(!m)throw Error('number');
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
      const m=String(d.passwordHint||'').match(/([a-zA-Z0-9]+)\s*$/);
      return m?[m[1]]:[];
    }
    case 'CloudBlare(tm)': return data?[data.replace(/\D/g,'')]:[];
    case 'FreshInstall_1.0': return ['admin','password','0000','12345'];
    case 'Laika4': return ['fido','spot','rover','max'];
    case 'Pr0verFl0':return Number.isInteger(d.passwordLength)?['■'.repeat(d.passwordLength*2)]:[];
    case 'TopPass':return COMMON;
    case 'EuroZone Free':return COUNTRY;
    case 'BellaCuore':{
      const r=roman(data);return r?[r]:[];
    }
    case '110100100':{
      const bits=data.split(/\s+/);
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
      const masks=chunks[1].trim().split(/\s+/);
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
