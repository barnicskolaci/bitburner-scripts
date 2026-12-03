import type { NS } from '../types/NetscriptDefinitions.js';

/** @param {NS} ns **/
export async function main(ns: NS): Promise<void> {
	await ns.share();
}
