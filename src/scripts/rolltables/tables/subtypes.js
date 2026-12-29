import { CONSTANTS } from "../constants/constants.js";

const { MODULE_ID, FLAGS } = CONSTANTS;
export const WORLD_SUBTYPES = "table-subtypes";
export const TABLE_SUBTYPE = "table-subtype";
export const RESULT_SUBTYPE = "result-subtype";

export const typeLabels = {
    none: "TypeDefault", better: "BetterTable", loot: "TypeLoot", harvest: "TypeHarvest", story: "TypeStory",
};

const glyphs = { none: "fa-table-list", better: "fa-dice-d20", harvest: "fa-leaf", loot: "fa-coins", story: "fa-book-open" };

/** Apply the same localized type and subtype marker in the table directory and chat. */
export function setTableTypeIcon(marker, table, requestedType) {
    const saved = requestedType ?? table?.flags?.[MODULE_ID]?.[FLAGS.TABLE_TYPE_KEY];
    const type = Object.hasOwn(glyphs, saved) ? saved : "none";
    const subtype = subtypeDefinition(table, type);
    marker.dataset.brtType = type;
    marker.className = "brt-table-type fa-solid " + (subtype?.icon ?? glyphs[type]);
    marker.title = [game.i18n.localize(MODULE_ID + "." + typeLabels[type]), subtype?.label].filter(Boolean).join(" · ");
    marker.setAttribute("role", "img");
    marker.setAttribute("aria-label", marker.title);
}

const definitions = new Map();
const idPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const iconPattern = /^fa-[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** @typedef {{id: string, label: string, icon: string}} SubtypeDefinition */

/** Validate a declarative subtype from a module or the GM's world settings. */
export function validSubtype(type, definition) {
    return Object.hasOwn(typeLabels, type) && type !== "none" && definition
        && typeof definition.id === "string" && definition.id !== "none" && idPattern.test(definition.id)
        && typeof definition.label === "string" && !!definition.label.trim()
        && typeof definition.icon === "string" && iconPattern.test(definition.icon);
}

/**
 * Register a client-local definition. Repeating the same definition is safe.
 * @param {string} type The parent BRT type.
 * @param {SubtypeDefinition} definition Stable English ID, display name and Font Awesome glyph.
 * @returns {void}
 */
export function registerTableSubtype(type, definition) {
    if (!validSubtype(type, definition)) throw new TypeError("Invalid BRT table subtype definition.");
    const { id, label, icon } = definition;
    const key = type + "/" + id;
    const previous = definitions.get(key);
    if (previous && (previous.label !== label || previous.icon !== icon)) {
        throw new Error("BRT table subtype already registered: " + key);
    }
    definitions.set(key, { type, id, label, icon });
}

const search = { id: "loot", label: "Search the Body", icon: "fa-magnifying-glass" };
for (const type of ["loot", "harvest"]) registerTableSubtype(type, search);
for (const [type, id, label, icon] of [
    ["loot", "merchant", "Merchant", "fa-store"],
    ["loot", "auctioneer", "Auction Lots", "fa-gavel"],
    ["harvest", "butcher", "Butcher", "fa-drumstick-bite"],
    ["harvest", "skin", "Skin", "fa-paw"],
    ["harvest", "trophy", "Take Trophies", "fa-skull"],
    ["harvest", "venom", "Extract Venom", "fa-flask"],
    ["harvest", "essence", "Draw Essence", "fa-wand-sparkles"],
]) registerTableSubtype(type, { id, label, icon });

/**
 * Return independent copies. World definitions take precedence over module defaults.
 * @param {string} type Parent BRT type.
 * @returns {Array<SubtypeDefinition & {type: string}>}
 */
export function listTableSubtypes(type) {
    const catalog = new Map();
    const world = game.settings.get(MODULE_ID, WORLD_SUBTYPES);
    for (const entry of [...definitions.values(), ...(Array.isArray(world) ? world : [])]) {
        if (entry?.type === type && validSubtype(type, entry)) catalog.set(entry.id, { ...entry });
    }
    return [...catalog.values()];
}

/** Read saved metadata from a Foundry document or a projected compendium index entry. */
export function savedSubtype(doc, key) {
    const value = doc?.flags?.[MODULE_ID]?.[key];
    return typeof value === "string" && value.trim() && value.trim() !== "none" ? value.trim() : null;
}

/**
 * Resolve an optional result override, retaining an unknown ID if its defining module is absent.
 * @param {{flags?: object}} table RollTable or compendium entry with the subtype flag indexed.
 * @param {{flags?: object}} [result] Optional TableResult belonging to that table.
 * @returns {string|null}
 */
export function getTableSubtype(table, result) {
    return savedSubtype(result, RESULT_SUBTYPE) ?? savedSubtype(table, TABLE_SUBTYPE);
}

/** A display lookup never changes saved flags. */
export function subtypeDefinition(table, type = table.flags?.[MODULE_ID]?.[FLAGS.TABLE_TYPE_KEY]) {
    const id = getTableSubtype(table);
    return id ? listTableSubtypes(type).find(entry => entry.id === id) ?? { id, label: id } : null;
}
