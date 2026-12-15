/** @import { RollTable } from "../../types.js" */

import { CONSTANTS } from "../../constants/constants.js";
import { ITEM_FILTER_OPERATORS, describeItemFilters, normalizeItemFilters } from "../../lib/lib.js";
import {
    itemFilterProperties,
    itemFiltersFromTable,
    syncItemFiltersControl,
} from "../../tables/item-filters-control.js";
import { ItemFilterPropertiesDialog } from "./item-filter-properties-dialog.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const { MODULE_ID, PATH, FLAGS } = CONSTANTS;

/**
 * Edit the declarative item filters saved on a RollTable.
 * The rows are stored in the `brt-item-filters` flag, so the filters travel with the table and
 * are applied when the table populates an Item Piles pile or merchant.
 */
export class ItemFiltersDialog extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: `${MODULE_ID}-item-filters`,
        classes: [MODULE_ID, "brt-item-filters"],
        tag: "form",
        form: {
            /** Persist the rows on the table flag when the dialog is submitted. */
            handler: ItemFiltersDialog.onSubmit,
            submitOnChange: false,
            closeOnSubmit: true,
        },
        position: { width: 760, height: "auto" },
        window: { title: `${MODULE_ID}.ItemFilters.Title`, icon: "fa-solid fa-filter", resizable: true },
        actions: {
            /** Append an empty condition row. */
            addFilter: ItemFiltersDialog.onAddFilter,
            /** Remove the condition row referenced by the clicked button. */
            removeFilter: ItemFiltersDialog.onRemoveFilter,
            /** Open the property picker for the row referenced by the clicked button. */
            browseProperties: ItemFiltersDialog.onBrowseProperties,
            /** Close the editor without saving. */
            cancel: ItemFiltersDialog.onCancel,
        },
    };

    static PARTS = {
        form: { template: `${PATH}/templates/app/item-filters.hbs` },
    };

    /** Rows being edited. The flag is written only on submit. */
    filters;
    /** The table being edited. */
    table;
    /** The sheet that opened the dialog, refreshed after saving. */
    tableSheet;

    /**
     * Open the editor for a table.
     * @param {RollTable} table The table to edit.
     * @param {object} [tableSheet] The open sheet, refreshed after saving.
     * @returns {Promise<ItemFiltersDialog>} The rendered application.
     */
    static open(table, tableSheet = null) {
        const dialog = new ItemFiltersDialog({
            id: `${MODULE_ID}-item-filters-${table?.id ?? "table"}`,
            // Localize here so the title is correct whether or not the framework localizes window.title.
            window: { title: game.i18n.localize(`${MODULE_ID}.ItemFilters.Title`) },
        });
        dialog.table = table;
        dialog.tableSheet = tableSheet;
        return dialog.render({ force: true });
    }

    /**
     * Prepare the filter rows and the localized labels.
     * @param {Record<string, unknown>} options Render options.
     * @returns {Promise<Record<string, unknown>>} The template context.
     */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        this.filters ??= itemFiltersFromTable(this.table);
        return {
            ...context,
            filters: this.filters.length ? this.filters : [ItemFiltersDialog.emptyFilter()],
            summary: this._summaryText(this.filters),
            operators: ITEM_FILTER_OPERATORS.map((operator) => ({
                value: operator,
                label: game.i18n.localize(`${MODULE_ID}.ItemFilters.Operators.${operator}`),
            })),
            labels: {
                hint: game.i18n.localize(`${MODULE_ID}.ItemFilters.DialogHint`),
                path: game.i18n.localize(`${MODULE_ID}.ItemFilters.Path`),
                pathPlaceholder: game.i18n.localize(`${MODULE_ID}.ItemFilters.PathPlaceholder`),
                operator: game.i18n.localize(`${MODULE_ID}.ItemFilters.Operator`),
                value: game.i18n.localize(`${MODULE_ID}.ItemFilters.Value`),
                valuePlaceholder: game.i18n.localize(`${MODULE_ID}.ItemFilters.ValuePlaceholder`),
                enabled: game.i18n.localize(`${MODULE_ID}.ItemFilters.Enabled`),
                enabledHint: game.i18n.localize(`${MODULE_ID}.ItemFilters.EnabledHint`),
                negate: game.i18n.localize(`${MODULE_ID}.ItemFilters.Negate`),
                negateHint: game.i18n.localize(`${MODULE_ID}.ItemFilters.NegateHint`),
                typedHint: game.i18n.localize(`${MODULE_ID}.ItemFilters.TypedHint`),
                resultHint: game.i18n.localize(`${MODULE_ID}.ItemFilters.ResultHint`),
                summaryLabel: game.i18n.localize(`${MODULE_ID}.ItemFilters.SummaryLabel`),
                summaryContradiction: game.i18n.localize(`${MODULE_ID}.ItemFilters.SummaryContradiction`),
                add: game.i18n.localize(`${MODULE_ID}.ItemFilters.Add`),
                remove: game.i18n.localize(`${MODULE_ID}.ItemFilters.Remove`),
                browse: game.i18n.localize(`${MODULE_ID}.ItemFilters.Browse`),
                save: game.i18n.localize(`${MODULE_ID}.ItemFilters.Save`),
                cancel: game.i18n.localize(`${MODULE_ID}.ItemFilters.Cancel`),
            },
        };
    }

    /**
     * Build the sentence that explains how the active rows combine.
     * @param {Array<{path: string, operator: string, value: *, enabled: boolean, negate: boolean}>} rows
     * The rows in display order.
     * @returns {{text: string, contradiction: boolean, warningClass: string}} The localized rule.
     */
    _summaryText(rows) {
        const { terms, contradiction } = describeItemFilters(rows);
        if (!terms.length) {
            return {
                text: game.i18n.localize(`${MODULE_ID}.ItemFilters.SummaryNone`),
                contradiction: false,
                warningClass: "hidden",
            };
        }
        const and = game.i18n.localize(`${MODULE_ID}.ItemFilters.SummaryAnd`);
        const not = game.i18n.localize(`${MODULE_ID}.ItemFilters.SummaryNot`);
        const conditions = terms.map((term) => {
            const operator = game.i18n.localize(`${MODULE_ID}.ItemFilters.Operators.${term.operator}`);
            const value = term.operator === "exists" ? "" : ` ${term.value}`;
            return `${term.negate ? `${not} ` : ""}${term.path} ${operator}${value}`;
        });
        return {
            text: game.i18n.format(`${MODULE_ID}.ItemFilters.Summary`, { conditions: conditions.join(` ${and} `) }),
            contradiction,
            warningClass: contradiction ? "" : "hidden",
        };
    }

    /**
     * Refresh the rule summary while the rows are edited, without re-rendering the form.
     * @param {object} context The template context.
     * @param {object} options Render options.
     * @returns {Promise<void>}
     */
    async _onRender(context, options) {
        await super._onRender(context, options);
        // The container is rebuilt on every render, so the listeners are never duplicated.
        const container = this.element?.querySelector(".brt-item-filters-form");
        container?.addEventListener("input", (event) => this._onFormInput(event));
        container?.addEventListener("change", (event) => this._onFormChange(event));
        container?.addEventListener("keydown", (event) => this._onFormKeydown(event));
        for (const field of this.element?.querySelectorAll("textarea[data-field]") ?? []) {
            this._resizeField(field);
        }
        for (const select of this.element?.querySelectorAll('select[data-field="operator"]') ?? []) {
            this._syncOperatorTitle(select);
        }
    }

    /**
     * Resize the operator control on change and refresh the rule summary.
     * @param {Event} event The change event.
     * @returns {void}
     */
    _onFormChange(event) {
        const select = event.target?.closest?.('select[data-field="operator"]');
        if (select) {
            this._syncOperatorTitle(select);
        }
        this._refreshSummary();
    }

    /**
     * Size the operator select on its selected label and expose the same text as a tooltip.
     * A native select cannot wrap, so the column must fit the chosen label.
     * @param {HTMLSelectElement} select The operator select.
     * @returns {void}
     */
    _syncOperatorTitle(select) {
        const option = select.selectedOptions?.[0];
        if (!option) {
            return;
        }
        const label = option.textContent.trim();
        select.title = label;
        select.style.width = `${this._measureSelectLabel(select, label)}px`;
    }

    /**
     * Measure a label with the select font, including the arrow and the inner padding.
     * @param {HTMLSelectElement} select The operator select.
     * @param {string} label The selected label.
     * @returns {number} The width in pixels.
     */
    _measureSelectLabel(select, label) {
        const context = (this._measureContext ??= document.createElement("canvas").getContext("2d"));
        if (!context) {
            return 0;
        }
        const style = getComputedStyle(select);
        context.font = style.font || `${style.fontSize} ${style.fontFamily}`;
        return Math.ceil(context.measureText(label).width) + 44;
    }

    /**
     * Grow a multiline field with its content and refresh the rule summary.
     * @param {Event} event The input event.
     * @returns {void}
     */
    _onFormInput(event) {
        const field = event.target?.closest?.("textarea[data-field]");
        if (field) {
            this._resizeField(field);
        }
        this._refreshSummary();
    }

    /**
     * Keep Enter from adding a newline to a path or value. A long string wraps in the field instead,
     * so the whole path stays readable without widening the dialog.
     * @param {KeyboardEvent} event The keydown event.
     * @returns {void}
     */
    _onFormKeydown(event) {
        if (event.key === "Enter" && event.target?.matches?.("textarea[data-field]")) {
            event.preventDefault();
        }
    }

    /**
     * Resize a field to its content, up to the maximum height set in the stylesheet.
     * @param {HTMLTextAreaElement} field The edited field.
     * @returns {void}
     */
    _resizeField(field) {
        // field-sizing keeps the field in step with its content; the fallback covers older engines.
        if (globalThis.CSS?.supports?.("field-sizing", "content")) {
            return;
        }
        field.style.height = "auto";
        field.style.height = `${field.scrollHeight}px`;
    }

    /** Update the rule summary and the contradiction warning from the current rows. */
    _refreshSummary() {
        const text = this.element?.querySelector(".brt-item-filters-summary-text");
        const warning = this.element?.querySelector(".brt-item-filters-summary-warning");
        if (!text) {
            return;
        }
        const summary = this._summaryText(this._readRows());
        text.textContent = summary.text;
        if (warning) {
            warning.className = `brt-item-filters-summary-warning ${summary.warningClass}`.trim();
        }
    }

    /**
     * Read the rows currently in the form, including the rows with an empty property.
     * The fields are read from the DOM so the two checkboxes keep the same meaning whether or
     * not the framework includes unchecked boxes in the submitted data.
     * @returns {Array<{path: string, operator: string, value: string, enabled: boolean, negate: boolean}>}
     * The rows in display order.
     */
    _readRows() {
        return Array.from(this.element.querySelectorAll("tr[data-filter-index]")).map((row) => {
            const input = (name) => /** @type {HTMLInputElement|null} */ (row.querySelector(`[data-field="${name}"]`));
            const select = (name) =>
                /** @type {HTMLSelectElement|null} */ (row.querySelector(`[data-field="${name}"]`));
            return {
                path: input("path")?.value ?? "",
                operator: select("operator")?.value || "eq",
                value: input("value")?.value ?? "",
                enabled: input("enabled")?.checked ?? true,
                negate: input("negate")?.checked ?? false,
            };
        });
    }

    /** Append an empty row without losing the values already typed. */
    static async onAddFilter() {
        this.filters = [...this._readRows(), ItemFiltersDialog.emptyFilter()];
        return this.render();
    }

    /** Remove one row without losing the values already typed. */
    static async onRemoveFilter(_event, target) {
        const filters = this._readRows();
        filters.splice(Number(target.dataset.index), 1);
        this.filters = filters;
        return this.render();
    }

    /**
     * Open the property picker and write the chosen path in the row that opened it.
     * The picker reads the saved results and the first item they resolve to, so the table is not
     * rolled and the operator sees the real paths with a sample value.
     * @param {PointerEvent} _event The click event.
     * @param {HTMLElement} target The clicked button.
     * @returns {Promise<void>}
     */
    static async onBrowseProperties(_event, target) {
        const index = Number(target.dataset.index);
        const properties = await itemFilterProperties(this.table);
        return ItemFilterPropertiesDialog.open(properties, (path) => {
            const input = /** @type {HTMLInputElement|null} */ (
                this.element?.querySelector(`tr[data-filter-index="${index}"] [data-field="path"]`)
            );
            if (!input) {
                return;
            }
            input.value = path;
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.focus();
        });
    }

    /** Close the editor without saving. */
    static async onCancel() {
        return this.close();
    }

    /** Save the rows on the table flag and refresh the sheet hint. */
    static async onSubmit(_event, _form, _formData) {
        const table = this.table;
        if (!table) {
            return;
        }
        const filters = normalizeItemFilters(this._readRows());
        if (filters.length) {
            await table.setFlag(MODULE_ID, FLAGS.GENERIC_ITEM_FILTERS_KEY, filters);
        } else {
            await table.unsetFlag(MODULE_ID, FLAGS.GENERIC_ITEM_FILTERS_KEY);
        }
        syncItemFiltersControl(this.tableSheet, filters);
        ui.notifications.info(
            filters.length
                ? game.i18n.format(`${MODULE_ID}.ItemFilters.Saved`, { count: filters.length })
                : game.i18n.localize(`${MODULE_ID}.ItemFilters.Cleared`),
        );
    }

    /** A blank row used by the editor. */
    static emptyFilter() {
        return { path: "", operator: "eq", value: "", enabled: true, negate: false };
    }
}
