import type { NS } from '@ns';

type GitPullOptions = {
    github: string;
    repository: string;
    branch: string;
    download: string[];
    'new-file': string[];
    subfolder: string;
    extension: string[];
    'omit-folder': string[];
    'strict-listing': boolean;
};

type ScriptArgument = string | number | boolean;
type FlagValues = { [key: string]: ScriptArgument | string[] };
type GitHubListingEntry = { path: string; type: string };
type AutocompleteInput = {
    flags(schema: [string, string | number | boolean | string[]][]): unknown;
    scripts: string[];
};

let options: GitPullOptions | undefined;
const argsSchema: [string, string | number | boolean | string[]][] = [
    ['github', 'barnicskolaci'],
    ['repository', 'bitburner-scripts'],
    ['branch', 'main'],
    ['download', []], // By default, all supported files in the repository will be downloaded. Override with just a subset of files here
    ['new-file', []], // If a repository listing fails, only files returned by ns.ls() will be downloaded. You can add additional files to seek out here.
    ['subfolder', ''], // Can be set to download to a sub-folder that is not part of the remote repository structure
    ['extension', ['.js', '.ns', '.txt', '.script']], // Files to download by extension
    ['omit-folder', ['Temp/']], // Skip generated runtime folders in both remote and fallback listings.
    ['strict-listing', false], // Never silently fall back to an incomplete local listing.
];

export function autocomplete(data: AutocompleteInput, args: string[]): string[] {
    data.flags(argsSchema);
    const lastFlag = args.length > 1 ? args[args.length - 2] ?? '' : '';
    if (["--download", "--subfolder", "--omit-folder"].includes(lastFlag))
        return data.scripts;
    return [];
}

/** @param {NS} ns
 * Will try to download a fresh version of every file on the current server.
 * You are responsible for:
 * - Backing up your save / scripts first (try `download *` in the terminal)
 * - Ensuring you have no local changes that you don't mind getting overwritten **/
export async function main(ns: NS): Promise<void> {
    options = parseOptions(ns.flags(argsSchema));
    // Once upon a time, the game API required folders to have a leading slash
    // As of 2.3.1, not only is this no longer needed, but it can break the game.
    currentOptions().subfolder = currentOptions().subfolder ? trimSlash(currentOptions().subfolder) : // Remove leading slash from any user-specified folder
        ns.getScriptName().substring(0, ns.getScriptName().lastIndexOf('/')); // Default to the current folder
    const baseUrl = `raw.githubusercontent.com/${currentOptions().github}/${currentOptions().repository}/${currentOptions().branch}/`;
    const listed=currentOptions().download.length>0?currentOptions().download:await repositoryListing(ns);
    // Fallback listing otherwise silently omits newly added workers.
    const required=currentOptions().github==="barnicskolaci"&&currentOptions().repository==="bitburner-scripts"&&currentOptions().download.length===0?
        ["harvest-launch.js","intelligence-harvest.js","soa-surplus.js","soa-policy.js","progression-investment-policy.js","victory-policy.js","benchmark-policy.js","infiltration-reward-policy.js","stock-influence-policy.js","stock-coordination.js"]:[];
    const filesToDownload=[...new Set([...currentOptions()['new-file'],...listed,...required])].filter(p=>!isOmittedPath(p));
    for (const localFilePath of filesToDownload) {
        let fullLocalFilePath = pathJoin(currentOptions().subfolder, localFilePath);
        const remoteFilePath = `https://` + pathJoin(baseUrl, localFilePath);
        ns.print(`Trying to update "${fullLocalFilePath}" from ${remoteFilePath} ...`);
        if (await ns.wget(`${remoteFilePath}?ts=${new Date().getTime()}`, fullLocalFilePath) && rewriteFileForSubfolder(ns, fullLocalFilePath))
            ns.tprint(`SUCCESS: Updated "${fullLocalFilePath}" to the latest from ${remoteFilePath}`);
        else
            ns.tprint(`WARNING: "${fullLocalFilePath}" was not updated. (Currently running, or not located at ${remoteFilePath}?)`)
    }
    ns.tprint(`INFO: Pull complete. If you have any questions or issues, create an issue on github or join the ` +
        `Bitburner Discord channel "#Insight's-scripts": https://discord.com/channels/415207508303544321/935667531111342200`);
    // Remove any temp files / scripts from the prior version
    ns.run(pathJoin(options.subfolder, `cleanup.js`));
}

/** Removes leading and trailing slashes from the specified string */
function trimSlash(s: string): string {
    // Once upon a time, the game API required folders to have a leading slash
    // As of 2.3.1, not only is this no longer needed, but it can break the game.
    if (s.startsWith('/'))
        s = s.slice(1);
    if (s.endsWith('/'))
        s = s.slice(0, -1);
    return s;
}

/** Joins all arguments as components in a path, e.g. pathJoin("foo", "bar", "/baz") = "foo/bar/baz" **/
function pathJoin(...args: string[]): string {
    return trimSlash(args.filter(s => !!s).join('/').replace(/\/\/+/g, '/'));
}

/** @param {NS} ns
 * Rewrites a file with path substitions to handle downloading to a subfolder. **/
export function rewriteFileForSubfolder(ns: NS, path: string): boolean {
    if (!currentOptions().subfolder || path.includes('git-pull.js'))
        return true;
    let contents = ns.read(path);
    // Replace subfolder reference in helpers.js getFilePath:
    contents = contents.replace(`const subfolder = ''`, `const subfolder = '${currentOptions().subfolder}/'`);
    // Replace any imports, which can't use getFilePath, but only if they don't specify a relative path (../)
    contents = contents.replace(/from '(\.\/)?((?!\.\.\/).*)'/g, `from '${pathJoin(currentOptions().subfolder, '$2')}'`);
    ns.write(path, contents, 'w');
    return true;
}

function isOmittedPath(path: string): boolean {
    const normalized = trimSlash(path);
    // These files belong to the local experiment, never to a repository download.
    if (/^benchmark(?:[.-][^/]+)?\.txt$/.test(normalized)) return true;
    return currentOptions()['omit-folder'].some(dir => {
        const omit = trimSlash(dir);
        return omit && (normalized === omit || normalized.startsWith(omit + '/'));
    });
}

/** @param {NS} ns
 * Gets a list of files to download, either from the github repository (if supported), or using a local directory listing **/
async function repositoryListing(ns: NS, folder = ''): Promise<string[]> {
    // Note: Limit of 60 free API requests per day, don't over-do it
    const listUrl = `https://api.github.com/repos/${currentOptions().github}/${currentOptions().repository}/contents/${folder}?ref=${currentOptions().branch}`
    let response: unknown = null;
    try {
        const apiResponse = await fetch(listUrl); // Raw response
        // Expect an array of objects: [{path:"", type:"[file|dir]" },{...},...]
        response = await apiResponse.json(); // Deserialized
        // Sadly, we must recursively retrieve folders, which eats into our 60 free API requests per day.
        if (!isGitHubListing(response)) throw new TypeError('GitHub listing response must be an array');
        const folders = response.filter(f => f.type == "dir" && !isOmittedPath(f.path)).map(f => f.path);
        let files = response.filter(f => f.type == "file" && !isOmittedPath(f.path)).map(f => f.path)
            .filter(f => currentOptions().extension.some(ext => f.endsWith(ext)));
        ns.print(`The following files exist at ${listUrl}\n${files.join(", ")}`);
        for (const folder of folders)
            files = files.concat((await repositoryListing(ns, folder))
                .map(f => `/${f}`)); // Game requires folders to have a leading slash
        return files;
    } catch (error) {
        if (folder !== '' || currentOptions()['strict-listing']) throw error; // Propagate the error if this was a recursive call.
        ns.tprint(`WARNING: Failed to get a repository listing (GitHub API request limit of 60 reached?): ${listUrl}` +
            `\nResponse Contents (if available): ${JSON.stringify(response ?? '(N/A)')}\nError: ${String(error)}`);
        // Fallback, assume the user already has a copy of all files in the repo, and use it as a directory listing
        return ns.ls('home').filter(name => currentOptions().extension.some(ext => name.endsWith(ext)) &&
            !isOmittedPath(name));
    }
}

function parseOptions(flags: FlagValues): GitPullOptions {
    return {
        github: readStringFlag(flags, 'github'),
        repository: readStringFlag(flags, 'repository'),
        branch: readStringFlag(flags, 'branch'),
        download: readStringArrayFlag(flags, 'download'),
        'new-file': readStringArrayFlag(flags, 'new-file'),
        subfolder: readStringFlag(flags, 'subfolder'),
        extension: readStringArrayFlag(flags, 'extension'),
        'omit-folder': readStringArrayFlag(flags, 'omit-folder'),
    };
}

function readStringFlag(flags: FlagValues, name: string): string {
    const value = flags[name];
    if (typeof value !== 'string') throw new TypeError(`Expected --${name} to be a string`);
    return value;
}

function readStringArrayFlag(flags: FlagValues, name: string): string[] {
    const value = flags[name];
    if (!Array.isArray(value) || !value.every((item): item is string => typeof item === 'string')) {
        throw new TypeError(`Expected --${name} values to be strings`);
    }
    return value;
}

function currentOptions(): GitPullOptions {
    if (options === undefined) throw new Error('git-pull options are not initialized');
    return options;
}

function isGitHubListing(value: unknown): value is GitHubListingEntry[] {
    return Array.isArray(value) && value.every((entry: unknown) =>
        typeof entry === 'object' && entry !== null && 'path' in entry && typeof entry.path === 'string' &&
        'type' in entry && typeof entry.type === 'string');
}
