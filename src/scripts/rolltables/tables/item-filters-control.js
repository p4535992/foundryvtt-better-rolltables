/** @import { RollTable } from "../types.js" */

import { CONSTANTS } from "../constants/constants.js";
import { normalizeItemFilters } from "../lib/lib.js";

const { MODULE_ID, FLAGS } = CONSTANTS;

/** How many results are resolved before the picker gives up looking for a sample item. */
const SAMPLE_ITEM_ATTEMPTS = 5;

/**
 * Read the item filters saved on a table.
 * @param {RollTable} table The table to read.
 * @returns {Array<{path: string, operator: string, value: *}>} The normalized filters.
 */
export function itemFiltersFromTable(table) {
    return normalizeItemFilters(table?.getFlag(MODULE_ID, FLAGS.GENERIC_ITEM_FILTERS_KEY));
}

/**
 * Describe the current filter state under the sheet button.
 * @param {Array<{path: string, operator: string, value: *, enabled: boolean, negate: boolean}>} filters
 * The normalized filters.
 * @returns {string} The localized hint.
 */
export function itemFiltersHint(filters) {
    const list = Array.isArray(filters) ? filters : [];
    const active = list.filter((filter) => filter?.enabled !== false).length;
    if (!list.length) {
        return game.i18n.localize(`${MODULE_ID}.ItemFilters.None`);
    }
    if (!active) {
        return game.i18n.format(`${MODULE_ID}.ItemFilters.DisabledOnly`, { count: list.length });
    }
    if (active < list.length) {
        return game.i18n.format(`${MODULE_ID}.ItemFilters.ActiveWithDisabled`, {
            active,
            disabled: list.length - active,
        });
    }
    return game.i18n.format(`${MODULE_ID}.ItemFilters.Active`, { count: active });
}

/**
 * Format a property value for the picker preview.
 * @param {*} value The value to show.
 * @returns {string} A short single line preview.
 */
function formatPropertyValue(value) {
    if (value === null || value === undefined) {
        return "";
    }
    if (Array.isArray(value) || value instanceof Set) {
        return [...value].join(", ").slice(0, 80);
    }
    if (typeof value === "object") {
        return JSON.stringify(value).slice(0, 80);
    }
    return String(value).slice(0, 80);
}

/**
 * Flatten the properties of an item that an operator can filter on.
 * `system` is walked up to two levels, so `system.rarities` and `system.price.value` are listed
 * without exploding a whole description or an activity list. An array also exposes its first
 * entry as an indexed path (`system.rarities[0]`, `system.rarities[0].type`), so an array of
 * objects can be filtered without knowing its shape in advance.
 * @param {object} itemData The item data to walk.
 * @returns {Array<[string, *]>} The property paths with their value.
 */
function flattenItemPaths(itemData) {
    const paths = [];
    if (!itemData) {
        return paths;
    }
    const walk = (value, prefix, depth) => {
        if (depth > 2 || value === null || value === undefined) {
            return;
        }
        // dnd5e stores `system.rarities` and `system.properties` as a Set, so both containers
        // must expose the indexed entry.
        const entries = Array.isArray(value) ? value : value instanceof Set ? [...value] : null;
        if (entries) {
            paths.push([prefix, entries]);
            // The index does not consume a level, so `system.rarities[0].type` is still listed.
            if (entries.length) {
                walk(entries[0], `${prefix}[0]`, depth);
            }
            return;
        }
        if (typeof value !== "object") {
            paths.push([prefix, value]);
            return;
        }
        for (const [key, child] of Object.entries(value)) {
            walk(child, `${prefix}.${key}`, depth + 1);
        }
    };
    for (const key of ["name", "type", "img"]) {
        if (itemData[key] !== undefined) {
            paths.push([key, itemData[key]]);
        }
    }
    for (const [key, value] of Object.entries(itemData.system ?? {})) {
        walk(value, `system.${key}`, 1);
    }
    return paths;
}

/**
 * Resolve the first item of the table, used as a sample for the property picker.
 * @param {Array<object>} results The saved table results.
 * @returns {Promise<object|null>} The item data, when a result points to an item.
 */
async function itemFilterSampleItem(results) {
    const api = game.modules.get(MODULE_ID)?.api;
    if (!api?.resultToItemData) {
        return null;
    }
    let attempts = 0;
    for (const result of results) {
        const data = result?.toObject ? result.toObject(false) : result;
        // Foundry 14 replaced documentCollection with documentUuid; the deprecated getter throws
        // when the result has no document, which is the normal case for a text result.
        if (!data?.documentUuid) {
            continue;
        }
        if (attempts >= SAMPLE_ITEM_ATTEMPTS) {
            break;
        }
        attempts++;
        let item;
        try {
            item = await api.resultToItemData(data);
        } catch {
            // A result that points to a missing document is not a usable sample.
            continue;
        }
        const document = item?.toObject ? item.toObject() : item;
        if (!document || document.documentName === "RollTable") {
            continue;
        }
        return document;
    }
    return null;
}

/**
 * Collect the property paths an operator can use in a filter row, with a sample value.
 * The table is not rolled: the paths come from the saved results and from the first item those
 * results resolve to, so opening the picker never consumes a draw.
 * @param {RollTable} table The table being filtered.
 * @returns {Promise<Array<{path: string, value: string, group: string}>>} The available properties.
 */
export async function itemFilterProperties(table) {
    const results = table?.results?.contents ?? Array.from(table?.results ?? []);
    const properties = [];
    const seen = new Set();
    const add = (path, value, group) => {
        if (seen.has(path)) {
            return;
        }
        seen.add(path);
        properties.push({ path, value: formatPropertyValue(value), group });
    };
    for (const result of results) {
        const data = result?.toObject ? result.toObject(false) : result;
        add("text", data?.text, "result");
        add("img", data?.img, "result");
        for (const [scope, flags] of Object.entries(data?.flags ?? {})) {
            for (const [key, value] of Object.entries(flags ?? {})) {
                add(`flags.${scope}.${key}`, value, "result");
            }
        }
    }
    for (const [path, value] of flattenItemPaths(await itemFilterSampleItem(results))) {
        add(path, value, "item");
    }
    return properties;
}

/**
 * Add the item filter button to the sheet summary when the table can be edited.
 * @param {HTMLElement} summary The rendered summary part of the RollTable sheet.
 * @param {object} sheet The RollTable sheet being rendered.
 * @returns {void}
 */
export function addItemFiltersControl(summary, sheet) {
    const table = sheet?.document;
    if (!summary || !table || !sheet.isEditable) {
        return;
    }
    const document = summary.ownerDocument;
    const buttonId = `${MODULE_ID}-item-filters-open-${table.id}`;
    const group = document.createElement("div");
    group.className = "form-group brt-item-filters-control";
    const label = document.createElement("label");
    label.htmlFor = buttonId;
    label.textContent = game.i18n.localize(`${MODULE_ID}.ItemFilters.Label`);
    const fields = document.createElement("div");
    fields.className = "form-fields";
    const button = document.createElement("button");
    button.type = "button";
    button.id = buttonId;
    button.dataset.action = "brtItemFilters";
    button.className = "brt-item-filters-button";
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-filter";
    icon.setAttribute("aria-hidden", "true");
    button.append(icon, ` ${game.i18n.localize(`${MODULE_ID}.ItemFilters.Button`)}`);
    fields.append(button);
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = itemFiltersHint(itemFiltersFromTable(table));
    group.append(label, fields, hint);
    summary.append(group);
}

/**
 * Refresh the summary hint after the filters change, without re-rendering the sheet form.
 * @param {object} sheet The open RollTable sheet.
 * @param {Array<{path: string, operator: string, value: *}>} filters The saved filters.
 * @returns {void}
 */
export function syncItemFiltersControl(sheet, filters) {
    const hint = sheet?.element?.querySelector(".brt-item-filters-control .hint");
    if (hint) {
        hint.textContent = itemFiltersHint(filters);
    }
}
