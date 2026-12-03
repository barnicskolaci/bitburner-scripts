let options;
const argsSchema = [
    ['github', 'barnicskolaci'],
    ['repository', 'bitburner-scripts'],
    ['branch', 'main'],
    ['download', []], // By default, all supported files in the repository will be downloaded. Override with just a subset of files here
    ['new-file', []], // If a repository listing fails, only files returned by ns.ls() will be downloaded. You can add additional files to seek out here.
    ['subfolder', ''], // Can be set to download to a sub-folder that is not part of the remote repository structure
    ['extension', ['.js', '.ns', '.txt', '.script']], // Files to download by extension
    ['omit-folder', ['Temp/']], // Skip generated runtime folders in both remote and fallback listings.
    ['status-file', ''], // Optional machine-readable result for refresh.js
    ['strict-listing', false], // Never silently fall back to an incomplete local listing
    ['skip-cleanup', false], // Preserve live-reset state during an ordinary restart
    ['preserve-config', false],
    ['parallel', 8], // Maximum concurrent file downloads. Use 1 for sequential mode.
];

export function autocomplete(data, args) {
    data.flags(argsSchema);
    const lastFlag = args.length > 1 ? args[args.length - 2] : null;
    if (["--download", "--subfolder", "--omit-folder"].includes(lastFlag))
        return data.scripts;
    return [];
}

/** @param {NS} ns
 * Will try to download a fresh version of every file on the current server.
 * You are responsible for:
 * - Backing up your save / scripts first (try `download *` in the terminal)
 * - Ensuring you have no local changes that you don't mind getting overwritten **/
export async function main(ns) {
    options = ns.flags(argsSchema);
    if(options['status-file'])await ns.write(options['status-file'],JSON.stringify({ok:false,pid:ns.pid,phase:'updating'}),'w');
    // Once upon a time, the game API required folders to have a leading slash
    // As of 2.3.1, not only is this no longer needed, but it can break the game.
    options.subfolder = options.subfolder ? trimSlash(options.subfolder) : // Remove leading slash from any user-specified folder
        ns.getScriptName().substring(0, ns.getScriptName().lastIndexOf('/')); // Default to the current folder
    const baseUrl = `raw.githubusercontent.com/${options.github}/${options.repository}/${options.branch}/`;
    const listed=options.download.length>0?options.download:await repositoryListing(ns);
    // Fallback listing otherwise silently omits newly added workers.
    const required=options.github==="barnicskolaci"&&options.repository==="bitburner-scripts"&&options.download.length===0?
        ["refresh.js","harvest-launch.js","intelligence-harvest.js","soa-surplus.js","soa-policy.js","progression-investment-policy.js","victory-policy.js","benchmark-policy.js","infiltration-reward-policy.js","stock-influence-policy.js","stock-coordination.js"]:[];
    if(options['strict-listing']&&options.download.length===0&&(!Array.isArray(listed)||!listed.includes('autopilot.js')))throw Error('Incomplete repository listing');
    const filesToDownload=[...new Set([...options['new-file'],...listed,...required].map(trimSlash))].filter(p=>p&&!isOmittedPath(p)&&!(options['preserve-config']&&p.endsWith('.config.txt')&&ns.fileExists(pathJoin(options.subfolder,p))));
    const parallel=normalizeParallelism(options.parallel);
    const started=Date.now();
    ns.tprint(`INFO: Updating ${filesToDownload.length} files (up to ${parallel} parallel downloads).`);
    const results=await downloadInBatches(ns,filesToDownload,baseUrl,parallel);
    const failed=results.filter(r=>!r.ok);
    ns.tprint(`INFO: Pull complete in ${((Date.now()-started)/1000).toFixed(1)}s: ${results.length-failed.length}/${results.length} updated, ${failed.length} failed.`);
    if(failed.length){
        ns.tprint("WARNING: Failed files: "+failed.map(r=>r.path).join(", ")+". Retry the pull before restarting automation.");
        return;
    }
    if(options['status-file'])await ns.write(options['status-file'],JSON.stringify({ok:true,pid:ns.pid,updated:results.map(r=>r.path)}),'w');
    // Ordinary manual pulls retain their original cleanup behaviour.
    if(!options['skip-cleanup'])ns.run(pathJoin(options.subfolder, `cleanup.js`));
}

// Bounded batches: only wget promises overlap. All writes for subfolder
// rewriting and all summary messages occur after the batch has settled.
export function normalizeParallelism(value) {
    const n=Number(value);
    return Number.isFinite(n)?Math.min(16,Math.max(1,Math.floor(n))):8;
}
async function downloadInBatches(ns,files,baseUrl,parallel) {
    const results=[];
    const timestamp=Date.now();
    for(let offset=0;offset<files.length;offset+=parallel){
        const batch=files.slice(offset,offset+parallel).map(file=>({
            path:pathJoin(options.subfolder,file),
            url:"https://"+pathJoin(baseUrl,file)
        }));
        const settled=await Promise.allSettled(batch.map(async entry=>
            ns.wget(entry.url+"?ts="+timestamp,entry.path)));
        for(let i=0;i<batch.length;i++){
            const entry=batch[i], result=settled[i];
            let ok=false, reason="";
            if(result.status==="fulfilled"&&result.value){
                try { ok=rewriteFileForSubfolder(ns,entry.path); }
                catch(error){reason=String(error);}
            } else {
                reason=result.status==="rejected"?String(result.reason):"wget returned false";
            }
            results.push({path:entry.path,ok});
            if(ok)ns.tprint(`SUCCESS: Updated "${entry.path}" to the latest from ${entry.url}`);
            else ns.tprint(`WARNING: "${entry.path}" was not updated: ${reason||"rewrite failed"}.`);
        }
    }
    return results;
}

/** Removes leading and trailing slashes from the specified string */
function trimSlash(s) {
    // Once upon a time, the game API required folders to have a leading slash
    // As of 2.3.1, not only is this no longer needed, but it can break the game.
    if (s.startsWith('/'))
        s = s.slice(1);
    if (s.endsWith('/'))
        s = s.slice(0, -1);
    return s;
}

/** Joins all arguments as components in a path, e.g. pathJoin("foo", "bar", "/baz") = "foo/bar/baz" **/
function pathJoin(...args) {
    return trimSlash(args.filter(s => !!s).join('/').replace(/\/\/+/g, '/'));
}

/** @param {NS} ns
 * Rewrites a file with path substitions to handle downloading to a subfolder. **/
export function rewriteFileForSubfolder(ns, path) {
    if (!options.subfolder || path.includes('git-pull.js'))
        return true;
    let contents = ns.read(path);
    // Replace subfolder reference in helpers.js getFilePath:
    contents = contents.replace(`const subfolder = ''`, `const subfolder = '${options.subfolder}/'`);
    // Replace any imports, which can't use getFilePath, but only if they don't specify a relative path (../)
    contents = contents.replace(/from '(\.\/)?((?!\.\.\/).*)'/g, `from '${pathJoin(options.subfolder, '$2')}'`);
    ns.write(path, contents, 'w');
    return true;
}

function isOmittedPath(path) {
    const normalized = trimSlash(path);
    // These files belong to the local experiment, never to a repository download.
    if (/^benchmark(?:[.-][^/]+)?\.txt$/.test(normalized)) return true;
    return options['omit-folder'].some(dir => {
        const omit = trimSlash(dir);
        return omit && (normalized === omit || normalized.startsWith(omit + '/'));
    });
}

/** @param {NS} ns
 * Gets a list of files to download, either from the github repository (if supported), or using a local directory listing **/
async function repositoryListing(ns, folder = '') {
    // Note: Limit of 60 free API requests per day, don't over-do it
    if(folder===""){
        try {
            const treeUrl=`https://api.github.com/repos/${options.github}/${options.repository}/git/trees/${encodeURIComponent(options.branch)}?recursive=1`;
            const response=await fetch(treeUrl);
            if(!response.ok)throw new Error("HTTP "+response.status);
            const tree=await response.json();
            if(tree.truncated||!Array.isArray(tree.tree))throw new Error("Incomplete tree");
            return tree.tree.filter(f=>f.type==="blob"&&!isOmittedPath(f.path)&&options.extension.some(ext=>f.path.endsWith(ext))).map(f=>f.path);
        }catch(error){
            ns.print("INFO: Recursive listing unavailable; using existing directory listing: "+String(error));
        }
    }
    const listUrl = `https://api.github.com/repos/${options.github}/${options.repository}/contents/${folder}?ref=${options.branch}`
    let response = null;
    try {
        response = await fetch(listUrl); // Raw response
        // Expect an array of objects: [{path:"", type:"[file|dir]" },{...},...]
        response = await response.json(); // Deserialized
        // Sadly, we must recursively retrieve folders, which eats into our 60 free API requests per day.
        const folders = response.filter(f => f.type == "dir" && !isOmittedPath(f.path)).map(f => f.path);
        let files = response.filter(f => f.type == "file" && !isOmittedPath(f.path)).map(f => f.path)
            .filter(f => options.extension.some(ext => f.endsWith(ext)));
        ns.print(`The following files exist at ${listUrl}\n${files.join(", ")}`);
        for (const folder of folders)
            files = files.concat((await repositoryListing(ns, folder))
                .map(f => `/${f}`)); // Game requires folders to have a leading slash
        return files;
    } catch (error) {
        if (folder !== '' || options['strict-listing']) throw error; // Propagate the error if this was a recursive call.
        ns.tprint(`WARNING: Failed to get a repository listing (GitHub API request limit of 60 reached?): ${listUrl}` +
            `\nResponse Contents (if available): ${JSON.stringify(response ?? '(N/A)')}\nError: ${String(error)}`);
        // Fallback, assume the user already has a copy of all files in the repo, and use it as a directory listing
        return ns.ls('home').filter(name => options.extension.some(ext => name.endsWith(ext)) &&
            !isOmittedPath(name));
    }
}