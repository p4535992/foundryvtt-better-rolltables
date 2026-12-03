import { registerWrapper } from "../scripts/wrappers.js";

// A BRT operation that already handles the results can still request the underlying Foundry draw.
export const NATIVE_TABLE_DRAW = Symbol("nativeTableDraw");

const messageModes = new Map([
    ["public", "publicroll"],
    ["gm", "gmroll"],
    ["blind", "blindroll"],
    ["self", "selfroll"],
]);
const rollModes = new Set(messageModes.values());

/** Resolve Foundry's default visibility before converting a draw to a Roll+ chat card. */
function getDrawMode(options) {
    let mode = options.rollMode ?? options.messageMode;
    if (!mode || mode === "roll") {
        mode = game.settings.get("core", game.release?.generation >= 14 ? "messageMode" : "rollMode");
    }
    return messageModes.get(mode) ?? mode;
}

/** Install the world's opt-in Roll+ integration on the configured RollTable document class. */
export function registerDefaultRollPlus(betterTables) {
    const target = "CONFIG.RollTable.documentClass.prototype";

    async function draw(table, options, number, rollMode) {
        const { roll, results } = await betterTables.executeRollPlus(
            table,
            { ...options, rollMode, displayChat: options.displayChat ?? true, resetTable: false },
            { number, skipEmptyChat: true },
        );
        return { roll, results };
    }

    registerWrapper(`${target}.draw`, function (wrapped, ...args) {
        const [options = {}] = args;
        if (options[NATIVE_TABLE_DRAW] || options.results?.length) return wrapped(...args);
        const mode = getDrawMode(options);
        if (!rollModes.has(mode)) return wrapped(...args);
        return draw(this, options, null, mode);
    }, "MIXED");

    registerWrapper(`${target}.drawMany`, function (wrapped, ...args) {
        const [quantity, options = {}] = args;
        const number = typeof quantity === "string" ? Number(quantity) : quantity;
        if (options[NATIVE_TABLE_DRAW] || !Number.isSafeInteger(number) || number < 1) return wrapped(...args);
        const mode = getDrawMode(options);
        if (!rollModes.has(mode)) return wrapped(...args);
        return draw(this, options, number, mode);
    }, "MIXED");
}
