import { jsonReplacer, log, tail } from 'helpers.js'
export async function main(ns) { let r;try{r=JSON.stringify(
    (() => {
        const doc = eval("document");
        const textOf = el => (el?.innerText || el?.textContent || "").trim();
        const lowerTextOf = el => textOf(el).toLowerCase();
        const infiltrationMarkers = [
            "infiltration", "infiltrating", "maximum clearance level", "clearance level",
            "trade for reputation", "sell for money", "start infiltration"
        ];
        if (infiltrationMarkers.some(marker => lowerTextOf(doc.body).includes(marker)))
            return 0;

        const scriptMarkers = [
            "script editor", "recent scripts", "active scripts", "log", "tail",
            "kill script", "threads", "ram usage"
        ];
        const selectors = [
            ".MuiDialog-root",
            ".MuiPopover-root",
            ".MuiMenu-root",
            ".MuiModal-root",
            "[role='dialog']",
            "[role='menu']",
            "[role='presentation']"
        ];
        const candidates = Array.from(doc.querySelectorAll(selectors.join(",")))
            .filter(el => {
                const text = lowerTextOf(el);
                if (!text) return false;
                if (infiltrationMarkers.some(marker => text.includes(marker))) return false;
                if (scriptMarkers.some(marker => text.includes(marker))) return false;
                return text.includes("invitation") || text.includes("message") || text.includes("letter") ||
                    text.includes("faction") || text.includes("joined") || text.includes("congratulations") ||
                    text.includes("would like") || text.includes("invite");
            });

        let closed = 0;
        const closeTexts = ["close", "ok", "okay", "cancel", "no", "x", "×"];
        for (const el of candidates) {
            const buttons = Array.from(el.querySelectorAll("button,[role='button']"));
            const closeButton = buttons.find(button => {
                const label = (button.getAttribute("aria-label") || textOf(button)).trim().toLowerCase();
                return closeTexts.includes(label);
            }) || buttons[buttons.length - 1];
            if (closeButton) {
                closeButton.click();
                closed++;
            }
        }
        if (closed == 0 && candidates.length > 0) {
            doc.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
            closed = candidates.length;
        }
        return closed;
    })()
, jsonReplacer);}catch(e){r="ERROR: "+(typeof e=='string'?e:e?.message??JSON.stringify(e));}
const f="/Temp/close-transient-game-windows.txt"; if(ns.read(f)!==r) ns.write(f,r,'w') }