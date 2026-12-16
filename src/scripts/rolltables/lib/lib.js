/** @import { RollTable } from "../types.js" */

import { CONSTANTS } from "../constants/constants.js";
import { BRTBetterHelpers } from "../tables/better/brt-helper.js";
import Logger from "./logger.js";

// =========================================================================================

/** Only an explicitly different BRT label distinguishes a commercial variant of the source. */
export function commercialName(document) {
    const flags = document.flags?.[CONSTANTS.MODULE_ID];
    const name = flags?.[CONSTANTS.FLAGS.GENERIC_RESULT_CUSTOM_NAME]?.trim();
    return name && name !== flags[CONSTANTS.FLAGS.GENERIC_RESULT_ORIGINAL_NAME]?.trim() ? name : "";
}

/**
 * Reset the drawn state of a RollTable.
 * Foundry 14 replaced `RollTable#reset` with `RollTable#resetResults`; the legacy call is kept
 * for older versions. Without this, a table without replacement keeps its drawn rows forever.
 * @param {RollTable} table The table to reset.
 * @returns {Promise<void>}
 */
export async function resetTableResults(table) {
    if (typeof table?.resetResults === "function") {
        return table.resetResults();
    }
    return table?.reset?.();
}

/**
 * Here is a little function that checks the validity of both types of regexes, strings or patterns
 * The user will be able to test both 'test' and '/test/g'.
 * let a = validateRegex("/test/i");
 * let b = new RegExp("/test/i");
 * let s = "teSt";
 * let t1 = a.test(s); // true
 * let t2 = b.test(s); // false
 * @see https://stackoverflow.com/questions/17250815/how-to-check-if-the-input-string-is-a-valid-regular-expression
 * @param {string} stringToCheck The string passed to check
 * @param {string} [pattern=""] The regular expression to use on the string passed.
 * @param {boolean} [enableExactMatch=false] Enable Exact Match.
 * @param {boolean} [enableAnySuffixMatch=false] Enable Any Suffix Match.
 * @returns {boolean} The regular expression match the string passed.
 */
export function testWithRegex(stringToCheck, pattern = "", enableExactMatch = false, enableAnySuffixMatch = false) {
    if (!pattern) {
        return false;
    }
    if (enableExactMatch) {
        let t2 = stringToCheck?.toLowerCase()?.trim() === pattern?.toLowerCase()?.trim();
        if (t2) {
            Logger.debug(`testWithRegex | Regex found with enableExactMatch ${stringToCheck} === ${pattern}`, false);
        }
        return t2;
    }

    let stringToCheckTmp = stringToCheck?.toLowerCase()?.trim();
    let patternTmp = pattern?.toLowerCase()?.trim();
    if (enableAnySuffixMatch && !patternTmp.endsWith(`(.*?)`)) {
        patternTmp = `^${patternTmp}(.*?)$`;
    } else {
        patternTmp = `^${patternTmp}$`;
    }
    try {
        let t1 = new RegExp(patternTmp).test(stringToCheckTmp); // stringToCheck.match(patternTmp);
        if (t1) {
            Logger.debug(`testWithRegex | Regex found ${stringToCheck} <=> ${pattern}`, false);
        }
        return t1;
    } catch (e) {
        Logger.error(`testWithRegex | Regex error ${stringToCheck} <=> ${pattern}`, false, e);
        return false;
    }
}

/**
 *
 * @param {string} stringToCheck
 * @param {RollTable} document
 * @param {Object} options
 * @param {boolean} [options.enableExactMatch=false] Enable Exact Match.
 * @param {boolean} [options.enableAnySuffixMatch=false] Enable Any Suffix Match.
 * @param {boolean} [options.forceCheckOnNameIfNotFoundedMatch=false] Enable Any Suffix Match.
 * @returns {boolean} The regular expression match the string passed.
 */
export function testRegexTable(stringToCheck, document, options) {
    const enableExactMatch = options.enableExactMatch;
    const enableAnySuffixMatch = options.enableAnySuffixMatch;
    const forceCheckOnNameIfNotFoundedMatch = options.forceCheckOnNameIfNotFoundedMatch;

    let brtSourceReference =
        foundry.utils.getProperty(document, `flags.${CONSTANTS.MODULE_ID}.brt-source-value`)?.trim() || "";
    brtSourceReference = brtSourceReference.replaceAll("Loot | ", "");
    brtSourceReference = brtSourceReference.replaceAll("Harvester | ", "");
    brtSourceReference = brtSourceReference.replaceAll("Better ", "");
    brtSourceReference = brtSourceReference.replaceAll("RollTable", "");

    let isFound = testWithRegex(stringToCheck, brtSourceReference, enableExactMatch, enableAnySuffixMatch);

    if (!isFound && forceCheckOnNameIfNotFoundedMatch) {
        let standardSourceReference = foundry.utils.getProperty(document, `name`)?.trim() || "";
        standardSourceReference = standardSourceReference.replaceAll("Loot | ", "");
        standardSourceReference = standardSourceReference.replaceAll("Harvester | ", "");
        standardSourceReference = standardSourceReference.replaceAll("Better ", "");
        standardSourceReference = standardSourceReference.replaceAll("RollTable", "");

        isFound = testWithRegex(
            stringToCheck,
            standardSourceReference,
            enableExactMatch,
            enableAnySuffixMatch,
        );
    }

    return isFound;
}

/** Check whether the value has any enumerable data. */
export function isEmptyObject(obj) {
    // because Object.keys(new Date()).length === 0;
    // we have to do some additional check
    if (obj === null || obj === undefined) {
        return true;
    }
    if (isRealNumber(obj)) {
        return false;
    }
    if (obj instanceof Object && Object.keys(obj).length === 0) {
        return true;
    }
    if (obj instanceof Array && obj.length === 0) {
        return true;
    }
    if (obj && Object.keys(obj).length === 0) {
        return true;
    }
    return false;
}

/** Check for a finite numeric value. */
export function isRealNumber(inNumber) {
    return !isNaN(inNumber) && typeof inNumber === "number" && isFinite(inNumber);
}

/** Recognize a boolean or its string representation. */
export function isRealBoolean(inBoolean) {
    return String(inBoolean) === "true" || String(inBoolean) === "false";
}

/** Return a recognized boolean value or null. */
export function isRealBooleanOrElseNull(inBoolean) {
    return isRealBoolean(inBoolean) ? inBoolean : null;
}

/** Extract the text between the supplied delimiter characters. */
export function getSubstring(string, char1, char2) {
    return string.slice(string.indexOf(char1) + 1, string.lastIndexOf(char2));
}

/**
 * Parses the given object as an array.
 * If the object is a string, it splits it by commas and returns an array.
 * If the object is already an array, it returns the same array.
 * If the object is neither a string nor an array, it wraps it in an array and returns it.
 * @param {string|Array|any} obj - The object to be parsed as an array.
 * @returns {Array} - The parsed array.
 */
export function parseAsArray(obj) {
    if (!obj) {
        return [];
    }
    let arr;
    if (typeof obj === "string" || obj instanceof String) {
        arr = obj.split(",");
    } else if (obj.constructor === Array) {
        arr = obj;
    } else {
        arr = [obj];
    }
    return arr;
}

/**
 * Operators accepted by the declarative item filters, in display order.
 * @type {string[]}
 */
export const ITEM_FILTER_OPERATORS = ["eq", "neq", "lt", "lte", "gt", "gte", "in", "nin", "includes", "exists"];

/**
 * Read a filter value as the type it represents, so a text field can compare numbers and
 * booleans without asking the user for the property type.
 * `true` and `false` become booleans, numeric text becomes a number, everything else stays a
 * trimmed string.
 * @param {*} value The value typed in the dialog or stored on the flag.
 * @returns {*} The typed value.
 */
export function coerceFilterValue(value) {
    if (typeof value !== "string") {
        return value;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return trimmed;
    }
    const lower = trimmed.toLowerCase();
    if (lower === "true") {
        return true;
    }
    if (lower === "false") {
        return false;
    }
    const asNumber = Number(trimmed);
    return isRealNumber(asNumber) ? asNumber : trimmed;
}

/**
 * Normalize a property path typed in a filter row.
 * The path is a plain string, so an array entry is written in bracket notation
 * (`system.rarities[0].type`, `system["rarities"][0]["type"]`) while
 * `foundry.utils.getProperty` only understands dot notation. The stored row keeps the typed
 * path, so the dialog shows what the operator wrote.
 * @param {string} path The path typed by the operator.
 * @returns {string} The path in dot notation.
 */
export function normalizePropertyPath(path) {
    if (typeof path !== "string") {
        return "";
    }
    return path
        .trim()
        .replace(/\[\s*(?:"([^"]*)"|'([^']*)'|([^\]]*))\s*\]/g, (_match, doubleQuoted, singleQuoted, plain) => {
            const key = (doubleQuoted ?? singleQuoted ?? plain ?? "").trim();
            return key ? `.${key}` : "";
        })
        .replace(/\.{2,}/g, ".")
        .replace(/^\.+|\.+$/g, "");
}

/**
 * Read a property from item or result data through a filter path.
 * @param {object} source The data to read.
 * @param {string} path The path typed in the filter row.
 * @returns {*} The value found for the path.
 */
export function getFilterProperty(source, path) {
    const normalized = normalizePropertyPath(path);
    if (!source || !normalized) {
        return undefined;
    }
    return foundry.utils.getProperty(source, normalized);
}

/**
 * Read a filter value as a list of entries.
 * A comma separated text is split, so `common, rare` matches either value, and every entry is
 * trimmed because the dialog is a plain text field.
 * @param {*} value The value supplied by the filter.
 * @returns {Array<*>} The non-empty entries.
 */
function itemFilterListValues(value) {
    const list = Array.isArray(value) ? value : [value];
    return list
        .flatMap((entry) => (typeof entry === "string" ? entry.split(",") : [entry]))
        .map((entry) => (typeof entry === "string" ? entry.trim() : entry))
        .filter((entry) => !isEmptyFilterValue(entry));
}

/**
 * Sanitize item filters read from a table flag or submitted by the filter dialog.
 * Rows without a property path are dropped, the operator defaults to `eq`, a row is enabled
 * unless it is explicitly disabled and `negate` defaults to false.
 * `scope` is kept only when it is not the default `auto`, so a stored row stays short.
 * @param {*} itemFilters Declarative filters as stored or submitted.
 * @returns {Array<{path: string, operator: string, value: *, enabled: boolean, negate: boolean, scope?: string}>}
 * The normalized filters.
 */
export function normalizeItemFilters(itemFilters) {
    if (!Array.isArray(itemFilters)) {
        return [];
    }
    const filters = [];
    for (const filter of itemFilters) {
        const path = typeof filter?.path === "string" ? filter.path.trim() : "";
        if (!path) {
            continue;
        }
        const operator = typeof filter?.operator === "string" && filter.operator ? filter.operator : "eq";
        const value = typeof filter?.value === "string" ? filter.value.trim() : filter?.value;
        const normalized = { path, operator, value, enabled: filter?.enabled !== false, negate: filter?.negate === true };
        if (["result", "item"].includes(filter?.scope)) {
            normalized.scope = filter.scope;
        }
        filters.push(normalized);
    }
    return filters;
}

/**
 * Check whether a filter value is missing, so the row can be ignored instead of hiding items.
 * `0` and `false` are real values, only an empty text or a missing value is incomplete.
 * @param {*} value The value supplied by the filter.
 * @returns {boolean} Whether the value is empty.
 */
function isEmptyFilterValue(value) {
    return value === null || value === undefined || (typeof value === "string" && !value.trim());
}

/**
 * Compare an item property with a filter value, tolerating plain text input.
 * Numbers and booleans are compared by value and text ignores case, so a text field works for
 * every system without knowing the property type in advance.
 * @param {*} current The value read from the item data.
 * @param {*} expected The value supplied by the filter.
 * @returns {boolean} Whether the two values match.
 */
function itemFilterValuesMatch(current, expected) {
    if (current === expected) {
        return true;
    }
    if (current === null || current === undefined || expected === null || expected === undefined) {
        return false;
    }
    const left = coerceFilterValue(current);
    const right = coerceFilterValue(expected);
    if (typeof left === "number" && typeof right === "number") {
        return left === right;
    }
    if (typeof left === "boolean" && typeof right === "boolean") {
        return left === right;
    }
    return String(left).trim().toLowerCase() === String(right).trim().toLowerCase();
}

/**
 * Read both values as numbers for the ordering operators.
 * @param {*} current The value read from the item data.
 * @param {*} expected The value supplied by the filter.
 * @returns {number[]|null} The two numbers, or null when one of them is not numeric.
 */
function itemFilterNumbers(current, expected) {
    const left = coerceFilterValue(current);
    const right = coerceFilterValue(expected);
    if (typeof left !== "number" || typeof right !== "number") {
        return null;
    }
    return [left, right];
}

/**
 * Apply one operator to a property value.
 * @param {*} current The value read from the item data.
 * @param {string} operator One of `ITEM_FILTER_OPERATORS`.
 * @param {*} expected The value supplied by the filter.
 * @returns {boolean} Whether the value satisfies the operator.
 */
function itemFilterTest(current, operator, expected) {
    if (operator === "exists") {
        return current !== null && current !== undefined;
    }
    if (operator === "eq" || operator === "neq") {
        const matched = itemFilterValuesMatch(current, expected);
        return operator === "eq" ? matched : !matched;
    }
    if (operator === "lt" || operator === "lte" || operator === "gt" || operator === "gte") {
        const numbers = itemFilterNumbers(current, expected);
        if (!numbers) {
            // A property that is not a number cannot satisfy an ordering condition.
            return false;
        }
        const [left, right] = numbers;
        if (operator === "lt") {
            return left < right;
        }
        if (operator === "lte") {
            return left <= right;
        }
        if (operator === "gt") {
            return left > right;
        }
        return left >= right;
    }
    if (operator === "in" || operator === "nin") {
        const entries = itemFilterListValues(expected);
        if (!entries.length) {
            return true;
        }
        const found = entries.some((entry) => itemFilterValuesMatch(current, entry));
        return operator === "in" ? found : !found;
    }
    // includes: a comma separated value matches when the property contains any of the entries,
    // so an array property (`system.rarities`) can be tested with `common, rare`.
    const expectedEntries = itemFilterListValues(expected);
    if (!expectedEntries.length) {
        return true;
    }
    const currentEntries = Array.isArray(current) ? current : current instanceof Set ? [...current] : null;
    if (currentEntries) {
        return expectedEntries.some((entry) =>
            currentEntries.some((currentEntry) => itemFilterValuesMatch(currentEntry, entry)),
        );
    }
    if (typeof current === "string") {
        const haystack = current.toLowerCase();
        return expectedEntries.some((entry) => haystack.includes(String(entry).trim().toLowerCase()));
    }
    return false;
}

/**
 * Test a resolved property value against one declarative filter.
 * An unknown operator and a row without a value keep the item, so an incomplete row never
 * empties the table, and `negate` inverts a satisfied condition.
 * @param {*} current The value read from the item or from the table result.
 * @param {{operator?: string, value?: *, negate?: boolean}} filter Declarative filter.
 * @returns {boolean} Whether the value satisfies the filter.
 */
export function itemFilterMatchesValue(current, filter) {
    const operator = filter?.operator ?? "eq";
    // An unknown operator keeps the item: a typo must not empty the table silently.
    if (!ITEM_FILTER_OPERATORS.includes(operator)) {
        return true;
    }
    if (operator !== "exists" && isEmptyFilterValue(filter?.value)) {
        return true;
    }
    const matched = itemFilterTest(current, operator, filter.value);
    return filter?.negate === true ? !matched : matched;
}

/**
 * Read the value a filter refers to.
 * `auto` reads the table result first and falls back to the resolved item, so a flag of the
 * result (`flags.better-rolltables.brt-skill-value`) and a system property (`system.rarities`)
 * both work without a scope. An array entry is written in bracket notation
 * (`system.rarities[0].type`) and is read through `getFilterProperty`.
 * @param {{path: string, scope?: string}} filter Declarative filter.
 * @param {object} result The drawn table result.
 * @param {object} itemData The resolved item data.
 * @returns {*} The value found for the filter.
 */
export function itemFilterResolveValue(filter, result, itemData) {
    const scope = filter?.scope ?? "auto";
    if (scope === "result") {
        return getFilterProperty(result, filter.path);
    }
    if (scope === "item") {
        return getFilterProperty(itemData, filter.path);
    }
    const fromResult = getFilterProperty(result, filter.path);
    return fromResult === undefined ? getFilterProperty(itemData, filter.path) : fromResult;
}

/**
 * Test one declarative filter against a drawn table result and its resolved item.
 * @param {object} result The drawn table result.
 * @param {object} itemData The resolved item data, when the result points to an item.
 * @param {{path: string, operator?: string, value?: *, enabled?: boolean, negate?: boolean, scope?: string}} filter
 * Declarative filter.
 * @returns {boolean} Whether the result satisfies the filter.
 */
export function itemFilterMatchesResult(result, itemData, filter) {
    if (!filter?.path || filter?.enabled === false) {
        return true;
    }
    return itemFilterMatchesValue(itemFilterResolveValue(filter, result, itemData), filter);
}

/**
 * Test one declarative item filter against resolved item data.
 * The filter is system agnostic: `path` is any property path of the item data, so the same
 * option hides items by rarity, level, price, type or a custom flag.
 * A disabled row is ignored, `negate` inverts a satisfied condition, an unknown operator and a
 * row without a value keep the item, so an incomplete row never empties the table.
 * @param {object} itemData Resolved item data.
 * @param {{path: string, operator?: string, value?: *, enabled?: boolean, negate?: boolean}} filter
 * Declarative filter.
 * @returns {boolean} Whether the item data satisfies the filter.
 */
export function itemFilterMatches(itemData, filter) {
    if (!filter?.path || filter?.enabled === false) {
        return true;
    }
    return itemFilterMatchesValue(getFilterProperty(itemData, filter.path), filter);
}

/**
 * Keep only the resolved items matching every declarative filter.
 * Filters are combined with AND and are applied after the item resolution, so they can read
 * any system property without coupling the module to a specific game system.
 * @param {object[]} itemsData Resolved item data.
 * @param {Array<{path: string, operator?: string, value?: *, enabled?: boolean, negate?: boolean}>}
 * [itemFilters] Declarative filters.
 * @returns {object[]} The item data satisfying every filter.
 */
export function filterItemsData(itemsData, itemFilters) {
    const filters = normalizeItemFilters(itemFilters).filter((filter) => filter.enabled);
    if (!filters.length) {
        return itemsData;
    }
    return itemsData.filter((itemData) => filters.every((filter) => itemFilterMatches(itemData, filter)));
}

/**
 * Describe how the active rows combine, so the dialog can show the resulting rule.
 * Rows are combined with AND and a negated row is prefixed by NOT, so a mixed table reads
 * `system.rarity equals rare AND NOT system.type.value equals consumable`.
 * Two active rows with the same property, operator and value, one negated and one not, exclude
 * each other: no item can satisfy both.
 * @param {*} itemFilters Declarative filters as stored or submitted.
 * @returns {{terms: Array<{path: string, operator: string, value: *, negate: boolean, scope?: string}>, contradiction: boolean}}
 * The active terms in display order and whether they exclude each other.
 */
export function describeItemFilters(itemFilters) {
    const active = normalizeItemFilters(itemFilters).filter((filter) => filter.enabled);
    const terms = active.map(({ path, operator, value, negate, scope }) => ({
        path,
        operator,
        value,
        negate,
        ...(scope ? { scope } : {}),
    }));
    const positives = new Set();
    const negatives = new Set();
    for (const term of terms) {
        const signature = `${term.path}|${term.operator}|${String(coerceFilterValue(term.value)).toLowerCase()}`;
        (term.negate ? negatives : positives).add(signature);
    }
    return { terms, contradiction: [...positives].some((signature) => negatives.has(signature)) };
}

/**
 * Normalize the roll mode found by the pattern.
 * @param {String} mode the mode found by the pattern
 * @returns the corresponding value from `CONST.DICE_ROLL_MODES`
 */
export function getRollMode(mode) {
    switch (mode) {
        case "r":
        case "roll": {
            return "roll";
        }
        case "pr":
        case "publicroll": {
            return "publicroll";
        }
        case "gmr":
        case "gmroll": {
            return "gmroll";
        }
        case "br":
        case "broll":
        case "blindroll": {
            return "blindroll";
        }
        case "sr":
        case "selfroll": {
            return "selfroll";
        }
    }
}

/**
 * Utility method to convert the element to a number
 * @param {number|string} elementToConvertToNumber
 * @returns {Promise<number>} The number representation of the element
 */
export async function tryToConvertToNumber(elementToConvertToNumber) {
    if (elementToConvertToNumber) {
        if (isRealNumber(elementToConvertToNumber)) {
            // DO NOTHING
        } else if (String(elementToConvertToNumber) === "0") {
            elementToConvertToNumber = 0;
        } else {
            let elementI = null;
            try {
                elementI = Number(elementToConvertToNumber);
            } catch {
            // Fall back to the original value when evaluation fails.
        }
            if (elementI && isRealNumber(elementI)) {
                elementToConvertToNumber = elementI;
            } else {
                elementToConvertToNumber = await BRTBetterHelpers.tryRoll(elementToConvertToNumber, 0);
            }
        }
    } else {
        elementToConvertToNumber = 0;
    }
    return elementToConvertToNumber;
}

/**
 * Utility method to convert the element to a number
 * @param {number|string} elementToConvertToNumber
 * @returns {number} The number representation of the element
 */
export function tryToConvertToNumberSync(elementToConvertToNumber) {
    if (elementToConvertToNumber) {
        if (isRealNumber(elementToConvertToNumber)) {
            // DO NOTHING
        } else if (String(elementToConvertToNumber) === "0") {
            elementToConvertToNumber = 0;
        } else {
            let elementI = null;
            try {
                elementI = Number(elementToConvertToNumber);
            } catch {
            // Fall back to the original value when evaluation fails.
        }
            if (elementI && isRealNumber(elementI)) {
                elementToConvertToNumber = elementI;
            } else {
                elementToConvertToNumber = BRTBetterHelpers.tryRollSync(elementToConvertToNumber, 0);
            }
        }
    } else {
        elementToConvertToNumber = 0;
    }
    return elementToConvertToNumber;
}
