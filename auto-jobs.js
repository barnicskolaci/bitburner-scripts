function isClickableElement(element) {
    return typeof Reflect.get(element, 'click') === 'function';
}
export async function main(ns) {
    ns.disableLog("ALL");
    const ALL_CITIES = ns.args.includes("--all-cities");
    const ONCE = ns.args.includes("--once");
    const INTERVAL = 300000;
    // Unofficial DOM access. No Singularity required.
    const doc = eval("document");
    const win = eval("window");
    const companies = Object.values(ns.enums.CompanyName);
    const cities = Object.values(ns.enums.CityName);
    const text = (el) => (el?.textContent ?? "").trim();
    function sidebar(name) {
        return Array.from(doc.querySelectorAll(".MuiDrawer-root .MuiListItem-root")).filter(isClickableElement).find(el => text(el) === name);
    }
    async function navigate(name) {
        let item = sidebar(name);
        if (!item) {
            sidebar("World")?.click();
            await ns.sleep(150);
            item = sidebar(name);
        }
        if (!item) {
            ns.print(`Navigation missing: ${name}`);
            return false;
        }
        item.click();
        await ns.sleep(180);
        return true;
    }
    function companyLink(name) {
        // Default ASCII city map.
        const mapLink = Array.from(doc.querySelectorAll("span[aria-label]")).filter(isClickableElement).find(el => el.getAttribute("aria-label") === name);
        if (mapLink)
            return mapLink;
        // City list when ASCII art is disabled.
        return Array.from(doc.querySelectorAll("button"))
            .filter(isClickableElement).find(el => text(el) === name);
    }
    function dismissNotices() {
        for (const modal of Array.from(doc.querySelectorAll(".MuiModal-root"))) {
            if (/Congratulations|You are now in /i.test(text(modal))) {
                modal.querySelector("button")?.click();
            }
        }
    }
    function jobPriority(button) {
        const name = text(button);
        if (/Software|Technology|Engineering/i.test(name))
            return 5;
        if (/\bIT\b|Network|Systems Administrator/i.test(name))
            return 4;
        if (/Business|Consultant/i.test(name))
            return 3;
        if (/Security|Agent/i.test(name))
            return 2;
        return 1;
    }
    async function scanCity() {
        if (!(await navigate("City")))
            return false;
        const available = companies.filter(name => companyLink(name) &&
            !ns.getPlayer().jobs[name]);
        for (const company of available) {
            if (!(await navigate("City")))
                return false;
            const link = companyLink(company);
            if (!link)
                continue;
            link.click();
            await ns.sleep(180);
            // Verify the correct company page loaded.
            const correctPage = Array.from(doc.querySelectorAll("h4"))
                .some(el => text(el) === company);
            if (!correctPage)
                continue;
            const buttons = Array.from(doc.querySelectorAll("button"))
                .filter(el => !el.disabled &&
                /^(Apply for|Apply to be|Pitch a)/i.test(text(el)))
                .sort((a, b) => jobPriority(b) - jobPriority(a));
            if (!buttons.length)
                continue;
            const selectedJob = buttons[0];
            if (!selectedJob)
                continue;
            selectedJob.click();
            await ns.sleep(150);
            const job = ns.getPlayer().jobs[company];
            if (job) {
                ns.tprint(`HIRED: ${company} | ${job}`);
            }
            dismissNotices();
        }
        return true;
    }
    async function travelTo(city) {
        if (ns.getPlayer().city === city)
            return true;
        if (ns.getPlayer().money < 200000) {
            ns.print(`Insufficient funds to travel to ${city}`);
            return false;
        }
        if (!(await navigate("Travel")))
            return false;
        // Non-ASCII travel interface.
        let target = Array.from(doc.querySelectorAll("button"))
            .find(el => text(el) === `Travel to ${city}`);
        // Default ASCII world map uses the first city letter.
        if (!target) {
            target = Array.from(doc.querySelectorAll("span"))
                .filter(isClickableElement)
                .find(el => text(el) === city[0] &&
                !el.closest(".MuiDrawer-root") &&
                win.getComputedStyle(el).cursor === "pointer");
        }
        if (!target) {
            ns.print(`Travel control not found: ${city}`);
            return false;
        }
        target.click();
        await ns.sleep(150);
        // Handle travel confirmation if enabled.
        const confirmation = Array.from(doc.querySelectorAll(".MuiModal-root")).find(el => text(el).includes(`Would you like to travel to ${city}`));
        if (confirmation) {
            const confirmButton = [
                ...Array.from(confirmation.querySelectorAll("button"))
            ].find(el => text(el) === "Travel");
            confirmButton?.click();
            await ns.sleep(180);
        }
        dismissNotices();
        const success = ns.getPlayer().city === city;
        if (success)
            ns.print(`Travelled to ${city}`);
        return success;
    }
    function isFocusedOnWork() {
        return Array.from(doc.querySelectorAll("button"))
            .some(el => text(el) === "Do something else simultaneously");
    }
    function signature() {
        const p = ns.getPlayer();
        return JSON.stringify([
            p.skills,
            p.jobs,
            p.city
        ]);
    }
    let previousSignature = "";
    ns.tprint(`DOM JOB HUNTER ONLINE | 30s checks | ` +
        (ALL_CITIES ? "All cities" : "Current city"));
    while (true) {
        if (isFocusedOnWork()) {
            ns.print("Focused work detected. Scan postponed.");
        }
        else {
            const currentSignature = signature();
            if (currentSignature !== previousSignature) {
                const originalCity = ns.getPlayer().city;
                let success = true;
                try {
                    if (ALL_CITIES) {
                        const route = [
                            originalCity,
                            ...cities.filter(c => c !== originalCity)
                        ];
                        for (const city of route) {
                            if (!(await travelTo(city))) {
                                success = false;
                                break;
                            }
                            if (!(await scanCity())) {
                                success = false;
                                break;
                            }
                        }
                    }
                    else {
                        success = await scanCity();
                    }
                }
                catch (error) {
                    ns.tprint(`JOB SCAN ERROR: ${error}`);
                    success = false;
                }
                finally {
                    // Return to the original city.
                    if (ALL_CITIES &&
                        ns.getPlayer().city !== originalCity) {
                        await travelTo(originalCity);
                    }
                    // Return to a predictable page.
                    await navigate("Terminal");
                }
                if (success)
                    previousSignature = signature();
                ns.print(`Scan finished. Employed at ` +
                    `${Object.keys(ns.getPlayer().jobs).length} companies.`);
            }
        }
        if (ONCE)
            break;
        await ns.sleep(INTERVAL);
    }
}
