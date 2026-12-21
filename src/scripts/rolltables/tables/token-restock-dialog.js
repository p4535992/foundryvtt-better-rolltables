/** @import { Token, TokenDocument, UUID } from "../types.js" */

import { CONSTANTS } from "../constants/constants.js";
import { populateSceneTokens, preserveLocalPopulationTables } from "./token-rewards.js";
import { describeTokenInventoryLinks, isInventoryTable, rememberRestockTable, restockTableChoices } from "./token-restock-tables.js";
import { COMMON_TABLE, mountGroupTablePickers, mountRestockPicker } from "./token-restock-picker.js";

const key = name => `${CONSTANTS.MODULE_ID}.TokenRewards.${name}`;
const label = name => game.i18n.localize(key(name));

async function readableTable(uuid) {
    const table = typeof uuid === "string" && uuid ? await foundry.utils.fromUuid(uuid, { strict: false }).catch(() => null) : null;
    if (table?.documentName === "RollTable" && table.testUserPermission(game.user, "OBSERVER")) return table;
    ui.notifications.warn(label("DropFailed"));
    return null;
}

function checkbox(content, name, title, checked) {
    const field = document.createElement("label");
    field.className = "checkbox";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = name;
    input.defaultChecked = checked;
    const caption = document.createElement("span");
    caption.textContent = label(title);
    field.append(input, caption);
    content.append(field);
}

function groupSelection(tokens) {
    const groups = new Map();
    for (const [index, token] of tokens.entries()) {
        const actor = token.actorLink ? token.actor : null;
        const id = actor?.uuid ?? token.uuid;
        if (!groups.has(id)) groups.set(id, { actor, directActor: token.documentName === "Actor", tokens: [], index: groups.size });
        groups.get(id).tokens.push({ id: token.id, uuid: token.uuid, name: token.name, actorId: token.actorId, actorLink: token.actorLink, index });
    }
    return [...groups.values()];
}

function tableAssignmentGroups(tokens) {
    const actors = new Map();
    for (const token of tokens) {
        const id = token.actorId ?? token.uuid;
        if (!actors.has(id)) actors.set(id, []);
        actors.get(id).push(token);
    }
    return [...actors.values()].map((members, index) => {
        const first = members[0];
        const title = members.length === 1 ? first.name : `${first.baseActor?.name ?? first.actor?.name ?? first.name} (${members.length})`;
        return { tokens: members, field: `groupTable${index}`, title };
    });
}

function appendGroup(list, group, pileTypes, inventoryLinks) {
    const row = document.createElement("li");
    const heading = document.createElement("strong");
    const first = group.tokens[0];
    if (group.actor) {
        heading.textContent = game.i18n.format(key("ActorGroup"), { actor: group.actor.name, count: group.tokens.length });
        row.append(heading);
        checkbox(row, `unlink${group.index}`, "UnlinkChoice", true);
    } else {
        heading.textContent = first.name;
        row.append(heading);
        if (!group.directActor) row.append(label(first.actorId ? "LocalInventory" : "TargetChanged"));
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
        const { linked, unlinked } = inventoryLinks.get(token.uuid);
        if (linked || unlinked) {
            const notice = document.createElement("small");
            notice.className = "hint brt-inventory-link";
            notice.textContent = unlinked;
            if (linked !== unlinked) {
                notice.dataset.linked = linked;
                notice.dataset.unlinked = unlinked;
            }
            member.append(notice);
        }
        if (pileTypes.size) {
            const controls = document.createElement("div");
            controls.className = "brt-restock-conversion";
            checkbox(controls, `convert${token.index}`, "Convert", false);
            selectField(controls, `pileType${token.index}`, "PileType", pileTypes).disabled = true;
            member.append(controls);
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
    const actorInventory = tokens.length === 1 && tokens[0].documentName === "Actor" ? tokens[0] : null;
    const pileTypes = actorInventory ? new Map() : availablePileTypes();
    const merchant = tokens.every(token => game.itempiles.API.isItemPileMerchant?.(token));
    const choices = await restockTableChoices(tokens, pile, merchant);
    if (!table && !choices.groups.length) return ui.notifications.warn(label("NoTables"));
    const content = document.createElement("div");
    const selection = document.createElement("fieldset");
    const summary = document.createElement("legend");
    summary.textContent = actorInventory ? label("ActorInventory") : game.i18n.format(key("Selection"), { count: tokens.length, linked: tokens.filter(token => token.actorLink).length });
    const list = document.createElement("ul");
    list.className = "brt-restock-targets";
    const inventoryLinks = await describeTokenInventoryLinks(tokens);
    for (const group of groups) appendGroup(list, group, pileTypes, inventoryLinks);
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
    const picker = document.createElement("div");
    picker.className = "brt-restock-common brt-restock-picker";
    content.append(picker);
    const assignments = tableAssignmentGroups(tokens);
    if (assignments.length > 1) {
        checkbox(content, "byGroup", "TablesByGroup", false);
        const fields = document.createElement("fieldset");
        fields.className = "brt-restock-group-tables";
        fields.hidden = fields.disabled = true;
        fields.setAttribute("aria-label", label("TablesByGroup"));
        content.append(fields);
    }
    selectField(content, "stockMode", "StockMode", [
        ["add", label(merchant ? "NewStock" : "Add")], ["topUp", label(merchant ? "RestockAssortment" : "TopUp")],
    ]);
    if (merchant) {
        const hint = document.createElement("p");
        hint.className = "hint";
        hint.textContent = label("MerchantModes");
        content.append(hint);
    }
    const pileDrop = Boolean(pile && table);
    const isLoot = source => (source?.flags?.[CONSTANTS.MODULE_ID]?.[CONSTANTS.FLAGS.TABLE_TYPE_KEY]
        || source?.sheet?.constructor.brtTableType) === CONSTANTS.TABLE_TYPE_LOOT;
    checkbox(content, "includeCurrency", "IncludeCurrency", pileDrop && isLoot(table));
    const choice = await foundry.applications.api.DialogV2.input({
        window: { title: label("Action") },
        content, modal: true, rejectClose: false, ok: { label: key("Action") },
        render: (_event, dialog) => {
            mountRestockPicker(dialog.element.querySelector(".brt-restock-common"), choices, table, { name: "tableUuid", title: label("Table") });
            if (pileDrop) {
                const currency = dialog.element.querySelector('[name="includeCurrency"]');
                const selector = dialog.element.querySelector('[name="tableUuid"]');
                let userSetCurrency = false;
                currency.addEventListener("change", () => { userSetCurrency = true; });
                const syncCurrency = () => {
                    if (!userSetCurrency) currency.checked = isLoot(selector.value === table.uuid ? table : choices.tables.get(selector.value));
                };
                selector.addEventListener("change", syncCurrency);
                dialog.element.querySelector('.brt-restock-common input[type="search"]').addEventListener("input", syncCurrency);
            }
            const byGroup = dialog.element.querySelector('[name="byGroup"]');
            if (byGroup) mountGroupTablePickers(byGroup, dialog.element.querySelector(".brt-restock-group-tables"), assignments, choices, table);
            for (const row of dialog.element.querySelectorAll(".brt-restock-targets > li")) {
                const unlink = row.querySelector('input[name^="unlink"]');
                const members = Array.from(row.querySelectorAll(".brt-restock-member"), member => ({
                    member, controls: member.querySelector(".brt-restock-conversion"),
                    notice: member.querySelector(".brt-inventory-link[data-linked]"),
                }));
                const sync = () => members.forEach(({ member, controls, notice }, index) => {
                    if (notice) {
                        notice.textContent = unlink?.checked ? notice.dataset.unlinked : notice.dataset.linked;
                        notice.hidden = !notice.textContent;
                    }
                    if (!controls) return;
                    const shared = unlink && !unlink.checked;
                    if (index === 0 && unlink) {
                        // Keep the first token's settings when switching to the shared inventory.
                        if (shared && controls.parentElement !== row) row.insertBefore(controls, member);
                        if (!shared && controls.parentElement !== member) member.append(controls);
                        controls.querySelector(".checkbox span").textContent = shared
                            ? game.i18n.format(key("ConvertGroup"), { count: members.length }) : label("Convert");
                    }
                    controls.hidden = Boolean(shared && index > 0);
                    const convert = controls.querySelector("input");
                    convert.disabled = controls.hidden;
                    controls.querySelector("select").disabled = controls.hidden || !convert.checked;
                });
                row.addEventListener("change", sync);
                sync();
            }
        },
    });
    if (!choice || !["add", "topUp"].includes(choice.stockMode)) return;
    const worldActors = new Map(actorInventory ? [[actorInventory.uuid, actorInventory.uuid]] : []);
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
    if (!choice.tableUuid || (choice.tableUuid !== table?.uuid && !choices.tables.has(choice.tableUuid))) return;
    const tablesByToken = new Map();
    const categories = new Map();
    const selected = new Map();
    // Validate every distinct assignment before the first inventory is touched.
    for (const group of assignments) {
        const override = choice.byGroup === true ? choice[group.field] : COMMON_TABLE;
        const uuid = override === COMMON_TABLE ? choice.tableUuid : override;
        if (!uuid || (override !== COMMON_TABLE && uuid !== table?.uuid && !group.choices?.tables.has(uuid))) return;
        if (!selected.has(uuid)) {
            const doc = await foundry.utils.fromUuid(uuid, { strict: false }).catch(() => null);
            if (doc?.documentName !== "RollTable" || !doc.testUserPermission(game.user, "OBSERVER") ||
                (uuid !== table?.uuid && !isInventoryTable(doc))) return ui.notifications.warn(label("DropFailed"));
            selected.set(uuid, doc);
        }
        for (const token of group.tokens) {
            tablesByToken.set(token.uuid, selected.get(uuid));
            categories.set(token.uuid, choice.byGroup ? group.choices?.category : choices.category);
        }
    }
    const primary = selected.get(table?.uuid) ?? selected.values().next().value;
    const rollOptions = { ...options };
    if (primary.uuid !== table?.uuid) delete rollOptions.rollAsTableType;
    return populateSceneTokens(primary, groups.flatMap(group => group.tokens), rollOptions, {
        topUp: choice.stockMode === "topUp", includeCurrency: choice.includeCurrency === true, worldActors, conversions, tablesByToken,
        onRestocked: (token, source) => rememberRestockTable(token, game.itempiles.API.isItemPileMerchant?.(token), source.uuid, categories.get(token.uuid)),
    });
}

/**
 * Open the GM's restock dialog for scene tokens. Inventory updates require confirmation.
 * @param {object} [options] Targets and initial table for the dialog.
 * @param {Token|TokenDocument|ReadonlyArray<Token|TokenDocument>} [options.tokens] One or more tokens on the viewed scene. Defaults to the controlled tokens at invocation.
 * @param {UUID} [options.tableUuid] UUID of a readable world or compendium RollTable to preselect.
 * @returns {Promise<void>} Resolves after cancellation or completion of the confirmed restock.
 */
export async function openTokenRestock({ tokens, tableUuid } = {}) {
    if (!game.user.isGM) return;
    const targets = tokens ?? globalThis.canvas?.tokens?.controlled ?? [];
    const documents = (Array.isArray(targets) ? targets : [targets]).map(token => token?.document ?? token);
    let table;
    if (documents.length && tableUuid !== undefined) {
        table = await readableTable(tableUuid);
        if (!table) return;
    }
    if (documents.some(token => !token?.actor || globalThis.canvas?.scene?.tokens.get(token.id) !== token)) {
        ui.notifications.warn(label("TargetChanged"));
        return;
    }
    await promptTokenRestock(table, documents);
}

function reportDropError(error) {
    console.error(`${CONSTANTS.MODULE_ID} | Could not restock from the dropped RollTable`, error);
    ui.notifications.error(label("DropFailed"));
}

async function restockPileWindow(app, uuid) {
    const pile = app.merchant ?? app.actor;
    const tokenUuid = app.tokenUuid ?? pile?.token?.uuid;
    const table = await readableTable(uuid);
    if (!table) return;
    if (tokenUuid) {
        const token = fromUuidSync(tokenUuid, { strict: false });
        // Unlinking replaces the synthetic actor while the same pile window can remain open.
        if (!token?.actor || token.actorId !== pile?.id || canvas.scene?.tokens.get(token.id) !== token) {
            return ui.notifications.warn(label("TargetChanged"));
        }
        return promptTokenRestock(table, [token], {}, token.actor);
    }
    if (!pile || game.actors.get(pile.id) !== pile) return ui.notifications.warn(label("TargetChanged"));
    return promptTokenRestock(table, [pile], {}, pile);
}

/** Register the canvas drop and the restock action in Item Piles windows. */
export function registerItemPilesRestock() {
    Hooks.on("preUpdateToken", preserveLocalPopulationTables);
    Hooks.on("renderTokenHUD", (hud, html) => {
        const column = html.querySelector(".col.right");
        if (!game.user.isGM || !hud.document?.actor || !column || column.querySelector(".brt-restock-token")) return;
        const button = html.ownerDocument.createElement("button");
        button.type = "button";
        button.className = "control-icon brt-restock-token";
        button.setAttribute("aria-label", label("RestockFromToken"));
        button.setAttribute("data-tooltip", "");
        const icon = html.ownerDocument.createElement("i");
        icon.className = "fa-solid fa-box-open";
        icon.setAttribute("aria-hidden", "true");
        button.append(icon);
        button.addEventListener("click", async () => {
            button.disabled = true;
            try {
                await promptTokenRestock(null, [hud.document]);
            } catch (error) {
                console.error(`${CONSTANTS.MODULE_ID} | Could not open token restock`, error);
                ui.notifications.error(label("DropFailed"));
            } finally {
                button.disabled = false;
            }
        });
        column.append(button);
    });
    Hooks.on("dropCanvasData", (board, data) => {
        if (!game.user.isGM || data?.type !== "RollTable" || !data.uuid ||
            !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
        // The token layer's children are in drawing order. Test each token's actual canvas hit area.
        const target = board.tokens?.placeables.findLast(token => token.visible && token.renderable &&
            token.hitArea?.contains(data.x - token.x, data.y - token.y));
        if (!target?.actor) return;
        openTokenRestock({ tableUuid: data.uuid, tokens: target.document }).catch(reportDropError);
        // Foundry checks the hook result synchronously, including for compendium drops.
        return false;
    });
    const mounted = new WeakSet();
    for (const appName of ["MerchantApp", "ItemPileInventoryApp", "VaultApp"]) {
        Hooks.on(`render${appName}`, app => {
            // Item Piles mounts a Svelte shell. Foundry's render hook also passes a detached template.
            const panel = app.element?.[0] ?? app.element;
            if (!game.user.isGM || !panel || mounted.has(panel)) return;
            mounted.add(panel);
            panel.addEventListener("dragover", event => {
                if (event.dataTransfer?.types.includes("text/plain")) event.preventDefault();
            });
            // Capture before the native pile drop zone can roll and deliver the same table.
            panel.addEventListener("drop", event => {
                if (!game.user.isGM) return;
                const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
                if (data?.type !== "RollTable" || !data.uuid) return;
                event.preventDefault();
                event.stopImmediatePropagation();
                restockPileWindow(app, data.uuid).catch(reportDropError);
            }, true);
        });
        Hooks.on(`get${appName}HeaderButtons`, (app, buttons) => {
            if (game.user.isGM) buttons.unshift({
                class: "brt-restock-tokens", icon: "fa-solid fa-box-open", label: key("Action"),
                onclick: () => promptTokenRestock(null, null, {}, app.merchant ?? app.actor),
            });
        });
    }
}
