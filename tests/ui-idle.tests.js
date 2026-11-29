import { dismissSavedStoryNotification, dismissIdleNotification } from "../ui-idle.js";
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
