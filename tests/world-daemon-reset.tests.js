import { worldDaemonResetValue } from "../victory-policy.js";
const live={target:6000,hacking:3228,xp:64425744.9,mult:8.599,xpRate:22150,ageMs:3600000};
const eq=(n,a,e)=>{if(a!==e)throw Error(n+": "+a+" != "+e);};
// 2026-12-05 live evaluation: direct ETA ~2.6 years, queued 1.4x hacking XP must now justify the install.
eq("1.4x exp installs",worldDaemonResetValue({...live,expGain:1.4}).allow,true);
eq("no gain keeps cycle",worldDaemonResetValue({...live}).allow,false);
eq("recovery window",worldDaemonResetValue({...live,expGain:1.4,ageMs:60000}).allow,false);
eq("nearly done keeps cycle",worldDaemonResetValue({...live,hacking:5990,xp:1.4e12,expGain:1.05}).allow,false);
console.log("4 world daemon reset tests passed");
