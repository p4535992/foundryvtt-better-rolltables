import { CONSTANTS } from "../constants/constants.js";

const rollingSheets = new WeakSet();

/** Keep repeated clicks and failed rolls from leaving Roll+ in an inconsistent state. */
export async function rollFromSheet(sheet, event, tableType, draw) {
    event.preventDefault();
    const button = event.currentTarget ?? event.target;
    if (button.disabled || rollingSheets.has(sheet) || !sheet.document.testUserPermission(game.user, "OBSERVER")) return;
    rollingSheets.add(sheet);
    button.disabled = true;
    try {
        if (sheet.isEditable) {
            await sheet.submit({ preventClose: true, preventRender: true });
            if (sheet.document.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY) !== tableType) {
                await sheet.document.setFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY, tableType);
            }
        }
        return await draw(sheet.document);
    } finally {
        rollingSheets.delete(sheet);
        button.disabled = false;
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
        type: journal.pack ? CONST.TABLE_RESULT_TYPES.COMPENDIUM : CONST.TABLE_RESULT_TYPES.DOCUMENT,
        documentCollection: journal.pack ?? journal.documentName,
        documentId: journal.id,
        text: journal.name,
        img: page.src ?? journal.img,
        weight: 1,
        range: [upperBound, upperBound],
        flags: { [CONSTANTS.MODULE_ID]: {
            [CONSTANTS.FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]: page.uuid,
            [CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_NAME]: page.name,
        } },
    }]);
}
