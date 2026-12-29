import { CONSTANTS } from "../constants/constants.js";
import {
    getTableSubtype, listTableSubtypes, RESULT_SUBTYPE, savedSubtype, TABLE_SUBTYPE, typeLabels, validSubtype, WORLD_SUBTYPES,
} from "./subtypes.js";

const { MODULE_ID, FLAGS } = CONSTANTS;
const label = key => game.i18n.localize(MODULE_ID + ".Subtypes." + key);
const typeLabel = type => game.i18n.localize(MODULE_ID + "." + typeLabels[type]);

function button(action, title, icon) {
    const control = document.createElement("button");
    control.type = "button";
    control.dataset.action = action;
    control.className = "inline-control icon fa-solid " + icon;
    control.title = title;
    control.setAttribute("aria-label", title);
    return control;
}

/** Add a table control and a compact result override action to the editable BRT sheet. */
export function addSubtypeControls(parts, sheet) {
    if (!sheet.isEditable || !sheet.isEditMode) return;
    const table = sheet.document;
    const catalog = listTableSubtypes(sheet.constructor.brtTableType);
    const name = id => catalog.find(entry => entry.id === id)?.label ?? id;
    if (parts.summary) {
        const field = document.createElement("div");
        field.className = "form-group";
        const title = document.createElement("label");
        title.textContent = label("Subtype");
        const edit = button("brtEditSubtype", title.textContent, "fa-tag");
        edit.className = "";
        edit.textContent = name(getTableSubtype(table)) ?? label("None");
        field.append(title, edit);
        parts.summary.append(field);
    }
    for (const tr of parts.results?.querySelectorAll("tr[data-result-id]") ?? []) {
        const row = table.results.get(tr.dataset.resultId);
        if (!row) continue;
        const id = savedSubtype(row, RESULT_SUBTYPE);
        const title = label("Subtype") + " · " + (name(id) ?? label("Inherit"));
        const glyph = catalog.find(entry => entry.id === id)?.icon ?? "fa-tag";
        const controls = tr.querySelector("td.controls") ?? tr.querySelector("td.details");
        controls?.append(button("brtEditSubtype", title, glyph));
    }
}

/** Update only the selected document's metadata after committing outstanding sheet edits. */
export async function editSubtype(sheet, button) {
    if (!sheet.isEditable || !sheet.isEditMode) return;
    const table = sheet.document;
    const rowId = button.closest("[data-result-id]")?.dataset.resultId;
    const type = sheet.constructor.brtTableType;
    await sheet.submit({ operation: { render: false } });
    const target = rowId ? table.results.get(rowId) : table;
    if (!target) return;
    const key = rowId ? RESULT_SUBTYPE : TABLE_SUBTYPE;
    const saved = savedSubtype(target, key);
    const select = document.createElement("select");
    select.name = "subtype";
    select.setAttribute("aria-label", label("Subtype"));
    const catalog = listTableSubtypes(type);
    const inherited = getTableSubtype(table);
    const inheritLabel = inherited ? label("Inherit") + " · " + (catalog.find(entry => entry.id === inherited)?.label ?? inherited) : label("Inherit");
    select.add(new Option(rowId ? inheritLabel : label("None"), ""));
    for (const entry of catalog) select.add(new Option(entry.label, entry.id));
    if (saved && !catalog.some(entry => entry.id === saved)) select.add(new Option(saved, saved));
    select.value = saved ?? "";
    const content = document.createElement("div");
    content.append(select);
    const values = await foundry.applications.api.DialogV2.input({
        window: { title: label("Subtype") + " · " + target.name }, content,
        modal: true, rejectClose: false, ok: { label: "Save" },
    });
    if (!values || !sheet.isEditable || (rowId && !table.results.has(rowId))) return;
    const id = values.subtype;
    if (id && !catalog.some(entry => entry.id === id) && id !== saved) return;
    if ((id || null) === saved && !(id === "" && target.flags?.[MODULE_ID]?.[key] != null)) return;
    const scope = "flags." + MODULE_ID + ".";
    const value = id || new foundry.data.operators.ForcedDeletion();
    const update = rowId ? { results: [{ _id: rowId, [scope + key]: value }] } : { [scope + key]: value };
    if (id && table.getFlag(MODULE_ID, FLAGS.TABLE_TYPE_KEY) !== type) update[scope + FLAGS.TABLE_TYPE_KEY] = type;
    await table.update(update);
}

function worldRow(entry = {}) {
    const row = document.createElement("div");
    row.className = "form-group";
    const type = document.createElement("select");
    type.setAttribute("aria-label", label("Type"));
    for (const key of ["better", "loot", "harvest", "story"]) type.add(new Option(typeLabel(key), key));
    type.value = entry.type ?? "loot";
    row.append(type);
    for (const [name, title, placeholder] of [["id", "ID", "blacksmith"], ["label", label("Label"), "Blacksmith"], ["icon", label("Icon"), "fa-hammer"]]) {
        const input = document.createElement("input");
        input.required = true;
        input.type = "text";
        input.dataset.field = name;
        input.placeholder = placeholder;
        input.title = title;
        input.setAttribute("aria-label", title);
        input.value = entry[name] ?? "";
        row.append(input);
    }
    row.append(button("removeSubtype", game.i18n.localize("Delete"), "fa-trash"));
    return row;
}

/** Configure the world catalog without requiring or modifying any third-party module. */
async function editWorldSubtypes() {
    if (!game.user.isGM) return;
    const content = document.createElement("div");
    const rows = document.createElement("div");
    rows.className = "brt-world-subtypes";
    const entries = game.settings.get(MODULE_ID, WORLD_SUBTYPES);
    for (const entry of entries) rows.append(worldRow(entry));
    const add = button("addSubtype", game.i18n.localize("Add"), "fa-plus");
    content.append(rows, add);
    let next;
    await foundry.applications.api.DialogV2.wait({
        window: { title: label("World") }, position: { width: 650 }, content, modal: true, rejectClose: false,
        buttons: [{ action: "save", label: "Save", default: true, callback: (_event, _button, dialog) => {
            next = [...dialog.element.querySelector(".brt-world-subtypes").children].map(row => ({
                type: row.querySelector("select").value,
                ...Object.fromEntries([...row.querySelectorAll("input")].map(input => [input.dataset.field, input.value.trim()])),
            }));
            const ids = new Set(next.map(entry => entry.type + "/" + entry.id));
            if (next.some(entry => !validSubtype(entry.type, entry)) || ids.size !== next.length) {
                next = undefined;
                throw new Error(label("Invalid"));
            }
        } }],
        render: (_event, dialog) => {
            const list = dialog.element.querySelector(".brt-world-subtypes");
            dialog.element.querySelector('[data-action="addSubtype"]').onclick = () => list.append(worldRow());
            list.onclick = event => event.target.closest('[data-action="removeSubtype"]')?.closest(".form-group")?.remove();
        },
    });
    if (next && game.user.isGM) await game.settings.set(MODULE_ID, WORLD_SUBTYPES, next);
}

/** Add the GM's catalog editor alongside BRT's world settings. */
export function addSubtypeSettings(_app, html) {
    const category = html.querySelector('section[data-category="' + MODULE_ID + '"]');
    if (!game.user.isGM || !category || category.querySelector(".brt-subtype-settings")) return;
    const edit = button("brtWorldSubtypes", label("World"), "fa-tags");
    edit.className = "brt-subtype-settings";
    edit.textContent = label("World");
    edit.onclick = editWorldSubtypes;
    category.append(edit);
}
