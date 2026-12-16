import Fuse from "./fuse.js";
import fuzzysort from "./fuzzysort.js";

function terms(key) {
    const words = key.split(" ");
    const numberPattern = /[+-]?\d+(?:[.,/]\d+)*/gu;
    const numbers = key.match(numberPattern) ?? [];
    return {
        words,
        sortedWords: [...words].sort().join(" "),
        numbers: numbers.join(" "),
        base: key.replace(numberPattern, " ").replace(/\s+/gu, " ").trim(),
    };
}

// Foundry-style word prefixes and Spotlight-style unordered words and substrings.
function wordRank(query, entry) {
    if (entry.key === query.key) return 0;
    if (entry.sortedWords === query.sortedWords) return 1;
    if (query.words.every(word => entry.words.includes(word))) return 2;
    if (query.base && entry.base === query.base && entry.numbers !== query.numbers) return 2;
    if (query.words.every(word => entry.words.some(other => other.startsWith(word)))) return 3;
    if (query.words.every(word => entry.key.includes(word))) return 4;
    return Infinity;
}

/**
 * Search an iterable of strings or records and return the original entries.
 * The index is a snapshot. Construct a new index when the source names or tags change.
 * @template T
 */
export class NameSearch {
    #entries = [];
    #exact = new Map();
    #fuse;
    #normalize;

    /**
     * @param {Iterable<T>} records
     * @param {object} [options]
     * @param {(record: T) => string} [options.getName] Defaults to the string itself or its name field.
     * @param {(record: T) => Iterable<string>} [options.getTags] Additional labels for suggestions only.
     * @param {(record: T) => string} [options.getId] Breaks ties between names. Defaults to UUID or source order.
     * @param {(name: string) => string} [options.normalize] Applied to both indexed text and queries.
     */
    constructor(records, {
        getName = record => typeof record === "string" ? record : record?.name,
        getTags, getId = record => record?.uuid ?? "", normalize = NameSearch.normalize,
    } = {}) {
        this.#normalize = normalize;
        for (const record of records) {
            const name = getName(record);
            if (!name) continue;
            const key = normalize(name);
            if (!key) continue;
            const tags = getTags ? Array.from(getTags(record), tag => normalize(tag)).filter(Boolean) : [];
            this.#entries.push({ record, id: getId(record), key, tags, ...terms(key) });
            if (!this.#exact.has(key)) this.#exact.set(key, []);
            this.#exact.get(key).push(record);
        }
    }

    /**
     * Fold case, accents and punctuation, retaining signed bonuses, decimals and fractional ratings.
     * @param {string} name
     * @returns {string}
     */
    static normalize(name) {
        const text = (name ?? "").trim().normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
            .replace(/−/gu, "-").replace(/⁄/gu, "/");
        const words = text.match(/(?:[\p{L}\p{N}+-]|(?<=\d)[.,/](?=\d))+/gu);
        return words?.join(" ") ?? "";
    }

    /**
     * Optional getTags callback for Foundry documents, compendium index entries and placeables.
     * Reads Tagger's stored data, including an Actor's prototype token.
     * @param {object} record
     * @returns {string[]}
     */
    static getTaggerTags(record) {
        const doc = record?.document ?? record;
        const tags = new Set();
        for (const value of [doc?.flags?.tagger?.tags, doc?.prototypeToken?.flags?.tagger?.tags]) {
            const list = typeof value === "string" ? value.split(",") : value;
            if (!Array.isArray(list)) continue;
            for (const tag of list) {
                if (typeof tag === "string" && tag.trim()) tags.add(tag.trim());
            }
        }
        return [...tags];
    }

    /**
     * Return exact normalized names by default. Suggestions also search words, approximate names and optional tags.
     * @param {string} name
     * @param {{suggestions?: boolean}} [options]
     * @returns {T[]}
     */
    search(name, { suggestions = false } = {}) {
        const key = this.#normalize(name);
        if (!key) return [];
        if (!suggestions) return [...(this.#exact.get(key) ?? [])];
        if (key.length < 2) {
            const tagged = this.#entries.filter(entry => entry.key !== key && entry.tags.includes(key));
            return [...(this.#exact.get(key) ?? []), ...tagged.map(entry => entry.record)];
        }

        const query = { key, ...terms(key) };
        // Token Variant Art also uses location-independent Fuse matches for names and tags.
        this.#fuse ??= new Fuse(this.#entries, {
            keys: ["key", "tags"], threshold: 0.3, includeScore: true, includeMatches: true, ignoreLocation: true,
        });
        const fuzzy = new Map();
        const tagScores = new Map();
        for (const { item, score, matches } of this.#fuse.search(key)) {
            const scores = matches.some(match => match.key === "key") ? fuzzy : tagScores;
            scores.set(item, score);
        }
        for (const hit of fuzzysort.go(key, this.#entries, { key: "key", threshold: 0.5, limit: 0 })) {
            fuzzy.set(hit.obj, Math.min(fuzzy.get(hit.obj) ?? 1, 1 - hit.score));
        }

        const ranked = [];
        for (const entry of this.#entries) {
            const rank = wordRank(query, entry);
            const tagOnly = !Number.isFinite(rank) && !fuzzy.has(entry);
            if (tagOnly && !tagScores.has(entry)) continue;
            ranked.push({
                entry,
                tagOnly,
                rank: Math.min(rank, 5),
                differentNumbers: entry.numbers !== query.numbers,
                fuzzyScore: fuzzy.get(entry) ?? tagScores.get(entry) ?? 1,
                lengthDifference: Math.abs(entry.key.length - key.length),
            });
        }
        ranked.sort((a, b) => Number(a.tagOnly) - Number(b.tagOnly) || Number(a.differentNumbers) - Number(b.differentNumbers)
            || a.rank - b.rank || a.fuzzyScore - b.fuzzyScore || a.lengthDifference - b.lengthDifference
            || a.entry.key.localeCompare(b.entry.key) || a.entry.id.localeCompare(b.entry.id));
        return ranked.map(match => match.entry.record);
    }
}

export default NameSearch;
