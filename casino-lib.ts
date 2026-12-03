import type { NS } from './types/NetscriptDefinitions.js';

type CasinoElement = HTMLElement;
type CasinoClick = (element: CasinoElement) => Promise<unknown>;
type CasinoFinder = (xpath: string, retries?: number, error?: string | null, required?: boolean) => Promise<CasinoElement | null>;

export async function checkForKickedOut(
    tryfindElement: (xpath: string, retries: number) => Promise<CasinoElement | null>,
    click: CasinoClick,
    ns: Pick<NS, 'print'> | null = null,
    retries = 10,
): Promise<boolean> {
    let closeModal: CasinoElement | null;
    do {
        const kickedOut = await tryfindElement(
            "//*[contains(normalize-space(.), 'Alright cheater get out of here') and contains(normalize-space(.), 'not allowed here anymore')]",
            retries);
        if (kickedOut !== null) return true;
        closeModal = await tryfindElement("//button[normalize-space(.)='Decide later']", retries);
        if (closeModal) {
            if (ns) ns.print("Found a faction invitation modal that needs to be closed.");
            await click(closeModal);
            continue;
        }
        closeModal = await tryfindElement("//button[contains(@class,'closeButton')]", retries);
        if (!closeModal) break;
        if (ns) ns.print("Found a modal that needs to be closed.");
        await click(closeModal);
    } while (closeModal !== null);
    return false;
}

export async function findCasinoSaveButton(findRequiredElement: CasinoFinder): Promise<CasinoElement | null> {
    return await findRequiredElement("//button[@aria-label = 'save game']", 100,
        `Sorry, couldn't find the Overview Save (💾) button. Is your "Overview" panel collapsed or modded?`, true);
}

export async function saveCasinoGame(
    ns: Pick<NS, 'sleep'>,
    click: CasinoClick,
    btnSaveGame: CasinoElement,
    saveSleepTime = 0,
): Promise<void> {
    if (saveSleepTime) await ns.sleep(saveSleepTime);
    await click(btnSaveGame);
    if (saveSleepTime) await ns.sleep(saveSleepTime);
}

export async function ensureInAevum(
    ns: Pick<NS, 'getPlayer'>,
    click: CasinoClick,
    findRequiredElement: CasinoFinder,
    travelToAevum: (() => Promise<boolean>) | null = null,
): Promise<void> {
    if (ns.getPlayer().city === "Aevum")
        return;
    if (ns.getPlayer().money < 200000)
        throw new Error("Sorry, you need at least 200k to travel to the casino.");

    let travelled = false;
    if (travelToAevum) {
        try { travelled = await travelToAevum(); } catch { }
    }

    if (!travelled) {
        await click((await findRequiredElement("//div[@role='button' and ./div/p/text()='Travel']"))!);
        await click((await findRequiredElement("//span[contains(@class,'travel') and ./text()='A']"))!);
        const confirm = await findRequiredElement("//button[p/text()='Travel']", 5);
        if (confirm)
            await click(confirm);
    }

    if (ns.getPlayer().city !== "Aevum")
        throw new Error(`We thought we travelled to Aevum, but we're apparently still in ${ns.getPlayer().city}...`);
}

export async function navigateToCasino(
    ns: unknown,
    click: CasinoClick,
    findRequiredElement: CasinoFinder,
    goToCasino: (() => Promise<boolean>) | null = null,
): Promise<void> {
    let success = false;
    if (goToCasino) {
        try { success = await goToCasino(); } catch { }
    }
    if (!success) {
        await click((await findRequiredElement("//div[(@role = 'button') and (contains(., 'City'))]", 15,
            `Couldn't find the "🏙 City" menu button. Is your "World" nav menu collapsed?`))!);
        await click((await findRequiredElement("//span[@aria-label = 'Iker Molina Casino']"))!);
    }
}

export async function openCasinoGame(
    click: CasinoClick,
    findRequiredElement: CasinoFinder,
    gameButtonText: string,
    retries = 15,
): Promise<void> {
    await click((await findRequiredElement(`//button[contains(text(), '${gameButtonText}')]`, retries))!);
}
