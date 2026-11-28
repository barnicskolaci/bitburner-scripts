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

// Only click known non-destructive controls, never Escape, a backdrop, or the last button.
export function dismissIdleNotification(doc = eval("document")) {
    try {
        const modal = activeModals(doc).at(-1);
        if (!modal) return false;
        const text = textOf(modal);
        const buttons = Array.from(modal.querySelectorAll("button")).filter(b => visible(b) && !b.disabled);
        if (/^You received a faction invitation\./i.test(text)) {
            const later = buttons.find(b => textOf(b) === "Decide later");
            if (later) { later.click(); return true; }
            return false;
        }
        // MessageHelpers.tsx saves these .msg files on home independently of the popup.
        // Match both the exact game-generated heading and saved-file footer, not arbitrary messages.
        const savedStoryMessage = /^Message received from unknown sender:/i.test(text) &&
            /This message was saved as\s+[\w.-]+\.msg\s+onto your home computer\.$/i.test(text);
        if (savedStoryMessage) {
            const close = buttons.find(b => b.querySelector('svg[data-testid="CloseIcon"]') ||
                /closeButton/i.test(b.className || "") || b.getAttribute("aria-label") === "Close");
            if (close && buttons.every(b => b === close || /^(?:OK|Close|Okay)$/i.test(textOf(b)))) {
                close.click();
                return true;
            }
            return false;
        }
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
