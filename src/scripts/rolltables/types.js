/**
 * Structural contracts for the Foundry documents and BRT data exchanged by macros.
 * These describe the public fields used here and allow integrations to pass their system's document subclasses.
 * @module
 */

/** A Foundry world, embedded document or compendium UUID. @typedef {string} UUID */
/** Identity shared by Foundry documents. @typedef {{readonly uuid: UUID, readonly name: string | null, readonly id: string | null}} DocumentReference */
/** A roll table with its dice expression and replacement policy. @typedef {DocumentReference & {formula: string, replacement: boolean}} RollTable */
/** A result row or its serialized data as returned by Roll+. @typedef {{range?: number[], documentUuid?: UUID | null, text?: string, name?: string, quantity?: number, flags?: object}} TableResult */
/** Foundry dice expression and its numeric total. @typedef {{formula: string, total: number}} Roll */
/** The roll and rows from drawing on a table, with currency formulas collected by Roll+. @typedef {{roll: Roll | null, results: TableResult[], rowCurrencies?: Array<{unit: string, formula: string}>, nestedCurrencies?: string[]}} RollTableDraw */
/** A world or synthetic actor. @typedef {DocumentReference & {readonly items: Iterable<Item>}} Actor */
/** An inventory or compendium item. @typedef {DocumentReference & {type: string, system: object}} Item */
/** Serialized data used to create an item. @typedef {{name?: string, type?: string, system?: object, flags?: object, img?: string | null}} ItemData */
/** A scene's embedded token document. @typedef {DocumentReference & {readonly actor: Actor | null}} TokenDocument */
/** A token displayed on the canvas. @typedef {{readonly document: TokenDocument, readonly actor: Actor | null}} Token */
/** A Foundry folder. @typedef {DocumentReference & {readonly contents: Iterable<DocumentReference>}} Folder */
/**
 * A collection of packed documents.
 * @typedef {object} CompendiumCollection
 * @property {string} collection Fully qualified pack identifier.
 * @property {() => Promise<DocumentReference[]>} getDocuments Load the documents in the pack.
 */
/** A chat document. @typedef {DocumentReference & {content: string}} ChatMessage */
/**
 * Query operations used by legacy sheet listeners.
 * @typedef {object} JQueryTraversal
 * @property {(selector: string) => JQuery} find Find matching descendants in the rendered sheet.
 */
/** Indexed elements and selector traversal on legacy sheets. @typedef {ArrayLike<HTMLElement> & JQueryTraversal} JQuery */
/** Options supplied to Foundry text enrichers. @typedef {{secrets?: boolean, rolls?: boolean, documents?: boolean, relativeTo?: DocumentReference}} EnrichmentOptions */

/**
 * Options accepted by Roll+ for one or more table draws.
 * @typedef {object} RollOptions
 * @property {Roll|string} [roll] Evaluated roll or formula.
 * @property {boolean} [recursive] Draw nested tables.
 * @property {boolean} [displayChat] Post the results to chat.
 * @property {"roll"|"publicroll"|"gmroll"|"blindroll"|"selfroll"} [rollMode] Chat visibility.
 * @property {number|string} [rollsAmount] Number of draws or a dice expression.
 * @property {number|string} [dc] Harvest check total.
 * @property {string} [skill] Harvest skill identifier or comma-separated identifiers.
 * @property {boolean} [distinct] Draw each result at most once.
 * @property {boolean} [distinctKeepRolling] Continue drawing after exhausting distinct results.
 * @property {boolean} [usePercentage] Use percentage ranges.
 * @property {boolean} [stackResultsWithBRTLogic] Combine matching rows and record their quantity.
 * @property {"none"|"better"|"loot"|"harvest"|"story"} [rollAsTableType] Override the configured table type.
 * @property {boolean} [rollAsTableTypeAllTheTables] Apply that override to nested tables.
 * @property {boolean} [resetTable] Reset drawn results before rolling.
 * @property {boolean} [normalizeTable] Normalize ranges before rolling.
 * @property {Array<{path: string, operator?: string, value?: *}>} [itemFilters] Declarative filters applied to the resolved items, combined with AND. `path` is any item data property path, so the same option works for every system. Supported operators: `eq` (default), `neq`, `lt`, `lte`, `gt`, `gte`, `in`, `nin`, `includes`, `exists`.
 */
export {};
