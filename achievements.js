import { instanceCount } from './helpers.js';
/** @param {NS} ns **/
export async function main(ns) {
    if (await instanceCount(ns) > 1)
        return; // Prevent multiple instances of this script from being started, even with different args.
    eval('ns.bypass(document)'); // bypass
    eval('ns.exploit()'); // undocumented
    eval('ns.rainbow("noodles")'); // rainbow
    window.performance.now = function () { return 0; }; // time compression
    eval('ns.alterReality()'); // Only part of: reality alteration
    const unclickable = document.getElementById('unclickable');
    if (!unclickable)
        throw new Error("Could not find the 'unclickable' overlay element.");
    Object.assign(unclickable, { style: "display: block;position: absolute;top: 50%;left: 50%;width: 100px;height: 100px;z-index: 10000;background: red;" });
    const parent = unclickable.parentNode;
    if (!parent)
        throw new Error("The 'unclickable' overlay has no parent element.");
    parent.addEventListener('click', () => {
        const unclickableElement = document.getElementById('unclickable');
        if (!unclickableElement)
            throw new Error("Could not find the 'unclickable' overlay element.");
        Object.assign(unclickableElement, { style: "display: none; visibility: hidden;" });
        // unclickableElement.click();
    }, true); // unclickable
    function toExponential() { return null; }
    Object.defineProperty(Number.prototype, 'toExponential', {
        value: toExponential,
        writable: true,
        enumerable: false,
        configurable: true,
    }); // prototype tampering
}
