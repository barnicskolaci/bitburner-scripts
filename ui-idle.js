// Idle UI helpers for Bitburner 3.0.1. No Netscript APIs or polling loop.
function visible(el) {
    return !!el && el.isConnected && !el.closest('[inert],[aria-hidden="true"]') &&
        el.getClientRects().length > 0;
}

function textOf(el) {
    return (el?.textContent || "").replace(/\s+/g, " ").trim();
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
        if (!modal) return false;
        const text = (modal.innerText || modal.textContent || "").replace(/\s+/g, " ").trim();
        const buttons = Array.from(modal.querySelectorAll("button")).filter(b => visible(b) && !b.disabled);
        const close = buttons.find(closeControl);
        if (!close || !buttons.every(b => b === close || /^(?:OK|Close|Okay)$/i.test(textOf(b)))) return false;
        // AlertManager can append an OK control; textContent also concatenates text across <br/>.
        if (!/^Message received from unknown sender:/i.test(text) ||
            !/This message was saved as\s+[\w.-]+\.msg\s+onto your home computer\.(?:\s*(?:OK|Close|Okay))?$/i.test(text))
            return false;
        close.click();
        return true;
    } catch { return false; }
}

// FactionInvitationManager's Decide later only removes the popup from its display queue.
// The invitation itself remains available to faction-manager's Singularity policy.
export function deferFactionInvitation(doc = eval("document")) {
    try {
        const modal = activeModals(doc).at(-1);
        if (!modal) return false;
        const text = (modal.innerText || modal.textContent || "").replace(/\s+/g, " ").trim();
        if (!/^You received a faction invitation\./i.test(text)) return false;
        const buttons = Array.from(modal.querySelectorAll("button")).filter(b => visible(b));
        const later = buttons.find(b => !b.disabled && textOf(b) === "Decide later");
        if (!later || !buttons.some(b => textOf(b) === "Join")) return false;
        if (!buttons.every(b => b === later || textOf(b) === "Join" || closeControl(b))) return false;
        later.click();
        return true;
    } catch { return false; }
}

// These two specific notifications are safe during other workers' UI ownership.
export function dismissSafeNotification(doc = eval("document")) {
    return dismissSavedStoryNotification(doc) || deferFactionInvitation(doc);
}

// Only click known non-destructive controls, never Escape, a backdrop, or the last button.
export function dismissIdleNotification(doc = eval("document")) {
    try {
        const modal = activeModals(doc).at(-1);
        if (!modal) return false;
        const text = textOf(modal);
        const buttons = Array.from(modal.querySelectorAll("button")).filter(b => visible(b) && !b.disabled);
        if (/^You received a faction invitation\./i.test(text))
            return deferFactionInvitation(doc);
        if (/^Message received from unknown sender:/i.test(text))
            return dismissSavedStoryNotification(doc);
        // Only acknowledge a notification whose wording clearly identifies its purpose.
        // Do not dismiss prompts, errors, rewards, or choices.
        if (!/^(?:Soft Reset!$|(?:Congratulations[!.]?\s*)?(?:You (?:have |successfully )?(?:unlocked|joined|been invited to)\b[^?]*\bfaction\b|(?:A |New )?Faction\s+unlocked\b))/i.test(text) ||
            /\?|\b(?:confirm|warning|error|failed|reward|purchase|install|destroy|hospitalized)\b/i.test(text))
            return false;
        if (buttons.some(b => !/^(?:OK|Close|Okay)?$/i.test(textOf(b)))) return false;
        const close = buttons.find(b => /^OK|^Okay$/i.test(textOf(b))) ||
            buttons.find(b => b.querySelector('svg[data-testid="CloseIcon"]') ||
                /closeButton/i.test(b.className || "") || b.getAttribute("aria-label") === "Close");
        if (close) { close.click(); return true; }
    } catch {}
    return false;
}

// Called at explicit safe handoff points. The sidebar is absent on infiltration and other
// locked screens; do not use a shortcut or alter focused work just to change the page.
export function returnToTerminal(doc = eval("document")) {
    try {
        if (doc.getElementById("terminal-input") || activeModals(doc).length) return false;
        const drawer = doc.querySelector(".MuiDrawer-root");
        if (!visible(drawer)) return false;
        const item = Array.from(drawer.querySelectorAll(".MuiListItem-root")).find(el =>
            visible(el) && (textOf(el) === "Terminal" || el.querySelector('svg[data-testid="LastPageIcon"]')));
        if (!item) return false;
        item.click();
        return true;
    } catch { return false; }
}
