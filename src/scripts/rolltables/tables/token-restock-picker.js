import { CONSTANTS } from "../constants/constants.js";
import NameSearch from "../libs/name-search/name-search.js";
import { restockTableLabel } from "./token-restock-tables.js";

const key = name => `${CONSTANTS.MODULE_ID}.TokenRewards.${name}`;
const label = name => game.i18n.localize(key(name));
/** Selection value for a group using the dialog's common RollTable. */
export const COMMON_TABLE = "common";

/** Mount a searchable RollTable selector in the live DialogV2 form. */
export function mountRestockPicker(host, choices, original, { name, title, inherit = false }) {
    const filter = document.createElement("input");
    filter.type = "search";
    filter.placeholder = label("FilterTables");
    filter.setAttribute("aria-label", `${title} · ${filter.placeholder}`);
    const field = document.createElement("label");
    field.className = "form-group";
    const select = document.createElement("select");
    select.name = name;
    select.required = true;
    select.setAttribute("aria-label", title);
    field.append(title, filter);
    const reason = document.createElement("small");
    reason.className = "hint";
    reason.setAttribute("role", "status");
    host.replaceChildren(field, select, reason);

    const sources = new Map([[null, { label: game.i18n.localize(`${CONSTANTS.MODULE_ID}.ResultLinks.World`), rows: [] }]]);
    const catalog = new Map(choices.tables);
    if (original) catalog.set(original.uuid, original);
    const rows = new Map();
    for (const [uuid, table] of catalog) {
        const text = restockTableLabel(table);
        const tags = [text, ...NameSearch.getTaggerTags(table)];
        const row = { uuid, text, name: table.name, tags, searchText: NameSearch.normalize(tags.join(" ")) };
        rows.set(uuid, row);
        const pack = table.compendium ?? null;
        if (!sources.has(pack)) sources.set(pack, { label: pack.title ?? pack.metadata?.label, rows: [] });
        sources.get(pack).rows.push(row);
    }
    const sections = choices.groups.map(group => ({
        label: group.label,
        rows: group.docs.filter(({ table }) => table.uuid !== original?.uuid).map(({ table, child }) => {
            const row = rows.get(table.uuid);
            return child ? { ...row, text: "↳ " + row.text } : row;
        }),
    }));
    if (original) sections.unshift({ rows: [rows.get(original.uuid)] });
    let selected = inherit ? COMMON_TABLE : original?.uuid;
    const showReason = () => {
        const tags = choices.sharedTags.get(select.value);
        reason.hidden = !tags?.length;
        reason.textContent = tags?.length ? game.i18n.format(key("SharedTags"), { tags: tags.join(", ") }) : "";
    };
    const refresh = () => {
        const query = NameSearch.normalize(filter.value);
        const fragment = document.createDocumentFragment();
        if (inherit && !query) fragment.append(new Option(label("UseCommonTable"), COMMON_TABLE));
        for (const section of query ? sources.values() : sections) {
            const group = section.label ? document.createElement("optgroup") : fragment;
            if (section.label) group.label = section.label;
            let matches = section.rows;
            if (query) {
                section.index ??= new NameSearch(section.rows, { getTags: row => row.tags });
                const ranked = new Set(section.index.search(query, { suggestions: true }));
                const terms = query.split(" ");
                for (const row of section.rows) {
                    if (terms.every(term => row.searchText.includes(term))) ranked.add(row);
                }
                matches = ranked;
            }
            for (const row of matches) group.append(new Option(row.text, row.uuid));
            if (group !== fragment && group.childElementCount) fragment.append(group);
        }
        select.replaceChildren(fragment);
        const noMatches = !select.options.length;
        if (noMatches) select.add(new Option(label("NoMatchingTables"), ""));
        select.setCustomValidity(noMatches ? label("NoMatchingTables") : "");
        if (selected !== undefined && [...select.options].some(option => option.value === selected)) select.value = selected;
        showReason();
    };
    select.addEventListener("change", () => { selected = select.value; showReason(); });
    filter.addEventListener("input", refresh);
    filter.addEventListener("keydown", event => {
        if (event.key === "Enter") { event.preventDefault(); select.focus(); }
    });
    refresh();
    selected = select.value;
}

/** Build the per-actor selectors on first use, sharing the common picker's compendium indexes. */
export function mountGroupTablePickers(toggle, fields, groups, choices, original) {
    let loading;
    const sync = async () => {
        fields.hidden = fields.disabled = !toggle.checked;
        if (!toggle.checked || loading) return;
        loading = Promise.all(groups.map(async group => {
            const host = document.createElement("div");
            host.className = "brt-restock-picker";
            fields.append(host);
            const placeholder = document.createElement("select");
            placeholder.name = group.field;
            placeholder.required = true;
            placeholder.setAttribute("aria-label", group.title);
            host.append(placeholder);
            const isMerchant = group.tokens.every(token => game.itempiles.API.isItemPileMerchant?.(token));
            group.choices = await choices.forTargets(group.tokens, isMerchant);
            mountRestockPicker(host, group.choices, original, { name: group.field, title: group.title, inherit: true });
        }));
        try {
            await loading;
        } catch (error) {
            console.error(`${CONSTANTS.MODULE_ID} | Could not load group tables`, error);
            fields.querySelectorAll(".brt-restock-picker").forEach(host => host.remove());
            toggle.checked = false;
            fields.hidden = fields.disabled = true;
            loading = undefined;
            ui.notifications.warn(label("DropFailed"));
        }
    };
    toggle.addEventListener("change", sync);
    sync();
}
