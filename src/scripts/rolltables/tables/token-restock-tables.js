import { subtypeDefinition, TABLE_SUBTYPE, typeLabels } from "./subtypes.js";
import { CONSTANTS } from "../constants/constants.js";
import ItemPilesHelpers from "../lib/item-piles-helpers.js";
import NameSearch from "../libs/name-search/name-search.js";
import { normalizeTableName, resultReference } from "./result-links.js";
import { BRTBetterHelpers } from "./better/brt-helper.js";

const { MODULE_ID, FLAGS } = CONSTANTS;
const recentChoices = new Map();

function tableType(table) {
    return table.flags?.[MODULE_ID]?.[FLAGS.TABLE_TYPE_KEY] || "none";
}

function linkedType(row) {
    const ref = resultReference(row);
    if (ref?.uuid) {
        try {
            const type = foundry.utils.parseUuid(ref.uuid)?.type;
            if (type) return type;
        } catch { /* Older rows can still identify the target collection. */ }
    }
    if (["text", 0, "0"].includes(row.type)) return undefined;
    const source = row._source ?? row;
    const collection = source.documentCollection ?? source.collection;
    return game.packs.get(collection)?.documentName ?? collection;
}

function hasInventory(table) {
    const type = tableType(table);
    if (type !== "none") return ["better", "loot", "harvest"].includes(type);
    if (table.flags?.[MODULE_ID]?.[FLAGS.LOOT_CURRENCY_STRING_KEY]) return true;
    return table.results?.some(row => {
        const source = row._source ?? row;
        const documentType = linkedType(row);
        const convertsToLoot = ["Actor", "Scene"].includes(documentType) && game.itempiles?.API?.ITEM_CLASS_LOOT_TYPE;
        return convertsToLoot || ["Item", "RollTable"].includes(documentType) || row.flags?.[MODULE_ID]?.[FLAGS.GENERIC_RESULT_CURRENCIES]?.length
            || /\/currency\b/i.test(source.description ?? source.text ?? source.name ?? "");
    });
}

/** Whether the current GM can restock from this RollTable's saved type or results. */
export function isInventoryTable(table) {
    return table?.documentName === "RollTable" && table.testUserPermission(game.user, "OBSERVER") && hasInventory(table);
}

async function compendiumTables(pack) {
    const fields = [`flags.${MODULE_ID}.${FLAGS.TABLE_TYPE_KEY}`, `flags.${MODULE_ID}.${TABLE_SUBTYPE}`, `flags.${MODULE_ID}.${FLAGS.LOOT_CURRENCY_STRING_KEY}`, "flags.tagger.tags"];
    let index = await pack.getIndex({ fields });
    // Foundry can project embedded result fields. Typed inventory packs only need their basic index.
    if ([...index.values()].some(row => tableType(row) === "none" && !row.flags?.[MODULE_ID]?.[FLAGS.LOOT_CURRENCY_STRING_KEY])) {
        index = await pack.getIndex({ fields: [...fields,
            "results.type", "results.documentUuid", "results.documentCollection", "results.documentId",
            "results.collection", "results.resultId", "results.description", "results.text", "results.name",
            `results.flags.${MODULE_ID}.${FLAGS.GENERIC_RESULT_UUID}`, `results.flags.${MODULE_ID}.${FLAGS.GENERIC_RESULT_CURRENCIES}`,
        ] }).catch(() => index);
    }
    return [...index.values()].filter(hasInventory).map(row => ({
        uuid: pack.getUuid(row._id), name: row.name, flags: row.flags, compendium: pack,
    }));
}

/** Labels use the table's saved BRT type and its collection to distinguish namesakes. */
export function restockTableLabel(table) {
    const type = game.i18n.localize(`${MODULE_ID}.${typeLabels[tableType(table)] ?? "TypeDefault"}`);
    const source = table.compendium?.title ?? table.compendium?.metadata?.label ?? game.i18n.localize(`${MODULE_ID}.ResultLinks.World`);
    const subtype = subtypeDefinition(table);
    return [table.name, type, subtype?.label, source].filter(Boolean).join(" · ");
}

/** Describe each target's Item Piles links for both inventory choices in the restock dialog. */
export async function describeTokenInventoryLinks(tokens) {
    const names = new Map();
    function tableName(uuid) {
        if (!names.has(uuid)) names.set(uuid, (async () => {
            try {
                const table = await foundry.utils.fromUuid(uuid, { strict: false });
                if (table?.documentName === "RollTable") return table.name;
            } catch { /* The pack may no longer be installed. Keep the saved reference visible. */ }
            return game.i18n.format(`${MODULE_ID}.TokenRewards.UnavailableTable`, { uuid });
        })());
        return names.get(uuid);
    }
    async function describe(uuids) {
        if (!uuids.length) return "";
        const tables = (await Promise.all(uuids.map(tableName))).join(", ");
        return game.i18n.format(`${MODULE_ID}.TokenRewards.InventoryLink`, { tables });
    }
    return new Map(await Promise.all(tokens.map(async token => {
        const local = ItemPilesHelpers.getPopulationTables(token);
        const current = token.actorLink ? ItemPilesHelpers.getPopulationTables(token.actor) : local;
        const linked = await describe(ItemPilesHelpers.populationTableUuids(current));
        const localUuids = token.actorLink ? ItemPilesHelpers.populationTableUuids(local) : [];
        return [token.uuid, { linked, unlinked: localUuids.length ? await describe(localUuids) : linked }];
    })));
}

function rankedMatches(entries, search, names, sharedTags) {
    const matches = new Set();
    const add = list => list.forEach(entry => matches.add(entry));
    const words = new Set(names.flatMap(name => normalizeTableName(name).split(" ").filter(word => word.length >= 4)));
    for (const name of names) {
        add(search.search(name));
        for (const word of normalizeTableName(name).split(" ")) {
            if (words.has(word)) add(search.search(word));
        }
    }
    // An explicitly shared tag takes precedence over approximate name suggestions.
    add(entries.filter(entry => sharedTags.has(entry.uuid))
        .sort((a, b) => sharedTags.get(b.uuid).length - sharedTags.get(a.uuid).length));
    // A named NPC may have a profession embedded in a longer name, e.g. "Ada la Falegname".
    for (const word of [...words].sort((a, b) => b.length - a.length)) {
        add(search.search(word, { suggestions: true }).filter(entry => normalizeTableName(entry.name).split(" ").includes(word)));
    }
    for (const name of names) add(search.search(name, { suggestions: true }));
    return [...matches];
}

// Group numbered instances of the same creature while keeping distinct NPC professions separate.
function recipientKey(token, merchant) {
    const name = normalizeTableName(token.name).replace(/\s+#?\d+$/, "");
    return JSON.stringify([Boolean(merchant), normalizeTableName(token.baseActor?.name ?? token.actor?.name), name]);
}

/** Build the token's table chooser without drawing a result or writing document flags. */
export async function restockTableChoices(targets, pile, merchant) {
    const tokens = Array.isArray(targets) ? targets : targets ? [targets] : [];
    const world = [...game.tables.values()].filter(isInventoryTable);
    const packs = [...game.packs.values()].filter(pack => pack.visible && pack.documentName === "RollTable");
    const indexes = await Promise.allSettled(packs.map(compendiumTables));
    const packed = indexes.flatMap(result => result.status === "fulfilled" ? result.value : []);
    const searchOptions = { normalize: normalizeTableName, getTags: NameSearch.getTaggerTags };
    const worldSearch = new NameSearch(world, searchOptions);
    const packSearch = new NameSearch(packed, searchOptions);
    const tableTags = new Map([...world, ...packed].map(entry => [entry.uuid, NameSearch.getTaggerTags(entry)]));
    const resolved = new Map(world.map(doc => [doc.uuid, doc]));
    function resolve(uuid) {
        if (!resolved.has(uuid)) resolved.set(uuid, (async () => {
            const doc = await foundry.utils.fromUuid(uuid, { strict: false });
            return isInventoryTable(doc) ? doc : null;
        })().catch(() => null));
        return resolved.get(uuid);
    }

    const catalog = { world, packed, worldSearch, packSearch, tableTags, packs, indexes, resolve };
    const forTargets = (recipients, isMerchant) => choicesForRecipients(recipients, pile, isMerchant, catalog);
    return {
        ...(await forTargets(tokens, merchant)),
        /** Reuse the catalog to suggest tables for one inventory group. */
        forTargets,
    };
}

async function choicesForRecipients(tokens, pile, merchant, catalog) {
    const { world, packed, worldSearch, packSearch, tableTags, packs, indexes, resolve } = catalog;
    const names = [...new Set(tokens.flatMap(token => [token.name, token.actor?.name, token.baseActor?.name]).filter(Boolean))];
    const tagKey = tag => tag.normalize("NFC").toLowerCase();
    const recipientTags = new Set(tokens.flatMap(token => [token, token.actor, token.baseActor])
        .flatMap(NameSearch.getTaggerTags).map(tagKey));
    const sharedTags = new Map();
    if (recipientTags.size) {
        for (const [uuid, tags] of tableTags) {
            const shared = tags.filter(tag => recipientTags.has(tagKey(tag)));
            if (shared.length) sharedTags.set(uuid, shared);
        }
    }
    const worldMatches = rankedMatches(world, worldSearch, names, sharedTags).slice(0, 12);
    const packMatches = rankedMatches(packed, packSearch, names, sharedTags).slice(0, 12);
    const parents = [...worldMatches, ...(await Promise.all(packMatches.map(entry => resolve(entry.uuid)))).filter(Boolean)];

    const configured = [];
    for (const source of new Set([pile, ...tokens].filter(Boolean))) {
        configured.push(...ItemPilesHelpers.populationTableUuids(game.itempiles.API.getActorFlagData(source)?.tablesForPopulate));
    }
    for (const token of tokens) {
        if (token.actorLink) configured.push(...ItemPilesHelpers.populationTableUuids(ItemPilesHelpers.getPopulationTables(token)));
        const actor = token.documentName === "Actor" ? token : token.actor;
        for (const entry of actor?.getFlag?.(MODULE_ID, FLAGS.ACTOR_LIST.ROLL_TABLES_LIST) ?? []) {
            if (entry?.uuid) configured.push(entry.uuid);
        }
    }
    const configuredTables = (await Promise.all(configured.map(resolve))).filter(Boolean);
    const category = tokens.length === 1 && parents.length ? JSON.stringify([Boolean(merchant), parents[0].uuid]) : null;
    const recentIds = new Set([...tokens.flatMap(token => recentChoices.get(recipientKey(token, merchant)) ?? []), ...(recentChoices.get(category) ?? [])]);
    const recent = (await Promise.all([...recentIds].map(resolve))).filter(Boolean).slice(0, 3);

    const groups = [];
    const tables = new Map();
    function addGroup(label, docs) {
        if (!docs.length) return;
        groups.push({ label, docs });
        for (const { table } of docs) tables.set(table.uuid, table);
    }
    const key = name => game.i18n.localize(`${MODULE_ID}.TokenRewards.${name}`);
    addGroup(key("Recent"), recent.map(table => ({ table })));
    const roots = new Map([...configuredTables, ...parents].map(doc => [doc.uuid, doc]));
    const rootGroups = await Promise.all([...roots.values()].map(async table => {
        const children = new Map();
        const rows = [...table.results.values()].filter(row => linkedType(row) === "RollTable");
        const links = await Promise.allSettled(rows.map(async row => {
            const uuid = resultReference(row)?.uuid;
            if (uuid) return resolve(uuid);
            return (await BRTBetterHelpers.resolveResultLink(row)).document;
        }));
        for (const link of links) {
            const child = link.status === "fulfilled" ? link.value : null;
            if (isInventoryTable(child) && child.uuid !== table.uuid) {
                children.set(child.uuid, child);
            }
        }
        const label = configured.includes(table.uuid) ? key("Configured") : sharedTags.has(table.uuid)
            ? game.i18n.format(`${MODULE_ID}.TokenRewards.SharedTags`, { tags: sharedTags.get(table.uuid).join(", ") }) : key("Suggested");
        return { label: label + " · " + table.name, docs: [{ table }, ...[...children.values()].map(child => ({ table: child, child: true }))] };
    }));
    for (const group of rootGroups) addGroup(group.label, group.docs);
    addGroup(key("OtherWorldTables"), world.filter(table => !tables.has(table.uuid)).map(table => ({ table })));
    for (const [i, pack] of packs.entries()) {
        if (indexes[i].status !== "fulfilled") continue;
        const docs = indexes[i].value.filter(entry => !tables.has(entry.uuid)).map(table => ({ table }));
        addGroup(pack.title ?? pack.metadata?.label ?? pack.collection, docs);
    }
    return { groups, tables, category, sharedTags };
}

/** Keep only the last three successful choices for this kind of recipient in this GM session. */
export function rememberRestockTable(token, merchant, uuid, category) {
    for (const key of [recipientKey(token, merchant), category].filter(Boolean)) {
        const previous = recentChoices.get(key) ?? [];
        recentChoices.set(key, [uuid, ...previous.filter(id => id !== uuid)].slice(0, 3));
    }
}
