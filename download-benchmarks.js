// Manually export the two newest benchmark segments. Does not stop automation.
export function latestBenchmarks(files,count=2){
    const pattern=/^benchmark-(?:bn\d+-(\d+)|(unscoped))-(\d+)\.txt$/;
    return files.map(file=>{
        const name=file.replace(/^\//,""),match=name.match(pattern);
        return match?{file,name,nodeStart:Number(match[1]||0),part:Number(match[3])}:null;
    }).filter(Boolean).sort((a,b)=>b.nodeStart-a.nodeStart||b.part-a.part)
        .slice(0,count);
}
export async function main(ns){
    if(ns.getHostname()!=="home"){ns.tprint("Run this script on home.");return;}
    const files=latestBenchmarks(ns.ls("home","benchmark-"));
    if(!files.length){ns.tprint("No benchmark segments found.");return;}
    const win=eval("window"),doc=eval("document");
    // Snapshot both files before opening any native Save As dialogs.
    const snapshots=files.map(({file,name})=>({name,content:ns.read(file)}));
    for(const [i,{name,content}] of snapshots.entries()){
        const url=win.URL.createObjectURL(new win.Blob([content],{type:"text/plain"}));
        try{
            const a=doc.createElement("a");
            a.href=url;a.download=name;a.click();
            ns.tprint("Download requested: "+name);
        }catch(error){
            ns.tprint("Download failed for "+name+": "+String(error)+". Use download "+name);
        }finally{
            win.setTimeout(()=>win.URL.revokeObjectURL(url),10000);
        }
        if(i+1<snapshots.length)await ns.sleep(1500);
    }
    ns.tprint("Save both files if prompted. Original benchmarks remain on home.");
}
