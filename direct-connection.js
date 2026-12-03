function isTerminalInput(value) {
    return value !== null && 'value' in value && typeof value.value === 'string';
}
function hasOnChange(value) {
    return typeof value === 'object' && value !== null && 'onChange' in value && typeof value.onChange === 'function';
}
export async function main(ns) {
    // Three steps in this process. 
    // 1.Map the servers in levels, stored in a matrix, with each server object containing a pointer to the previous level server its connected to. 
    // 2. Then navigate the matrix to build out all the required aliases. 
    // 3. Finally, run the alias command. 
    // The steps are marked by the three main functions at the end.
    // Work around the RAM cost of document
    const doc = eval('document');
    // Acquire a reference to the terminal text field
    const terminalInputElement = doc.getElementById("terminal-input");
    if (!isTerminalInput(terminalInputElement))
        throw new TypeError("terminal-input is not available");
    const terminalInput = terminalInputElement;
    // Get a reference to the React event handler.
    const handler = Object.keys(terminalInput)[1];
    if (handler === undefined)
        throw new TypeError("terminal-input React handler is not available");
    const reactHandler = terminalInput[handler];
    if (!hasOnChange(reactHandler))
        throw new TypeError("terminal-input React onChange handler is not available");
    const onChange = reactHandler.onChange;
    //Create an enter press
    const enterPress = new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        keyCode: 13
    });
    // Holds terminal command for building the alias
    let aliasString = '';
    const serverMatrix = [];
    // Home node must be backdoored elsewise the direct connections won't work	
    const homeNode = 'home';
    // Quick object to check for duplicates as the network is mapped
    const isInServerMatrix = {
        'home': true
    };
    // Function for step 1
    function mapServers() {
        const firstLayer = [];
        const homeScan = ns.scan(homeNode);
        class Server {
            name;
            parentCoordinates;
            constructor(name, parentCoordinates) {
                this.name = name;
                // Pointer to previous server on the way to home
                this.parentCoordinates = parentCoordinates;
            }
        }
        // Create first layer of servers
        for (let server of homeScan) {
            firstLayer.push(new Server(server, homeNode));
        }
        serverMatrix.push(firstLayer);
        // Loops that build out the matrix
        for (let i = 0; i < serverMatrix.length; i++) {
            const currentLayer = serverMatrix[i];
            if (!currentLayer)
                continue;
            for (let j = 0; j < currentLayer.length; j++) {
                const currentServer = currentLayer[j];
                if (!currentServer)
                    continue;
                let nextLayer = serverMatrix[i + 1];
                if (!nextLayer) {
                    nextLayer = [];
                    serverMatrix.push(nextLayer);
                }
                // Add new connected servers for mapping, make sure there are no dupes, and add them into the matrix with
                const serverList = ns.scan(currentServer.name);
                for (let server of serverList) {
                    if (isInServerMatrix[server]) {
                        // ns.tprint(`Skipped server ${server} because it was found in our tracker obj`)
                        // ns.tprint(`${isInServerMatrix[server]}`)
                        continue;
                    }
                    const parentCoordinates = [i, j];
                    nextLayer.push(new Server(server, parentCoordinates));
                    isInServerMatrix[server] = true;
                }
            }
        }
        // Removes final empty array from the matrix
        serverMatrix.pop();
        ns.write('server_graph.txt', JSON.stringify(serverMatrix), 'w');
    }
    //===============================================================================================
    // Recursive function that builds out a path by following each servers pointers to its parent
    function pathBuilder(path, coordinates) {
        if (coordinates === homeNode) {
            path.push(homeNode);
            return path;
        }
        const [layerIndex, serverIndex] = coordinates;
        const nextStep = serverMatrix[layerIndex]?.[serverIndex];
        if (!nextStep)
            return path;
        let parentCoordinates = nextStep.parentCoordinates;
        path.push(nextStep.name);
        if (parentCoordinates === homeNode) {
            path.push(homeNode);
            return path;
        }
        return pathBuilder(path, nextStep.parentCoordinates);
    }
    async function generateAliasString() {
        ns.write('test_paths.txt', '', 'w');
        for (let i = serverMatrix.length - 1; i >= 0; i--) {
            const layer = serverMatrix[i];
            if (!layer)
                continue;
            for (let j = 0; j < layer.length; j++) {
                const server = layer[j];
                if (!server)
                    continue;
                let target = server.name;
                let aliasName = '';
                let path = pathBuilder([target], server.parentCoordinates);
                let pathString = '';
                for (let a = path.length - 1; a >= 0; a--) {
                    if (path[a] !== homeNode) {
                        pathString += `connect ${path[a]};`;
                    }
                }
                //Sadly '.' isn't usable in the alias so this replaces that
                for (let char of target) {
                    if (char === '.') {
                        aliasName += 'dot';
                    }
                    else {
                        aliasName += char;
                    }
                }
                let homeNodeConnection;
                if (homeNode === 'home') {
                    homeNodeConnection = 'home';
                }
                else {
                    homeNodeConnection = `connect ${homeNode}`;
                }
                ns.tprint(`Created shortest path from home to ${target}`);
                const newAlias = `alias -g c${aliasName.toLowerCase()}="${homeNodeConnection};${pathString}";`;
                aliasString += newAlias;
                let writeString = `Looking for a path from home to ${target}: ${newAlias}\n`;
                ns.write('test_paths.txt', writeString, 'a');
            }
        }
    }
    //===========================================================================================
    // Runs in the terminal whatever string is passed to the function
    function terminalCommand(str) {
        terminalInput.value = str;
        onChange({ target: terminalInput });
        terminalInput.dispatchEvent(enterPress);
    }
    //===============================================================================================
    mapServers();
    generateAliasString();
    terminalCommand(aliasString);
}
