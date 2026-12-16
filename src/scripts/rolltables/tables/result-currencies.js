import { CONSTANTS } from "../constants/constants.js";
import ItemPilesHelpers from "../lib/item-piles-helpers.js";

const { MODULE_ID, FLAGS } = CONSTANTS;
const key = name => `${MODULE_ID}.RowCurrencies.${name}`;
const flag = FLAGS.GENERIC_RESULT_CURRENCIES;

/** Add a coin button to each editable result in Foundry's results part. */
export function addRowCurrencyControls(part, sheet) {
    if (!sheet.isEditable || !sheet.isEditMode) return;
    for (const tr of part.querySelectorAll("table[data-results] tr[data-result-id]")) {
        const row = sheet.document.results.get(tr.dataset.resultId);
        const controls = tr.querySelector("td.controls") ?? tr.querySelector("td.details");
        if (!row || !controls) continue;
        const saved = row.getFlag(MODULE_ID, flag) ?? [];
        const button = tr.ownerDocument.createElement("button");
        button.type = "button";
        button.dataset.action = "brtRowCurrencies";
        button.className = "inline-control icon fa-solid fa-coins";
        if (saved.length) button.classList.add("brt-currency-configured");
        button.title = [game.i18n.localize(key("Title")), ...saved.map(({ unit, formula }) => `${formula} ${unit}`)].join(" · ");
        button.setAttribute("aria-label", button.title);
        controls.prepend(button);
    }
}

/** Edit the selected row's formulas using the denominations registered by Item Piles. */
export async function editRowCurrencies(sheet, button) {
    if (!sheet.isEditable || !sheet.isEditMode) return;
    const id = button.closest("[data-result-id]").dataset.resultId;
    await sheet.submit({ operation: { render: false } });
    const row = sheet.document.results.get(id);
    if (!row) return;
    const units = ItemPilesHelpers.currencyUnits();
    if (!units.length) return ui.notifications.warn(game.i18n.localize(key("NoUnits")));
    const saved = row.getFlag(MODULE_ID, flag) ?? [];
    const content = button.ownerDocument.createElement("div");
    const hint = button.ownerDocument.createElement("p");
    hint.textContent = game.i18n.localize(key("Hint"));
    content.append(hint);
    for (const [index, unit] of units.entries()) {
        const label = button.ownerDocument.createElement("label");
        label.className = "form-group";
        const input = button.ownerDocument.createElement("input");
        input.type = "text";
        input.name = `currency${index}`;
        input.defaultValue = saved.find(entry => entry.unit === unit)?.formula ?? "";
        label.append(unit.toUpperCase(), input);
        content.append(label);
    }
    const values = await foundry.applications.api.DialogV2.input({
        window: { title: game.i18n.format(key("Edit"), { name: row.name || row.id }) },
        content, modal: true, rejectClose: false, ok: { label: "Save" },
        render: (_event, dialog) => {
            for (const input of dialog.element.querySelectorAll('input[name^="currency"]')) {
                input.addEventListener("input", () => {
                    const formula = input.value.trim();
                    input.setCustomValidity(!formula || Roll.validate(formula) ? "" : game.i18n.localize(key("Invalid")));
                });
            }
        },
    });
    if (!values) return;
    const formulas = saved.filter(entry => !units.includes(entry.unit));
    for (const [index, unit] of units.entries()) {
        const formula = String(values[`currency${index}`] ?? "").trim();
        if (!formula) continue;
        if (!Roll.validate(formula)) return ui.notifications.warn(game.i18n.localize(key("Invalid")));
        formulas.push({ unit, formula });
    }
    await row.setFlag(MODULE_ID, flag, formulas);
}
