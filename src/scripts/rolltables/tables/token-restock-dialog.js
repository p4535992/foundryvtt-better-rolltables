import { CONSTANTS } from "../constants/constants.js";
import { populateSceneTokens } from "./token-rewards.js";

const key = name => `${CONSTANTS.MODULE_ID}.TokenRewards.${name}`;
const label = name => game.i18n.localize(key(name));

function checkbox(content, name, title, checked) {
    const field = document.createElement("label");
    field.className = "checkbox";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = name;
    input.defaultChecked = checked;
    field.append(input, label(title));
    content.append(field);
}

function groupSelection(tokens) {
    const groups = new Map();
    for (const [index, token] of tokens.entries()) {
        const actor = token.actorLink ? token.actor : null;
        const id = actor?.uuid ?? token.uuid;
        if (!groups.has(id)) groups.set(id, { actor, tokens: [], index: groups.size });
        groups.get(id).tokens.push({ id: token.id, uuid: token.uuid, name: token.name, actorId: token.actorId, actorLink: token.actorLink, index });
    }
    return [...groups.values()];
}

function appendGroup(list, group, pileTypes) {
    const row = document.createElement("li");
    const heading = document.createElement("strong");
    const first = group.tokens[0];
    if (group.actor) {
        heading.textContent = game.i18n.format(key("ActorGroup"), { actor: group.actor.name, count: group.tokens.length });
        row.append(heading);
        checkbox(row, `unlink${group.index}`, "UnlinkChoice", true);
    } else {
        heading.textContent = first.name;
        row.append(heading, label(first.actorId ? "LocalInventory" : "TargetChanged"));
    }
    for (const token of group.tokens) {
        const member = document.createElement("div");
        member.className = "brt-restock-member";
        member.setAttribute("role", "group");
        member.setAttribute("aria-label", token.name);
        if (group.actor) {
            const name = document.createElement("span");
            name.textContent = token.name;
            member.append(name);
        }
        if (pileTypes.size) {
            checkbox(member, `convert${token.index}`, "Convert", false);
            const select = selectField(member, `pileType${token.index}`, "PileType", pileTypes);
            select.disabled = true;
        }
        row.append(member);
    }
    list.append(row);
}

function selectField(content, name, title, choices) {
    const field = document.createElement("label");
    field.className = "form-group";
    const select = document.createElement("select");
    select.name = name;
    select.required = true;
    for (const [value, text] of choices) select.add(new Option(text, value));
    field.append(label(title), select);
    content.append(field);
    return select;
}

// Item Piles' own configuration lists its default types followed by registered extensions.
function availablePileTypes() {
    const registry = game.itempiles?.CONSTANTS;
    const types = [...(registry?.DEFAULT_PILE_TYPES ?? []), ...Object.keys(registry?.CUSTOM_PILE_TYPES ?? {})];
    return new Map(types.map(type => [type, game.i18n.localize(`ITEM-PILES.Types.${type}`)]));
}

/** Open the shared token restock form on the selection captured when the GM invoked it. */
export async function promptTokenRestock(table, targets, options = {}, pile = null) {
    if (!game.user.isGM) return;
    const documents = [...(targets ?? canvas.tokens?.controlled ?? [])].map(token => token.document ?? token);
    const tokens = [...new Map(documents.map(token => [token.uuid, token])).values()];
    if (!tokens.length) return ui.notifications.warn(label("Select"));
    const groups = groupSelection(tokens);
    const pileTypes = availablePileTypes();
    const tables = new Map();
    if (!table) {
        const configured = game.itempiles.API.getActorFlagData(pile)?.tablesForPopulate ?? [];
        const entries = (Array.isArray(configured) ? configured : [configured]).filter(entry => entry?.uuid);
        const resolved = await Promise.allSettled(entries.map(async entry => fromUuid(entry.uuid, { strict: false })));
        for (const result of resolved) {
            const doc = result.status === "fulfilled" ? result.value : null;
            if (doc?.documentName === "RollTable" && doc.testUserPermission(game.user, "OBSERVER")) tables.set(doc.uuid, doc);
        }
        for (const doc of game.tables.values()) {
            if (doc.testUserPermission(game.user, "OBSERVER")) tables.set(doc.uuid, doc);
        }
        if (!tables.size) return ui.notifications.warn(label("NoTables"));
    }
    const content = document.createElement("div");
    const selection = document.createElement("fieldset");
    const summary = document.createElement("legend");
    summary.textContent = game.i18n.format(key("Selection"), { count: tokens.length, linked: tokens.filter(token => token.actorLink).length });
    const list = document.createElement("ul");
    list.className = "brt-restock-targets";
    for (const group of groups) appendGroup(list, group, pileTypes);
    selection.append(summary, list);
    if (groups.some(group => group.actor)) {
        const hint = document.createElement("p");
        hint.className = "hint";
        hint.textContent = label("UnlinkHint");
        selection.append(hint);
    }
    if (pileTypes.size) {
        const hint = document.createElement("p");
        hint.className = "hint";
        hint.textContent = label("ConvertHint");
        selection.append(hint);
    }
    content.append(selection);
    if (!table) selectField(content, "tableUuid", "Table", Array.from(tables, ([uuid, doc]) => [uuid, doc.name]));
    selectField(content, "stockMode", "StockMode", [["add", label("Add")], ["topUp", label("TopUp")]]);
    checkbox(content, "includeCurrency", "IncludeCurrency", false);
    const choice = await foundry.applications.api.DialogV2.input({
        window: { title: table ? `${label("Action")} · ${table.name}` : label("Action") },
        content, modal: true, rejectClose: false, ok: { label: key("Action") },
        render: (_event, dialog) => {
            for (const row of dialog.element.querySelectorAll(".brt-restock-targets > li")) {
                const unlink = row.querySelector('input[name^="unlink"]');
                const members = row.querySelectorAll(".brt-restock-member");
                const sync = () => members.forEach((member, index) => {
                    const convert = member.querySelector('input[name^="convert"]');
                    if (!convert) return;
                    const followsFirst = index > 0 && unlink && !unlink.checked;
                    convert.disabled = !!followsFirst;
                    member.querySelector("select").disabled = !!followsFirst || !convert.checked;
                });
                row.addEventListener("change", sync);
                sync();
            }
        },
    });
    if (!choice || !["add", "topUp"].includes(choice.stockMode)) return;
    const worldActors = new Map();
    const conversions = new Map();
    for (const group of groups) {
        const unlink = choice[`unlink${group.index}`];
        if (group.actor && typeof unlink !== "boolean") return;
        for (const token of group.tokens) {
            if (group.actor && !unlink) worldActors.set(token.uuid, group.actor.uuid);
            const source = group.actor && !unlink ? group.tokens[0] : token;
            if (choice[`convert${source.index}`] !== true) continue;
            const pileType = choice[`pileType${source.index}`];
            if (!pileTypes.has(pileType)) return;
            conversions.set(token.uuid, pileType);
        }
    }
    return populateSceneTokens(table ?? tables.get(choice.tableUuid), groups.flatMap(group => group.tokens), options, true, {
        topUp: choice.stockMode === "topUp", includeCurrency: choice.includeCurrency === true, worldActors, conversions,
    });
}

/** Resolve the dragged table before presenting the same confirmation used by the sheet. */
async function promptDroppedTable(data, token) {
    const table = await foundry.utils.fromUuid(data.uuid, { strict: false });
    if (canvas.scene?.tokens.get(token.id) !== token || !token.actor) return ui.notifications.warn(label("TargetChanged"));
    if (table?.documentName !== "RollTable" || !table.testUserPermission(game.user, "OBSERVER")) {
        return ui.notifications.warn(label("DropFailed"));
    }
    return promptTokenRestock(table, [token]);
}

/** Register the canvas drop and the restock action in Item Piles windows. */
export function registerItemPilesRestock() {
    Hooks.on("dropCanvasData", (board, data) => {
        if (!game.user.isGM || data?.type !== "RollTable" || !data.uuid ||
            !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
        // The token layer's children are in drawing order. Test each token's actual canvas hit area.
        const target = board.tokens?.placeables.findLast(token => token.visible && token.renderable &&
            token.hitArea?.contains(data.x - token.x, data.y - token.y));
        if (!target?.actor) return;
        promptDroppedTable(data, target.document).catch(error => {
            console.error(`${CONSTANTS.MODULE_ID} | Could not restock from the dropped RollTable`, error);
            ui.notifications.error(label("DropFailed"));
        });
        // Foundry checks the hook result synchronously, including for compendium drops.
        return false;
    });
    for (const appName of ["MerchantApp", "ItemPileInventoryApp", "VaultApp"]) {
        Hooks.on(`get${appName}HeaderButtons`, (app, buttons) => {
            if (game.user.isGM) buttons.unshift({
                class: "brt-restock-tokens", icon: "fa-solid fa-box-open", label: key("Action"),
                onclick: () => promptTokenRestock(null, null, {}, app.merchant ?? app.actor),
            });
        });
    }
}
