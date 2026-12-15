/** @import { RollTable } from "../../types.js" */

import { CONSTANTS } from "../../constants/constants.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const { MODULE_ID, PATH } = CONSTANTS;

/**
 * Pick a property path from the results of a table and write it in a filter row.
 * The list is built from the saved results and from the first item they resolve to, so the
 * operator sees the real paths and a sample value without rolling the table.
 */
export class ItemFilterPropertiesDialog extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: `${MODULE_ID}-item-filter-properties`,
        classes: [MODULE_ID, "brt-item-filter-properties"],
        tag: "div",
        position: { width: 540, height: 520 },
        window: { title: `${MODULE_ID}.ItemFilters.PropertiesTitle`, icon: "fa-solid fa-list", resizable: true },
        actions: {
            /** Write the clicked path in the filter row that opened the picker. */
            pickProperty: ItemFilterPropertiesDialog.onPickProperty,
        },
    };

    static PARTS = {
        list: { template: `${PATH}/templates/app/item-filter-properties.hbs` },
    };

    /** The available properties, each tagged with the group it belongs to. */
    properties = [];
    /** Called with the chosen path. */
    onPick = null;

    /**
     * Open the picker.
     * @param {Array<{path: string, value: string, group: string}>} properties The available properties.
     * @param {(path: string) => void} onPick Called with the chosen path.
     * @returns {Promise<ItemFilterPropertiesDialog>} The rendered application.
     */
    static open(properties, onPick) {
        const dialog = new ItemFilterPropertiesDialog({
            // A unique id lets the operator reopen the picker from another row without a collision.
            id: `${MODULE_ID}-item-filter-properties-${foundry.utils.randomID(6)}`,
            // Localize here so the title is correct whether or not the framework localizes window.title.
            window: { title: game.i18n.localize(`${MODULE_ID}.ItemFilters.PropertiesTitle`) },
        });
        dialog.properties = properties;
        dialog.onPick = onPick;
        return dialog.render({ force: true });
    }

    /**
     * Group the properties by source and localize the labels.
     * @param {Record<string, unknown>} options Render options.
     * @returns {Promise<Record<string, unknown>>} The template context.
     */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const groups = [
            { id: "result", label: game.i18n.localize(`${MODULE_ID}.ItemFilters.PropertiesResult`) },
            { id: "item", label: game.i18n.localize(`${MODULE_ID}.ItemFilters.PropertiesItem`) },
        ]
            .map((group) => ({
                ...group,
                properties: this.properties.filter((property) => property.group === group.id),
            }))
            .filter((group) => group.properties.length);
        return {
            ...context,
            groups,
            empty: !groups.length,
            labels: {
                hint: game.i18n.localize(`${MODULE_ID}.ItemFilters.PropertiesHint`),
                search: game.i18n.localize(`${MODULE_ID}.ItemFilters.PropertiesSearch`),
                empty: game.i18n.localize(`${MODULE_ID}.ItemFilters.PropertiesEmpty`),
            },
        };
    }

    /**
     * Filter the list while the operator types, without re-rendering the form.
     * @param {object} context The template context.
     * @param {object} options Render options.
     * @returns {Promise<void>}
     */
    async _onRender(context, options) {
        await super._onRender(context, options);
        const search = /** @type {HTMLInputElement|null} */ (this.element?.querySelector("[data-field='search']"));
        search?.addEventListener("input", () => this._filter(search.value));
    }

    /**
     * Hide the rows that do not contain the typed text.
     * @param {string} text The typed text.
     * @returns {void}
     */
    _filter(text) {
        const needle = String(text ?? "")
            .trim()
            .toLowerCase();
        for (const row of this.element?.querySelectorAll("[data-property-path]") ?? []) {
            row.hidden = needle.length > 0 && !row.dataset.propertyPath.toLowerCase().includes(needle);
        }
    }

    /** Write the chosen path in the filter row and close the picker. */
    static async onPickProperty(_event, target) {
        this.onPick?.(target.dataset.path);
        return this.close();
    }
}
