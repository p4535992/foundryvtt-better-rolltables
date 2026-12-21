import { CONSTANTS } from "../constants/constants.js";
import NameSearch from "../libs/name-search/name-search.js";

const { MODULE_ID, FLAGS } = CONSTANTS;
const flagPath = (flag) => `flags.${MODULE_ID}.${flag}`;
const busy = new WeakSet();

/** Normalize document names for BRT search, including names with a legacy compendium prefix. */
export function normalizeTableName(name) {
    return NameSearch.normalize(name?.replace(/^\s*(?:brt-(?:better|harvest|loot)|Better Harvester)\s*\|\s*/iu, ""));
}

/** Remove saved document references on an explicit transition to a text result. */
export function clearConvertedResultLinks(result, changes) {
    if (!result || !["text", 0, "0"].includes(changes.type) || ["text", 0, "0"].includes(result.type)) return;
    for (const key of [FLAGS.GENERIC_RESULT_UUID, FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]) {
        if (result.flags?.[MODULE_ID]?.[key] === undefined && changes.flags?.[MODULE_ID]?.[key] === undefined) continue;
        const flags = (changes.flags ??= {})[MODULE_ID] ??= {};
        delete flags[key];
        flags["-=" + key] = null;
    }
}

/** Keep the relink backup aligned with an explicit native target change in the same document update. */
export function syncResultLinks(result, changes) {
    if (!result) return;
    if (["text", 0, "0"].includes(changes.type ?? result.type)) {
        clearConvertedResultLinks(result, changes);
        return;
    }
    const uuid = changes.documentUuid;
    if (uuid === undefined || uuid === result.documentUuid) return;
    const previous = result.flags?.[MODULE_ID] ?? {};
    const flags = (changes.flags ??= {})[MODULE_ID] ??= {};
    // Compendium entries only need their indexed name. The pre-update hook is synchronous.
    const suppliedName = flags[FLAGS.GENERIC_RESULT_UUID] === uuid && flags[FLAGS.GENERIC_RESULT_ORIGINAL_NAME];
    const name = (uuid && fromUuidSync(uuid, { strict: false })?.name) || suppliedName
        || (changes.name !== previous[FLAGS.GENERIC_RESULT_CUSTOM_NAME] && changes.name) || "";
    flags[FLAGS.GENERIC_RESULT_UUID] = uuid || "";
    flags[FLAGS.GENERIC_RESULT_ORIGINAL_NAME] = name;
    const alias = flags[FLAGS.GENERIC_RESULT_CUSTOM_NAME] ?? previous[FLAGS.GENERIC_RESULT_CUSTOM_NAME];
    if (alias && alias === previous[FLAGS.GENERIC_RESULT_ORIGINAL_NAME]) flags[FLAGS.GENERIC_RESULT_CUSTOM_NAME] = name;
    const page = flags[FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID] ?? previous[FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID];
    if (page && !page.startsWith(`${uuid}.JournalEntryPage.`)) {
        delete flags[FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID];
        flags["-=" + FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID] = null;
    }
}

/** Read the stored target without invoking Foundry's deprecated field getters. */
export function resultReference(result) {
    const flags = result.flags?.[MODULE_ID] ?? {};
    const stored = flags[FLAGS.GENERIC_RESULT_UUID];
    const page = flags[FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID];
    const text = ["text", 0, "0"].includes(result.type);
    if (text && !stored && !page) return null;
    const source = result._source ?? result;
    let uuid = text ? stored || page.split(".JournalEntryPage.")[0] : result.documentUuid;
    if (!uuid && Object.hasOwn(source, "collection") && source.collection && source.resultId) {
        uuid = legacyUuid(source.collection, source.resultId);
    }
    if (!uuid && Object.getOwnPropertyDescriptor(source, "documentCollection")?.value && source.documentId) {
        uuid = legacyUuid(source.documentCollection, source.documentId);
    }
    if (!uuid && !stored && !page) return null;
    const alias = flags[FLAGS.GENERIC_RESULT_CUSTOM_NAME]?.trim();
    const nativeName = source.name?.trim() || result.name?.trim();
    const legacyText = Object.getOwnPropertyDescriptor(source, "text")?.value;
    const savedName = [nativeName, legacyText?.trim()].find(name => name && name !== alias);
    return {
        uuid: uuid || stored || page.split(".JournalEntryPage.")[0],
        stored,
        page,
        name: flags[FLAGS.GENERIC_RESULT_ORIGINAL_NAME]?.trim() || savedName || "",
        // The journal-page drop handler stores the page's actual name in the native name field.
        pageName: page ? nativeName || "" : "",
    };
}

function legacyUuid(collection, id) {
    return collection.includes(".") ? `Compendium.${collection}.${id}` : `${collection}.${id}`;
}

/** Top-level compendium links can be checked against the index, including on sidebar renders. */
async function lookup(uuid) {
    if (!uuid) return null;
    const indexed = fromUuidSync(uuid, { strict: false });
    if (indexed || !uuid.startsWith("Compendium.") || !foundry.utils.parseUuid(uuid)?.embedded?.length) return indexed;
    return fromUuid(uuid);
}

async function isLinked(ref) {
    const target = await lookup(ref.uuid);
    if (!target) return false;
    if (!ref.page) return true;
    const page = await lookup(ref.page);
    return !!page && page.documentName === "JournalEntryPage" && page.parent?.uuid === (target.uuid ?? ref.uuid);
}

/** A null status leaves a plain text or never-configured result unmarked. */
export async function resultLinkStatus(result) {
    const ref = resultReference(result);
    if (!ref) return null;
    try {
        return await isLinked(ref);
    } catch {
        // A malformed embedded UUID must not prevent checking the remaining sidebar entries.
        return false;
    }
}

/** Only an owner can repair results, and a compendium must be unlocked to save them. */
export function canRelink(table) {
    return !!table?.isOwner && (!table.pack || table.compendium?.locked === false);
}

function candidate(doc, uuid = doc.uuid) {
    return { uuid, name: doc.name };
}

/** Build the requested type's search index once per command, even for a folder. */
async function indexType(type, suggestions) {
    const entries = [];
    let partial = false;
    function add(doc, uuid) {
        const entry = candidate(doc, uuid);
        if (suggestions) entry.tags = NameSearch.getTaggerTags(doc);
        entries.push(entry);
    }
    const types = type ? [type] : CONST.COMPENDIUM_DOCUMENT_TYPES;
    for (const documentType of types) {
        for (const doc of game.collections.get(documentType)?.values() ?? []) {
            if (doc.visible && doc.name) add(doc);
        }
    }
    for (const pack of game.packs.values()) {
        if (!types.includes(pack.documentName) || !pack.visible) continue;
        const fields = pack.documentName === "Actor"
            ? ["flags.tagger.tags", "prototypeToken.flags.tagger.tags"] : ["flags.tagger.tags"];
        let index;
        try {
            index = suggestions ? await pack.getIndex({ fields }) : await pack.getIndex();
        } catch (error) {
            partial = true;
            console.warn(`${MODULE_ID} | Could not search compendium ${pack.collection}`, error);
            continue;
        }
        for (const doc of index.values()) {
            if (doc.name) add(doc, pack.getUuid(doc._id));
        }
    }
    return { search: new NameSearch(entries, { normalize: normalizeTableName, getTags: suggestions ? entry => entry.tags : undefined }), partial };
}

async function searchDocument(uuid, status) {
    try {
        return await fromUuid(uuid);
    } catch {
        status.partial = true;
        return null;
    }
}

async function documentCandidates(ref, indexes, suggestions, status) {
    const parsed = foundry.utils.parseUuid(ref.uuid);
    const type = parsed?.type ?? foundry.utils.parseUuid(ref.stored)?.type;
    const target = await searchDocument(ref.uuid, status);
    if (target) return target.visible === false ? [] : [candidate(target)];
    const stored = ref.stored && ref.stored !== ref.uuid ? await searchDocument(ref.stored, status) : null;
    const backup = stored && stored.visible !== false && (!type || stored.documentName === type)
        ? stored : (ref.page ? (await searchDocument(ref.page, status))?.parent : null);
    const validBackup = backup && backup.visible !== false && (!type || backup.documentName === type);
    if (validBackup && (!ref.name || normalizeTableName(ref.name) === normalizeTableName(backup.name))) {
        return [candidate(backup)];
    }
    // An embedded document belongs to a particular parent. Never substitute a top-level namesake.
    if (parsed?.embedded?.length || !parsed?.id || (type && !CONST.COMPENDIUM_DOCUMENT_TYPES.includes(type))) return [];
    if (!ref.name) return [];
    if (!indexes.has(type)) indexes.set(type, indexType(type, suggestions));
    const { search, partial } = await indexes.get(type);
    status.partial ||= partial;
    const options = search.search(ref.name, { suggestions });
    if (suggestions && validBackup && !options.some(entry => entry.uuid === backup.uuid)) {
        return [...options, candidate(backup)];
    }
    return options;
}

async function resultCandidates(ref, indexes, table, manual = false) {
    const status = { partial: false };
    const options = (await documentCandidates(ref, indexes, manual, status)).filter(entry => entry.uuid !== table.uuid);
    if (!ref.page) return { options, partial: status.partial };
    // Bulk repair leaves ambiguous journals for the operator. The row picker can show their matching pages.
    if (!manual && (options.length !== 1 || status.partial)) return { options: [], partial: status.partial };
    const oldPage = await searchDocument(ref.page, status);
    const pages = [];
    for (const option of options) {
        const journal = await searchDocument(option.uuid, status);
        if (journal?.documentName !== "JournalEntry" || journal.visible === false) continue;
        const entries = oldPage?.parent?.uuid === journal.uuid && oldPage.visible !== false ? [candidate(oldPage)]
            : new NameSearch(Array.from(journal.pages.values()).filter(page => page.visible !== false), {
                normalize: normalizeTableName, getTags: manual ? NameSearch.getTaggerTags : undefined,
            })
                .search(ref.pageName, { suggestions: manual });
        for (const page of entries) pages.push({ ...candidate(page), parentUuid: journal.uuid, parentName: journal.name });
    }
    return { options: pages, partial: status.partial };
}

/** Recheck the target and the original row after the search or an open selection dialog. */
async function resultUpdate(table, id, ref, option) {
    const doc = await fromUuid(option.uuid);
    if (!doc || doc.name !== option.name || doc.visible === false) return null;
    if (ref.page && (doc.documentName !== "JournalEntryPage" || doc.parent?.uuid !== option.parentUuid)) return null;
    const uuid = ref.page ? doc.parent.uuid : doc.uuid;
    if (uuid === table.uuid || await isLinked(ref)) return null;
    const row = table.results.get(id);
    if (!row || JSON.stringify(resultReference(row)) !== JSON.stringify(ref) || !canRelink(table)) return null;
    const update = {
        _id: id,
        [flagPath(FLAGS.GENERIC_RESULT_UUID)]: uuid,
        [flagPath(FLAGS.GENERIC_RESULT_ORIGINAL_NAME)]: ref.page ? doc.parent.name : doc.name,
    };
    if (!["text", 0, "0"].includes(row.type)) {
        update.name = doc.name;
        update.documentUuid = uuid;
    }
    if (ref.page) update[flagPath(FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID)] = doc.uuid;
    return update;
}

/** Search just the clicked row. A picker must explicitly return one of the offered UUIDs to save. */
export async function relinkResult(table, id, choose) {
    const row = table.results.get(id);
    const ref = row && resultReference(row);
    if (!canRelink(table) || !ref || await isLinked(ref)) return "Changed";
    const { options, partial } = await resultCandidates(ref, new Map(), table, true);
    if (!options.length) return partial ? "PartialNoCandidates" : "NoCandidates";
    const selected = await choose(options, ref.pageName || ref.name, partial);
    if (!selected) return "Cancelled";
    const option = options.find(entry => entry.uuid === selected);
    if (!option || busy.has(table)) return "Changed";
    busy.add(table);
    try {
        const update = await resultUpdate(table, id, ref, option);
        if (!update) return "Changed";
        const [updated] = await table.updateEmbeddedDocuments("TableResult", [update]);
        return updated && await resultLinkStatus(updated) ? "Repaired" : "Changed";
    } finally {
        busy.delete(table);
    }
}

/** Repair only the supplied tables. Recheck each row after asynchronous searches and before updating. */
export async function relinkTables(tables) {
    const indexes = new Map();
    const report = { repaired: 0, missing: 0, skipped: 0, failed: 0, partial: false };
    for (const table of tables) {
        if (!canRelink(table) || busy.has(table)) {
            report.skipped++;
            continue;
        }
        busy.add(table);
        let failure;
        try {
            const pending = [];
            for (const row of table.results.values()) {
                try {
                    const ref = resultReference(row);
                    if (!ref || await isLinked(ref)) continue;
                    const { options, partial } = await resultCandidates(ref, indexes, table);
                    report.partial ||= partial;
                    if (!partial && options.length === 1) pending.push({ id: row.id, ref, option: options[0] });
                    else report.missing++;
                } catch (error) {
                    failure ??= error;
                }
            }
            const updates = [];
            for (const { id, ref, option } of pending) {
                const update = await resultUpdate(table, id, ref, option);
                if (update) updates.push(update);
                else report.missing++;
            }
            if (updates.length) {
                if (!canRelink(table)) {
                    report.skipped++;
                    continue;
                }
                const updated = await table.updateEmbeddedDocuments("TableResult", updates);
                for (const row of updated) {
                    if (await resultLinkStatus(row)) report.repaired++;
                    else report.missing++;
                }
            }
        } catch (error) {
            failure = error;
        } finally {
            busy.delete(table);
            if (failure) {
                report.failed++;
                console.error(`${MODULE_ID} | Could not repair every link in ${table.uuid}`, failure);
            }
        }
    }
    return report;
}
