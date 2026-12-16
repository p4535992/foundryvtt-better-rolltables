import { CONSTANTS } from "../constants/constants.js";
import ItemPilesHelpers from "../lib/item-piles-helpers.js";
import { commercialName } from "../lib/lib.js";

/** Identify the linked source even when the inventory item has a commercial name. */
export function stockSource(item) {
    return item.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.GENERIC_RESULT_UUID]
        || item._stats?.compendiumSource || item._stats?.duplicateSource || item.flags?.core?.sourceId;
}

function stockQuantity(item) {
    return ItemPilesHelpers.hasItemQuantity(item) ? Math.max(0, ItemPilesHelpers.getItemQuantity(item)) : 1;
}

/** Calculate additions against current stock without changing the drawn or owned items. */
export function planTokenStock(actor, rolledItems, topUp) {
    const inventory = [...actor.items.values()];
    const additions = [];
    const legacySources = new Map();
    for (const item of rolledItems) {
        const source = stockSource(item);
        const alias = commercialName(item);
        const sameStock = owned => stockSource(owned) === source && commercialName(owned) === alias;
        const exact = source ? inventory.filter(sameStock) : [];
        const data = { ...item };
        // A compendium ID is not a target stack ID.
        delete data._id;
        delete data.id;
        // Native or older items can lack provenance. Use Item Piles' system-specific similarity rules for those.
        const matches = exact.length ? exact : ItemPilesHelpers.findSimilarItem(
            inventory.filter(owned => !stockSource(owned) && (alias
                ? (commercialName(owned) || owned.name) === alias : !commercialName(owned))), data, { returnOne: false },
        ) || [];
        if (source && !exact.length) {
            for (const owned of matches) {
                if (legacySources.has(owned.id) && !sameStock(legacySources.get(owned.id))) {
                    throw new Error(game.i18n.format(`${CONSTANTS.MODULE_ID}.TokenRewards.Conflict`, { name: item.name }));
                }
                legacySources.set(owned.id, item);
            }
        }
        const requested = stockQuantity(item);
        const quantity = topUp ? requested - matches.reduce((sum, owned) => sum + stockQuantity(owned), 0) : requested;
        if (quantity <= 0) continue;

        // Item Piles merges by ID or similarity. Refuse an ambiguous delivery before it can modify another source's stack.
        if (!matches.length && source) {
            const others = [...inventory, ...additions.map(entry => entry.item)].filter(other => !sameStock(other));
            if (ItemPilesHelpers.findSimilarItem(others, data)) {
                throw new Error(game.i18n.format(`${CONSTANTS.MODULE_ID}.TokenRewards.Conflict`, { name: item.name }));
            }
        }
        if (matches.length) data._id = matches[0].id;
        additions.push({ item: data, quantity });
    }
    return additions;
}
