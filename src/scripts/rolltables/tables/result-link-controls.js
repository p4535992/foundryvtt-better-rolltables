import { CONSTANTS } from "../constants/constants.js";
import { setTableTypeIcon } from "./subtypes.js";
import { canRelink, syncResultLinks, relinkResult, relinkTables, resultLinkStatus } from "./result-links.js";

const key = (name) => `${CONSTANTS.MODULE_ID}.ResultLinks.${name}`;
const localize = (name) => game.i18n.localize(key(name));
const views = new Map();
const generations = new WeakMap();
let refreshTimer;

function showTableType(entry, table) {
    let marker = entry.querySelector(".brt-table-type");
    if (!marker) {
        marker = entry.ownerDocument.createElement("i");
        marker.setAttribute("role", "img");
        entry.querySelector(".entry-name")?.before(marker);
    }
    setTableTypeIcon(marker, table);
}

function icon(document, state) {
    const element = document.createElement("i");
    const glyph = state === "Linked" ? "fa-link" : "fa-link-slash";
    element.className = `brt-link-icon brt-link-${state.toLowerCase()} fa-solid ${glyph}`;
    element.title = localize(state);
    element.setAttribute("role", "img");
    element.setAttribute("aria-label", element.title);
    return element;
}

async function run(tables) {
    const report = await relinkTables(tables);
    let message = game.i18n.format(key("Report"), report);
    if (report.partial) message += ` ${localize("PartialSearch")}`;
    if (report.missing) message += ` ${localize("ReviewHint")}`;
    const notify = report.failed || report.missing || report.skipped ? "warn" : "info";
    ui.notifications[notify](message);
}

async function chooseCandidate(options, name, partial) {
    const content = document.createElement("div");
    if (partial) {
        const notice = document.createElement("p");
        notice.textContent = localize("PartialSearch");
        content.append(notice);
    }
    const group = document.createElement("fieldset");
    group.className = "brt-relink-candidates";
    const legend = document.createElement("legend");
    legend.textContent = name;
    group.append(legend);
    for (const option of options) {
        const label = document.createElement("label");
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "uuid";
        radio.value = option.uuid;
        radio.required = true;
        const collection = foundry.utils.parseUuid(option.uuid)?.collection;
        const pack = collection?.metadata?.label;
        const folder = !pack && fromUuidSync(option.uuid, { strict: false })?.folder?.name;
        const title = document.createElement("span");
        title.textContent = [option.name, option.parentName, pack || localize("World"), folder].filter(Boolean).join(" · ");
        const uuid = document.createElement("small");
        uuid.textContent = option.uuid;
        title.append(uuid);
        label.append(radio, title);
        group.append(label);
    }
    content.append(group);
    const choice = await foundry.applications.api.DialogV2.input({
        window: { title: key("Choose") }, content, modal: true, rejectClose: false, ok: { label: key("Link") },
    });
    return choice?.uuid;
}

function reviewButton(document, table, id) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "inline-control icon fa-solid fa-link-slash brt-link-unlinked";
    button.title = localize("Review");
    button.setAttribute("aria-label", button.title);
    button.addEventListener("click", async event => {
        event.stopPropagation();
        if (button.disabled) return;
        button.disabled = true;
        try {
            const outcome = await relinkResult(table, id, chooseCandidate);
            if (outcome === "PartialNoCandidates") ui.notifications.warn(localize(outcome));
            else if (outcome !== "Cancelled") ui.notifications.info(localize(outcome));
        } catch (error) {
            console.error(`${CONSTANTS.MODULE_ID} | Could not relink ${table.uuid} result ${id}`, error);
            ui.notifications.error(localize("Error"));
        } finally {
            button.disabled = false;
        }
    });
    return button;
}

function cell(row, header) {
    let element = row.querySelector(".brt-link-cell");
    if (!element) {
        element = row.ownerDocument.createElement(header ? "th" : "td");
        element.className = "brt-link-cell";
        row.querySelector(".details").before(element);
    }
    return element;
}

async function decorateSheet(sheet, html, current) {
    const table = html.querySelector("table[data-results]");
    const heading = table?.querySelector("thead tr");
    if (!heading?.querySelector(".details")) return;
    const label = cell(heading, true);
    label.textContent = "L";
    label.title = localize("Column");
    label.scope = "col";
    let button = table.parentElement.querySelector(".brt-relink-results");
    if (!canRelink(sheet.document)) button?.remove();
    else if (!button) {
        button = html.ownerDocument.createElement("button");
        button.type = "button";
        button.className = "brt-relink-results";
        const glyph = html.ownerDocument.createElement("i");
        glyph.className = "fa-solid fa-link";
        glyph.setAttribute("aria-hidden", "true");
        button.append(glyph, localize("Action"));
        table.before(button);
        button.addEventListener("click", async () => {
            if (button.disabled || !canRelink(sheet.document)) return;
            button.disabled = true;
            try {
                if (sheet.isEditMode && sheet.isEditable) await sheet.submit({ operation: { render: false } });
                await run([sheet.document]);
            } finally {
                button.disabled = false;
            }
        });
    }
    await Promise.all(Array.from(table.querySelectorAll("tbody tr[data-result-id]"), async (row) => {
        const result = sheet.document.results.get(row.dataset.resultId);
        if (!result || !row.querySelector(".details")) return;
        const status = await resultLinkStatus(result);
        if (!current()) return;
        const target = cell(row, false);
        if (status === false && canRelink(sheet.document)) {
            if (!target.querySelector("button")) target.replaceChildren(reviewButton(html.ownerDocument, sheet.document, result.id));
            return;
        }
        target.replaceChildren();
        if (status !== null) target.append(icon(html.ownerDocument, status ? "Linked" : "Unlinked"));
    }));
    if (!current()) return;
    const missing = table.querySelectorAll("tbody .brt-link-cell button.brt-link-unlinked");
    let next = table.parentElement.querySelector(".brt-next-missing");
    if (!missing.length) {
        next?.remove();
        return;
    }
    if (!next) {
        next = html.ownerDocument.createElement("button");
        next.type = "button";
        next.className = "brt-next-missing";
        table.before(next);
        next.addEventListener("click", () => {
            const buttons = [...table.querySelectorAll("tbody .brt-link-cell button.brt-link-unlinked")];
            if (!buttons.length) return;
            const last = buttons.findIndex(control => control.closest("tr").dataset.resultId === next.dataset.lastResult);
            const target = buttons[(last + 1) % buttons.length];
            next.dataset.lastResult = target.closest("tr").dataset.resultId;
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: "nearest", inline: "nearest" });
        });
    }
    next.textContent = game.i18n.format(key("NextMissing"), { count: missing.length });
}

async function decorateDirectory(directory, html, current) {
    const entries = html.querySelectorAll(".directory-item[data-entry-id]");
    for (const entry of entries) {
        const table = directory.collection.get(entry.dataset.entryId);
        if (table) showTableType(entry, table);
    }
    for (const entry of entries) {
        if (!current()) return;
        const table = directory.collection.get(entry.dataset.entryId);
        if (!table) continue;
        let missing = false;
        for (const row of table.results.values()) {
            if (await resultLinkStatus(row) === false) {
                missing = true;
                break;
            }
        }
        if (!current()) return;
        const warning = entry.querySelector(".brt-link-warning");
        if (!missing) warning?.remove();
        else if (!warning) entry.querySelector(".entry-name")?.before(icon(html.ownerDocument, "Warning"));
    }
}

function refresh(app, decorate) {
    views.set(app, decorate);
    const generation = (generations.get(app) ?? 0) + 1;
    generations.set(app, generation);
    const current = () => views.has(app) && generations.get(app) === generation;
    decorate(app, app.element, current).catch(error => console.error(`${CONSTANTS.MODULE_ID} | Link status`, error));
}

function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
        for (const [app, decorate] of views) refresh(app, decorate);
    }, 100);
}

/** Install status indicators on native and BRT sheets and on the world RollTable sidebar. */
export function registerResultLinkControls() {
    Hooks.on("renderRollTableSheet", app => refresh(app, decorateSheet));
    Hooks.on("renderRollTableDirectory", app => refresh(app, decorateDirectory));
    for (const type of ["RollTableSheet", "RollTableDirectory"]) Hooks.on(`close${type}`, app => { views.delete(app); });
    for (const type of [...CONST.COMPENDIUM_DOCUMENT_TYPES, "JournalEntryPage", "TableResult"]) {
        Hooks.on(`create${type}`, scheduleRefresh);
        Hooks.on(`delete${type}`, scheduleRefresh);
    }
    Hooks.on("preUpdateTableResult", syncResultLinks);
    Hooks.on("preUpdateRollTable", (table, changes) => {
        if (!Array.isArray(changes.results)) return;
        for (const row of changes.results) syncResultLinks(table.results.get(row._id), row);
    });
    Hooks.on("updateTableResult", scheduleRefresh);
    Hooks.on("updateRollTable", scheduleRefresh);
    Hooks.on("updateCompendium", scheduleRefresh);
    Hooks.on("getFolderContextOptions", (directory, options) => {
        if (directory.collection !== game.tables) return;
        const tables = header => {
            const id = header.closest("[data-folder-id]")?.dataset.folderId;
            const folder = game.folders.get(id);
            return folder?.type === "RollTable" ? folder.contents : [];
        };
        options.push({
            label: key("Folder"), icon: "fa-solid fa-link",
            visible: header => tables(header).some(canRelink),
            onClick: (_event, header) => run(tables(header)),
        });
    });
}

/** Add the single-table action beside the existing directory commands. */
export function tableRelinkOption() {
    const table = entry => game.tables.get(entry.dataset.entryId);
    return {
        label: key("Action"), icon: "fa-solid fa-link",
        /** Show the command on editable tables. */
        visible: entry => canRelink(table(entry)),
        /** Repair the selected table's results. */
        onClick: (_event, entry) => run([table(entry)]),
    };
}
