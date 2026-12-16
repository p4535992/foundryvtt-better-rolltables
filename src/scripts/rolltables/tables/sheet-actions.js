import { CONSTANTS } from "../constants/constants.js";
import { BRTBetterHelpers } from "./better/brt-helper.js";

const rollingSheets = new WeakSet();

/**
 * Add a keyboard-accessible selector for navigating the sheet's visible results.
 * @param {HTMLTableElement|null} table The native Foundry results table.
 */
export function addResultNavigator(table) {
    const rows = table?.tBodies[0]?.rows;
    if (!rows || rows.length < 2) return;
    const document = table.ownerDocument;
    const bar = document.createElement("div");
    bar.className = "brt-results-toolbar";
    const select = document.createElement("select");
    const label = game.i18n.format(`${CONSTANTS.MODULE_ID}.JumpToResult`, { count: rows.length });
    select.setAttribute("aria-label", label);
    select.add(new document.defaultView.Option(label, ""));
    for (const [index, row] of Array.from(rows).entries()) {
        const details = row.querySelector(".details");
        const name = details?.querySelector("strong.name, a.content-link")?.textContent || details?.textContent || "";
        const text = name.trim().replace(/\s+/gu, " ");
        const caption = text ? `${text.slice(0, 100)} · #${index + 1}` : `#${index + 1}`;
        select.add(new document.defaultView.Option(caption, String(index)));
    }
    select.addEventListener("change", event => {
        event.stopPropagation();
        if (!select.value) return;
        const row = rows[Number(select.value)];
        row.tabIndex = -1;
        row.focus({ preventScroll: true });
        row.scrollIntoView({ block: "nearest", inline: "nearest" });
        select.selectedIndex = 0;
    });
    const percentage = table.previousElementSibling;
    table.before(bar);
    bar.append(select);
    if (percentage?.matches("label.checkbox")) bar.append(percentage);
}

/** Let the surrounding sheet take over a vertical wheel gesture at either end of the results. */
export function scrollPastResults(event) {
    if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey || event.shiftKey
        || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const list = event.currentTarget;
    if (event.target.closest(".scrollable, input, select, textarea, [contenteditable=true]") !== list) return;
    const down = event.deltaY > 0;
    // scrollTop can be fractional while scrollHeight and clientHeight are rounded to whole CSS pixels.
    const canScroll = element => down
        ? element.scrollTop < element.scrollHeight - element.clientHeight - 1
        : element.scrollTop > 1;
    if (canScroll(list)) return;
    const content = list.closest(".window-content");
    if (!content || !canScroll(content)) return;
    let delta = event.deltaY;
    if (event.deltaMode === event.DOM_DELTA_LINE) {
        const style = list.ownerDocument.defaultView.getComputedStyle(list);
        delta *= parseFloat(style.lineHeight) || parseFloat(style.fontSize);
    } else if (event.deltaMode === event.DOM_DELTA_PAGE) {
        delta *= content.clientHeight;
    }
    event.preventDefault();
    content.scrollTop += delta;
}

/** A render can replace the footer while a draw is still in flight. */
export function syncRollButton(sheet) {
    const button = sheet.element?.querySelector('[data-action="brtRollPlus"]');
    if (button) button.disabled = rollingSheets.has(sheet) || (!sheet.document.replacement && !!sheet.document.pack);
}

/** Keep repeated clicks and failed rolls from leaving Roll+ in an inconsistent state. */
export async function rollFromSheet(sheet, event, tableType, draw, button = event.currentTarget ?? event.target) {
    event.preventDefault();
    if (button.disabled || rollingSheets.has(sheet) || !sheet.document.testUserPermission(game.user, "OBSERVER")) return;
    rollingSheets.add(sheet);
    button.disabled = true;
    try {
        if (sheet.isEditable) {
            await sheet.submit({ operation: { render: false } });
            if (sheet.document.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY) !== tableType) {
                await sheet.document.setFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY, tableType);
            }
        }
        return await draw(sheet.document);
    } finally {
        rollingSheets.delete(sheet);
        button.disabled = false;
        syncRollButton(sheet);
    }
}

/** Store a dropped journal page as a linked journal result with the selected page UUID. */
export async function addJournalPageResult(sheet, data) {
    if (!sheet.isEditable) return;
    const page = await fromUuid(data.uuid);
    const journal = page?.parent;
    if (!journal || page.documentName !== "JournalEntryPage") return;
    if (Hooks.call("dropRollTableSheetData", sheet.document, sheet, data) === false) return;
    const upperBound = sheet.document.results.reduce((n, result) => Math.max(n, result.range[1]), 0) + 1;
    return sheet.document.createEmbeddedDocuments("TableResult", [{
        // Foundry resolves result UUIDs synchronously, including compendium journals.
        type: CONST.TABLE_RESULT_TYPES.DOCUMENT,
        documentUuid: journal.uuid,
        name: page.name,
        img: page.src ?? journal.img,
        weight: 1,
        range: [upperBound, upperBound],
        flags: { [CONSTANTS.MODULE_ID]: {
            [CONSTANTS.FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]: page.uuid,
            [CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: journal.name,
            [CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_NAME]: page.name,
        } },
    }]);
}

/** Synchronize edited links and their display defaults in the same submission as the rest of the sheet. */
export async function prepareResultLinks(table, formData) {
    const rows = formData.results ?? foundry.utils.expandObject(formData).results ?? {};
    const { FLAGS, MODULE_ID } = CONSTANTS;
    const prefix = `flags.${MODULE_ID}.`;
    for (const [index, row] of Object.entries(rows)) {
        const saved = table.results.get(row._id);
        const target = row.text?.trim();
        if (!saved || !target || target === saved.text || !row.documentCollection) continue;
        if (String(row.type) === String(CONST.TABLE_RESULT_TYPES.TEXT)) continue;

        const doc = await BRTBetterHelpers.findResultTarget(row.documentCollection, target);
        if (!doc) {
            const message = game.i18n.format(`${MODULE_ID}.label.unresolvedResultTarget`, {
                target, collection: row.documentCollection,
            });
            ui.notifications.warn(message);
            throw new Error(message);
        }
        const previous = saved.flags?.[MODULE_ID] ?? {};
        const submitted = row.flags?.[MODULE_ID] ?? {};
        const alias = submitted[FLAGS.GENERIC_RESULT_CUSTOM_NAME] ?? previous[FLAGS.GENERIC_RESULT_CUSTOM_NAME];
        const image = submitted[FLAGS.GENERIC_RESULT_CUSTOM_ICON] ?? previous[FLAGS.GENERIC_RESULT_CUSTOM_ICON];
        const changes = {
            text: doc.name,
            documentId: doc.id,
            [prefix + FLAGS.GENERIC_RESULT_UUID]: doc.uuid,
            [prefix + FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: doc.name,
        };
        if (!alias || alias === saved.text || alias === previous[FLAGS.GENERIC_RESULT_ORIGINAL_NAME]) {
            changes[prefix + FLAGS.GENERIC_RESULT_CUSTOM_NAME] = doc.name;
        }
        if (doc.img) {
            changes.img = doc.img;
            changes[prefix + FLAGS.GENERIC_RESULT_ORIGINAL_ICON] = doc.img;
            if (!image || image === saved.img || image === previous[FLAGS.GENERIC_RESULT_ORIGINAL_ICON]) {
                changes[prefix + FLAGS.GENERIC_RESULT_CUSTOM_ICON] = doc.img;
            }
        }
        if (saved.documentUuid) changes.documentUuid = doc.uuid;
        if (previous[FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID] && (doc.id !== saved.documentId || row.documentCollection !== saved.documentCollection)) {
            changes[prefix + FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID] = "";
        }
        for (const [key, value] of Object.entries(changes)) {
            if (formData.results) foundry.utils.setProperty(row, key, value);
            else formData[`results.${index}.${key}`] = value;
        }
    }
    return formData;
}
