import { dismissSavedStoryNotification, dismissIdleNotification, deferFactionInvitation, dismissSafeNotification, returnToTerminal } from "../ui-idle.js";
let n=0;const eq=(a,b)=>{if(a!==b)throw Error(String(a)+" != "+String(b));n++;};
const msg="Message received from unknown sender: I know you can sense it. -jump3R This message was saved as j0.msg onto your home computer.";
function fixture({text=msg,innerText=null,other=[],hidden=false,disabled=false,inert=false,icon=true,aria=null}={}){
    let clicks=0;
    const el={isConnected:true,closest:()=>hidden||inert?{}:null,getClientRects:()=>[{}]};
    const close={...el,disabled,textContent:"",className:"",querySelector:()=>icon?{}:null,getAttribute:()=>aria,click:()=>clicks++};
    const buttons=[close,...other.map(t=>({...el,textContent:t,disabled:false,querySelector:()=>null,getAttribute:()=>null,click:()=>{throw Error("unexpected control");}}))];
    const modal={...el,innerText,textContent:text,querySelectorAll:()=>buttons};
    return {modal,doc:{querySelectorAll:()=>[modal]},clicks:()=>clicks};
}
for(const options of [{},{innerText:msg.replace(" I know","\n\nI know")},{text:msg+"OK",other:["OK"]},{icon:false,aria:"Close"},{text:msg.replace("j0.msg","icarus.msg")}]){
    const f=fixture(options);eq(dismissSavedStoryNotification(f.doc),true);eq(f.clicks(),1);
}
for(const options of [{text:"Confirm purchase?"},{text:msg.replace("onto your home computer.","")},{other:["Install"]},{hidden:true},{inert:true},{disabled:true},{icon:false},{text:"Infiltration successful!"}]){
    const f=fixture(options);eq(dismissSavedStoryNotification(f.doc),false);eq(f.clicks(),0);
}
const story=fixture(), confirmation=fixture({text:"Confirm purchase?"});
eq(dismissSavedStoryNotification({querySelectorAll:()=>[story.modal,confirmation.modal]}),false);eq(story.clicks(),0);
const idle=fixture();eq(dismissIdleNotification(idle.doc),true);eq(idle.clicks(),1);
console.log(n+" saved story modal checks passed");

const invitation="You received a faction invitation. Would you like to join Volhaven? Joining this faction will prevent you from joining its enemies until your next augmentation.";
function inviteFixture({text=invitation,hidden=false,disabled=false,labels=["Join","Decide later"]}={}){
    const clicks=[];
    const el={isConnected:true,closest:()=>hidden?{}:null,getClientRects:()=>[{}]};
    const buttons=[{...el,textContent:"",disabled:false,querySelector:()=>({}),getAttribute:()=>null,click:()=>clicks.push("X")},
        ...labels.map(label=>({...el,textContent:label,disabled:disabled&&label==="Decide later",querySelector:()=>null,getAttribute:()=>null,click:()=>clicks.push(label)}))];
    const modal={...el,textContent:text,innerText:text,querySelectorAll:()=>buttons};
    return {modal,doc:{querySelectorAll:()=>[modal]},clicks};
}
for(const handler of [deferFactionInvitation,dismissSafeNotification,dismissIdleNotification]){
    const f=inviteFixture();eq(handler(f.doc),true);eq(f.clicks.join(),"Decide later");
}
for(const options of [{hidden:true},{disabled:true},{text:"Confirm purchase?"},{labels:["Decide later"]},{labels:["Join","Decide later","Install"]},{labels:["Join"]}]){
    const f=inviteFixture(options);eq(deferFactionInvitation(f.doc),false);eq(f.clicks.length,0);
}
const underneath=inviteFixture(), onTop=fixture({text:"Confirm purchase?"});
eq(dismissSafeNotification({querySelectorAll:()=>[underneath.modal,onTop.modal]}),false);
eq(underneath.clicks.length,0);
const safeStory=fixture();eq(dismissSafeNotification(safeStory.doc),true);eq(safeStory.clicks(),1);
console.log(n+" total safe notification checks passed");

const resetNotice=fixture({text:"Soft Reset!"});
eq(dismissIdleNotification(resetNotice.doc),true);eq(resetNotice.clicks(),1);
const warningNotice=fixture({text:"Warning: confirm purchase?"});
eq(dismissIdleNotification(warningNotice.doc),false);eq(warningNotice.clicks(),0);

function terminalFixture({terminal=false,modal=false,drawerVisible=true,label="Terminal"}={}){
    let clicks=0;
    const element={isConnected:true,closest:()=>null,getClientRects:()=>[{}]};
    const item={...element,textContent:label,querySelector:()=>null,click:()=>clicks++};
    const drawer={...element,querySelectorAll:()=>[item]};
    const modalElement={...element};
    const doc={getElementById:()=>terminal?{}:null,querySelectorAll:()=>modal?[modalElement]:[],
        querySelector:()=>drawerVisible?drawer:null};
    return {doc,clicks:()=>clicks};
}
const terminalPresent=terminalFixture({terminal:true});
eq(returnToTerminal(terminalPresent.doc),false);eq(terminalPresent.clicks(),0);
const modalPresent=terminalFixture({modal:true});
eq(returnToTerminal(modalPresent.doc),false);eq(modalPresent.clicks(),0);
const terminalReady=terminalFixture();
eq(returnToTerminal(terminalReady.doc),true);eq(terminalReady.clicks(),1);
const drawerMissing=terminalFixture({drawerVisible:false});
eq(returnToTerminal(drawerMissing.doc),false);eq(drawerMissing.clicks(),0);
const noTerminalItem=terminalFixture({label:"Faction"});
eq(returnToTerminal(noTerminalItem.doc),false);eq(noTerminalItem.clicks(),0);
console.log(n+" total safe notification and terminal checks passed");
