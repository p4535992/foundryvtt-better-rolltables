import { CONSTANTS } from "../constants/constants.js";

/** Add percentage editing to the native v14 results part, preserving the original range and weight fields. */
export function addPercentageControls(resultsPart, rollTable) {
    const table = resultsPart.querySelector("table[data-results]");
    if (!table) return;
    const { MODULE_ID, FLAGS } = CONSTANTS;
    const document = table.ownerDocument;
    const mode = document.createElement("input");
    mode.type = "checkbox";
    mode.name = `flags.${MODULE_ID}.${FLAGS.GENERIC_USE_PERCENTAGE}`;
    mode.checked = String(rollTable.getFlag(MODULE_ID, FLAGS.GENERIC_USE_PERCENTAGE)) === "true";
    const label = document.createElement("label");
    label.className = "checkbox";
    label.append(mode, game.i18n.localize(`${MODULE_ID}.label.percentageMode`));
    table.before(label);

    const nativeCells = table.querySelectorAll("th.range, td.range, th.weight, td.weight");
    const cells = [];
    function addCell(nativeCell) {
        const cell = nativeCell.cloneNode(false);
        nativeCell.after(cell);
        cells.push(cell);
        return cell;
    }
    const header = addCell(table.querySelector("th.range"));
    header.textContent = game.i18n.localize(`${MODULE_ID}.label.usePercentageMinAndMax`);
    for (const tr of table.querySelectorAll("tr[data-result-id]")) {
        const row = rollTable.results.get(tr.dataset.resultId);
        const range = tr.querySelector("td.range");
        const cell = addCell(range);
        const prefix = range.querySelector("input").name.replace(/\.range\.0$/, `.flags.${MODULE_ID}.`);
        for (const [flag, fallback] of [[FLAGS.GENERIC_RESULT_PERCENTAGE_LOW_VALUE, 0], [FLAGS.GENERIC_RESULT_PERCENTAGE_HIGH_VALUE, 100]]) {
            const input = document.createElement("input");
            input.type = "number";
            input.name = prefix + flag;
            input.min = "0";
            input.max = "100";
            input.step = "0.1";
            input.value = row.getFlag(MODULE_ID, flag) ?? fallback;
            input.setAttribute("aria-label", `${row.name} – ${header.textContent} (${fallback === 0 ? "min" : "max"})`);
            if (cell.childElementCount) cell.append("–");
            cell.append(input);
        }
    }

    function showMode() {
        for (const cell of nativeCells) cell.hidden = mode.checked;
        for (const cell of cells) {
            cell.hidden = !mode.checked;
            for (const input of cell.querySelectorAll("input")) input.disabled = !mode.checked;
        }
    }
    mode.addEventListener("change", showMode);
    showMode();
}
