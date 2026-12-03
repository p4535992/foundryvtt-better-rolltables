import { CONSTANTS } from "../constants/constants.js";
import Logger from "../lib/Logger.js";
import { addJournalPageResult } from "./sheet-actions.js";

/** Foundry 14 sheet actions shared by the four Better Roll Tables sheets. */
export class BetterRollTableSheet extends foundry.applications.sheets.RollTableSheet {
    static DEFAULT_OPTIONS = {
        actions: {
            brtRollPlus(event, button) {
                return this._onBetterRollTablesRoll(event, button);
            },
        },
    };

    async _preparePartContext(partId, context, options) {
        const part = await super._preparePartContext(partId, context, options);
        if (partId === "footer" && this.document.testUserPermission(game.user, "OBSERVER")) {
            part.buttons.push({
                type: "button",
                action: "brtRollPlus",
                icon: "fa-solid fa-dice",
                label: `${CONSTANTS.MODULE_ID}.label.betterRolltableRollPlus`,
            });
        }
        return part;
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        if (!options.parts.includes("footer")) return;
        const rollPlus = this.element.querySelector('[data-action="brtRollPlus"]');
        if (rollPlus) rollPlus.disabled = this.element.querySelector('[data-action="drawResult"]').disabled;
    }

    async _prepareResult(result) {
        const row = await super._prepareResult(result);
        const uuid = result.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID);
        if (uuid) {
            const page = await fromUuid(uuid);
            if (page?.documentName === "JournalEntryPage" && page.parent?.uuid === result.documentUuid) {
                row.documentLink = page.toAnchor().outerHTML;
            }
        }
        return row;
    }

    async _onDrop(event) {
        const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
        if (data.type === "JournalEntryPage") return addJournalPageResult(this, data);
        if (data.event !== "sort") return super._onDrop(event);
        const target = event.target.closest("[data-result-id]");
        if (!target) return Logger.warn("Drop target not found.", true);
        return this.reorderIndex(event, data.result, target.dataset.resultId);
    }
}
