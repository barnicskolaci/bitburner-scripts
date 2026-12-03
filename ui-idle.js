// Idle UI helpers for Bitburner 3.0.1. No Netscript APIs or polling loop.
function visible(element) {
    return !!element && element.isConnected && !element.closest('[inert],[aria-hidden="true"]') &&
        element.getClientRects().length > 0;
}
function textOf(element) {
    return (element?.textContent || "").replace(/\s+/g, " ").trim();
}
function activeModals(doc) {
    return Array.from(doc.querySelectorAll(".MuiModal-root")).filter(visible);
}
function closeControl(button) {
    return !!(button.querySelector('svg[data-testid="CloseIcon"]') ||
        /closeButton/i.test(button.className || "") || button.getAttribute("aria-label") === "Close");
}
// Story alerts are informational, and the game saves the .msg separately.
// Safe even while another automation worker owns navigation. Never dismiss a different modal.
export function dismissSavedStoryNotification(doc = eval("document")) {
    try {
        const modal = activeModals(doc).at(-1);
        if (!modal)
            return false;
        const text = (modal.innerText || modal.textContent || "").replace(/\s+/g, " ").trim();
        const buttons = Array.from(modal.querySelectorAll("button"))
            .filter((button) => visible(button) && !button.disabled);
        const close = buttons.find(closeControl);
        if (!close || !buttons.every((button) => button === close || /^(?:OK|Close|Okay)$/i.test(textOf(button))))
            return false;
        // AlertManager can append an OK control; textContent also concatenates text across <br/>.
        if (!/^Message received from unknown sender:/i.test(text) ||
            !/This message was saved as\s+[\w.-]+\.msg\s+onto your home computer\.(?:\s*(?:OK|Close|Okay))?$/i.test(text)) {
            return false;
        }
        close.click();
        return true;
    }
    catch {
        return false;
    }
}
// FactionInvitationManager's Decide later only removes the popup from its display queue.
// The invitation itself remains available to faction-manager's Singularity policy.
export function deferFactionInvitation(doc = eval("document")) {
    try {
        const modal = activeModals(doc).at(-1);
        if (!modal)
            return false;
        const text = (modal.innerText || modal.textContent || "").replace(/\s+/g, " ").trim();
        if (!/^You received a faction invitation\./i.test(text))
            return false;
        const buttons = Array.from(modal.querySelectorAll("button")).filter(visible);
        const later = buttons.find((button) => !button.disabled && textOf(button) === "Decide later");
        if (!later || !buttons.some((button) => textOf(button) === "Join"))
            return false;
        if (!buttons.every((button) => button === later || textOf(button) === "Join" || closeControl(button)))
            return false;
        later.click();
        return true;
    }
    catch {
        return false;
    }
}
// These two specific notifications are safe during other workers' UI ownership.
export function dismissSafeNotification(doc = eval("document")) {
    return dismissSavedStoryNotification(doc) || deferFactionInvitation(doc);
}
// Only click known non-destructive controls, never Escape, a backdrop, or the last button.
export function dismissIdleNotification(doc = eval("document")) {
    try {
        const modal = activeModals(doc).at(-1);
        if (!modal)
            return false;
        const text = textOf(modal);
        const buttons = Array.from(modal.querySelectorAll("button"))
            .filter((button) => visible(button) && !button.disabled);
        if (/^You received a faction invitation\./i.test(text))
            return deferFactionInvitation(doc);
        if (/^Message received from unknown sender:/i.test(text))
            return dismissSavedStoryNotification(doc);
        // Only acknowledge a notification whose wording clearly identifies its purpose.
        // Do not dismiss prompts, errors, rewards, or choices.
        if (!/^(?:Soft Reset!$|(?:Congratulations[!.]?\s*)?(?:You (?:have |successfully )?(?:unlocked|joined|been invited to)\b[^?]*\bfaction\b|(?:A |New )?Faction\s+unlocked\b))/i.test(text) ||
            /\?|\b(?:confirm|warning|error|failed|reward|purchase|install|destroy|hospitalized)\b/i.test(text)) {
            return false;
        }
        if (buttons.some((button) => !/^(?:OK|Close|Okay)?$/i.test(textOf(button))))
            return false;
        const close = buttons.find((button) => /^OK|^Okay$/i.test(textOf(button))) ||
            buttons.find((button) => button.querySelector('svg[data-testid="CloseIcon"]') ||
                /closeButton/i.test(button.className || "") || button.getAttribute("aria-label") === "Close");
        if (close) {
            close.click();
            return true;
        }
    }
    catch {
        // An incomplete or changing DOM is not a reason to interrupt a worker.
    }
    return false;
}
// Called at explicit safe handoff points. The sidebar is absent on infiltration and other
// locked screens; do not use a shortcut or alter focused work just to change the page.
export function returnToTerminal(doc = eval("document")) {
    try {
        if (doc.getElementById("terminal-input") || activeModals(doc).length)
            return false;
        const drawer = doc.querySelector(".MuiDrawer-root");
        if (!drawer || !visible(drawer))
            return false;
        const item = Array.from(drawer.querySelectorAll(".MuiListItem-root")).find((element) => visible(element) && (textOf(element) === "Terminal" || element.querySelector('svg[data-testid="LastPageIcon"]')));
        if (!item)
            return false;
        item.click();
        return true;
    }
    catch {
        return false;
    }
}
