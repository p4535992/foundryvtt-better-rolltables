import { moduleSocket } from "../scripts/socket/module-socket.js";
import { CONSTANTS } from "./constants/constants.js";
import { BetterRollTable } from "./core/brt-table.js";

const action = "drawObserverRow";
const pending = new Map();

function drawAuthority(table) {
    if (game.users.activeGM) return game.users.activeGM;
    const owners = game.users.filter(user => user.active && table.testUserPermission(user, "OWNER"));
    const firstId = owners.map(user => user.id).sort()[0];
    return owners.find(user => user.id === firstId);
}

function mayDraw(user, { tableId }) {
    if (typeof tableId !== "string") return false;
    const table = game.tables.get(tableId);
    return !!table && !table.replacement && !table.pack && table.testUserPermission(user, "OBSERVER")
        && table.isOwner && drawAuthority(table)?.id === game.user.id;
}

/** Choose and consume a single row on the authority, without accepting row IDs or document updates from the caller. */
async function consumeRow(request, user) {
    if (!mayDraw(user, request)) throw new Error(game.i18n.localize("DOCUMENT.UpdateDenied"));
    const table = game.tables.get(request.tableId);
    if (!table.results.some(row => !row.drawn)) return { roll: null, ids: [] };
    const type = table.getFlag(CONSTANTS.MODULE_ID, CONSTANTS.FLAGS.TABLE_TYPE_KEY) ?? table.sheet?.constructor.brtTableType;
    const roller = new BetterRollTable(table, {
        resetTable: false, normalizeTable: false, recursive: false, rollAsTableType: type,
        dc: Number.isFinite(request.dc) ? request.dc : undefined,
        skill: typeof request.skill === "string" ? request.skill : undefined,
    });
    await roller.initialize();
    const { roll, results } = await roller.roll({ recursive: false, allowTableUpdates: false });
    if (!mayDraw(user, request)) throw new Error(game.i18n.localize("DOCUMENT.UpdateDenied"));
    if (!results.length) {
        return { roll: roller.options.usePercentage && roll ? JSON.parse(JSON.stringify(roll)) : null, ids: [] };
    }
    if (results.some(row => table.results.get(row.id)?.drawn !== false)) {
        return { roll: null, ids: [] };
    }
    const ids = results.map(row => row.id);
    await table.updateEmbeddedDocuments("TableResult", ids.map(_id => ({ _id, drawn: true })));
    return { roll: JSON.parse(JSON.stringify(roll)), ids };
}

/** Serialize simultaneous observer requests for the same shared deck on one elected client. */
export function registerObserverDraw() {
    moduleSocket.register(action, async (request, { user }) => {
        const id = request.tableId;
        const task = (pending.get(id) ?? Promise.resolve()).catch(() => {}).then(() => consumeRow(request, user));
        pending.set(id, task);
        try {
            return await task;
        } finally {
            if (pending.get(id) === task) pending.delete(id);
        }
    }, { authorize: mayDraw });
}

/** With no connected owner, roll against the available rows without changing the shared deck. */
export async function drawObserverRow(roller, roll, depth) {
    const table = roller.table;
    if (!table.testUserPermission(game.user, "OBSERVER")) throw new Error(game.i18n.localize("DOCUMENT.UpdateDenied"));
    const authority = drawAuthority(table);
    if (!authority) {
        if (!roller.previewDrawn) {
            roller.previewDrawn = new Set();
            ui.notifications.info(game.i18n.format(`${CONSTANTS.MODULE_ID}.label.observerDrawPreview`, { table: table.name }));
        }
        const draw = await roller.roll({ roll, recursive: false, _depth: depth, allowTableUpdates: false });
        for (const row of draw.results) roller.previewDrawn.add(row.id);
        return draw;
    }
    const result = await moduleSocket.executeAsUser(action, authority.id, {
        tableId: table.id, dc: roller.options.dc ?? null, skill: roller.options.skill ?? null,
    });
    return {
        roll: result.roll ? Roll.fromData(result.roll) : null,
        results: result.ids.map(id => table.results.get(id)).filter(Boolean),
    };
}
