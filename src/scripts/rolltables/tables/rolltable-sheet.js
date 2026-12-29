import { resultQuantityFormula } from "../crafting/tables.js";
import { ItemFiltersDialog } from "../apps/item-filters/item-filters-dialog.js";
import { CONSTANTS } from "../constants/constants.js";
import Logger from "../lib/logger.js";
import { addSubtypeControls, editSubtype } from "./subtype-controls.js";
import { addRecipeControls, updateRecipeSaveHint } from "../crafting/recipe-controls.js";
import { addItemFiltersControl } from "./item-filters-control.js";
import { addPercentageControls } from "./percentage-controls.js";
import { addRowCurrencyControls, editRowCurrencies } from "./result-currencies.js";
import { promptTokenRestock } from "./token-restock-dialog.js";
import { addJournalPageResult, addResultNavigator, scrollPastResults, syncRollButton } from "./sheet-actions.js";

const tooltipKey = action => `${CONSTANTS.MODULE_ID}.TableActions.${action}`;

function selectedRestockTokens() {
    if (!game.user.isGM || !globalThis.canvas?.ready) return [];
    return (canvas.tokens?.controlled ?? []).filter(token => token.document.isOwner && token.actor);
}

function showRestockButton(sheet, visible) {
    const button = sheet.element?.querySelector('[data-action="brtPopulateTokens"]');
    if (button) button.hidden = !visible;
}

/** Keep open sheets in sync with the canvas without re-rendering an edited form. */
export function registerRestockButtonHooks() {
    function refresh(visible) {
        for (const app of foundry.applications.instances.values()) {
            if (app instanceof BetterRollTableSheet) showRestockButton(app, visible);
        }
    }
    const sync = () => refresh(selectedRestockTokens().length > 0);
    Hooks.on("controlToken", sync);
    Hooks.on("canvasReady", sync);
    Hooks.on("canvasTearDown", () => refresh(false));
    Hooks.on("updateToken", (doc, changes) => {
        if (doc.object?.controlled && "actorId" in changes) sync();
    });
}

/** Foundry 14 sheet actions shared by the four Better Roll Tables sheets. */
export class BetterRollTableSheet extends foundry.applications.sheets.RollTableSheet {
    static DEFAULT_OPTIONS = {
        classes: [`${CONSTANTS.MODULE_ID}-sheet`],
        actions: {
            /** Edit the descriptive subtype on a table or result. */
            brtEditSubtype(_event, button) {
                return editSubtype(this, button);
            },
            /** Edit the currency formulas on one result. */
            brtRowCurrencies(_event, button) {
                return editRowCurrencies(this, button);
            },
            /** Add this table's rewards to the controlled scene tokens. */
            async brtPopulateTokens() {
                const tokens = selectedRestockTokens();
                if (!tokens.length) return;
                if (this.isEditMode && this.isEditable) await this.submit({ operation: { render: false } });
                return promptTokenRestock(this.document, tokens, { rollAsTableType: this.constructor.brtTableType });
            },
            /** Draw from the current sheet using its Roll+ rules. */
            brtRollPlus(event, button) {
                return this._onBetterRollTablesRoll(event, button);
            },
            /** Edit the item filters applied when this table populates an Item Piles pile. */
            brtItemFilters() {
                return ItemFiltersDialog.open(this.document, this);
            },
        },
    };

    /** Preserve the current sheet height when Foundry renders it again. */
    _configureRenderOptions(options) {
        // Foundry otherwise requests its default auto height again on every document update.
        if (!options.isFirstRender && Number.isFinite(this.position.height)) {
            options.position ??= {};
            options.position.height ??= this.position.height;
        }
        return super._configureRenderOptions(options);
    }

    /** Add the Roll+ action to the native sheet footer for eligible users. */
    async _preparePartContext(partId, context, options) {
        const part = await super._preparePartContext(partId, context, options);
        if (partId !== "footer") return part;
        const draw = part.buttons.find(button => button.action === "drawResult");
        if (draw) draw.tooltip = tooltipKey("Draw");
        if (this.document.testUserPermission(game.user, "OBSERVER")) {
            part.buttons.push({
                type: "button",
                action: "brtRollPlus",
                icon: "fa-solid fa-dice",
                label: `${CONSTANTS.MODULE_ID}.label.betterRolltableRollPlus`,
                tooltip: tooltipKey("RollPlus"),
            });
            if (game.user.isGM) part.buttons.push({
                type: "button", action: "brtPopulateTokens", icon: "fa-solid fa-box-open",
                label: `${CONSTANTS.MODULE_ID}.TokenRewards.Action`,
                tooltip: tooltipKey("Restock"),
                hidden: !selectedRestockTokens().length,
            });
        }
        return part;
    }

    /** Insert BRT controls into Foundry's rendered table sections. */
    async _renderHTML(context, options) {
        const parts = await super._renderHTML(context, options);
        // Include the controls before Foundry restores the focused field and the results scroll position.
        addSubtypeControls(parts, this);
        if (parts.summary) await addRecipeControls(parts.summary, this);
        // A table with results opens in view mode, where Foundry renders the single `sheet` part.
        addItemFiltersControl(parts.summary ?? parts.sheet, this);
        if (parts.results) {
            addPercentageControls(parts.results, this.document);
            addRowCurrencyControls(parts.results, this);
        }
        const resultsPart = parts.results ?? parts.sheet;
        if (resultsPart) {
            addResultNavigator(resultsPart.querySelector("table[data-results]"));
            if (game.user.isGM) {
                for (const tr of resultsPart.querySelectorAll("tr[data-result-id]")) {
                    const row = this.document.results.get(tr.dataset.resultId);
                    const quantity = row && resultQuantityFormula(row);
                    if (quantity == null || String(quantity).trim() === "" || Number(quantity) === 1) continue;
                    const badge = document.createElement("small");
                    badge.className = "brt-row-quantity";
                    badge.textContent = "× " + quantity;
                    tr.querySelector("td.details")?.append(badge);
                }
            }
        }
        return parts;
    }

    /** Restore the results scroll behavior and update the Roll+ button. */
    async _onRender(context, options) {
        await super._onRender(context, options);
        // Foundry disables all form fields for observers. This selector only moves the keyboard focus.
        const navigator = this.element.querySelector(".brt-results-toolbar select");
        if (navigator) navigator.disabled = false;
        if (options.parts.includes("results") || options.parts.includes("sheet")) {
            this.element.querySelector("table[data-results] tbody")?.addEventListener("wheel", scrollPastResults, { passive: false });
        }
        if (options.parts.includes("footer")) {
            syncRollButton(this);
            showRestockButton(this, selectedRestockTokens().length > 0);
        }
    }

    /** Refresh the recipe hint even when a sheet action saves with render disabled. */
    async _processSubmitData(event, form, submitData, options) {
        const result = await super._processSubmitData(event, form, submitData, options);
        updateRecipeSaveHint(form, this.document);
        return result;
    }

    /** Resolve the linked document when preparing a result for the sheet. */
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

    /** Handle dropped results and Foundry document links. */
    async _onDrop(event) {
        const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
        if (data.type === "JournalEntryPage") return addJournalPageResult(this, data);
        if (data.event !== "sort") return super._onDrop(event);
        const target = event.target.closest("[data-result-id]");
        if (!target) return Logger.warn("Drop target not found.", true);
        return this.reorderIndex(event, data.result, target.dataset.resultId);
    }
}
