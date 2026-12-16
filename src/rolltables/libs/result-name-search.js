import Fuse from "fuse.js";
import fuzzysort from "fuzzysort";

/** Normalize names for matching while retaining signed bonuses, decimals and fractional ratings. */
export function normalizeResultName(name) {
    const text = (name ?? "").trim().normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
        .replace(/^brt-(?:better|loot)\s*\|\s*/u, "").replace(/−/gu, "-").replace(/⁄/gu, "/");
    const words = text.match(/(?:[\p{L}\p{N}+-]|(?<=\d)[.,/](?=\d))+/gu);
    return words?.join(" ") ?? "";
}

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

/** Reuse the exact-name index across a folder. Build the fuzzy index only if a user asks for suggestions. */
export class ResultNameSearch {
    #entries = [];
    #exact = new Map();
    #fuse;

    constructor(documents) {
        for (const document of documents) {
            const key = normalizeResultName(document.name);
            if (!key) continue;
            this.#entries.push({ document, key, ...terms(key) });
            if (!this.#exact.has(key)) this.#exact.set(key, []);
            this.#exact.get(key).push(document);
        }
    }

    /** Automatic repair receives exact names only. A row picker receives ranked alternatives. */
    search(name, { suggestions = false } = {}) {
        const key = normalizeResultName(name);
        if (!key) return [];
        if (!suggestions || key.length < 2) return this.#exact.get(key) ?? [];

        const query = { key, ...terms(key) };
        // Use the two Quick Insert search engines for spelling mistakes and abbreviated names.
        this.#fuse ??= new Fuse(this.#entries, { keys: ["key"], threshold: 0.3, includeScore: true });
        const fuzzy = new Map(this.#fuse.search(key).map(({ item, score }) => [item, score]));
        for (const hit of fuzzysort.go(key, this.#entries, { key: "key", threshold: 0.5, limit: 0 })) {
            fuzzy.set(hit.obj, Math.min(fuzzy.get(hit.obj) ?? 1, 1 - hit.score));
        }

        const ranked = [];
        for (const entry of this.#entries) {
            const rank = wordRank(query, entry);
            if (!Number.isFinite(rank) && !fuzzy.has(entry)) continue;
            ranked.push({
                entry,
                rank: Math.min(rank, 5),
                differentNumbers: entry.numbers !== query.numbers,
                fuzzyScore: fuzzy.get(entry) ?? 1,
                lengthDifference: Math.abs(entry.key.length - key.length),
            });
        }
        ranked.sort((a, b) => Number(a.differentNumbers) - Number(b.differentNumbers)
            || a.rank - b.rank || a.fuzzyScore - b.fuzzyScore || a.lengthDifference - b.lengthDifference
            || a.entry.key.localeCompare(b.entry.key) || a.entry.document.uuid.localeCompare(b.entry.document.uuid));
        return ranked.map(match => match.entry.document);
    }
}
