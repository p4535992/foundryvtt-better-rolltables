import { logger } from "../../logger.js";
import { MODULE_ID } from "../../constants.js";
import NameSearch from "../libs/name-search/name-search.js";
import { craftingProviders } from "./integrations/registry.js";
import { recipeCatalog, resolveRecipe } from "./recipe-catalog.js";
import { addCraftingControl, craftingStep, stepForRecipeLink, CRAFTING_STEP } from "./tables.js";

const key = name => `${MODULE_ID}.Crafting.${name}`;
const label = name => game.i18n.localize(key(name));
const scope = `flags.${MODULE_ID}.`;
const providerTitles = { "beavers-crafting": "Beaver’s Crafting", fabricate: "Fabricate", mastercrafted: "Mastercrafted" };
const providerName = id => providerTitles[id] ?? game.modules.get(id)?.title ?? id;
const recipeSource = recipe => [providerName(recipe.provider), recipe.group].filter(Boolean).join(" · ");
const describe = recipe => [recipe.name, recipe.group, providerName(recipe.provider)].filter(Boolean).join(" · ");

function button(title, icon) {
  const b = document.createElement("button");
  b.type = "button";
  b.title = b.ariaLabel = title;
  const i = document.createElement("i");
  i.className = "fa-solid " + icon;
  i.ariaHidden = "true";
  b.append(i);
  return b;
}

async function chooseRecipe(active, selected) {
  const entries = await recipeCatalog(active);
  const index = new NameSearch(entries, { getName: describe, getId: r => r.provider + ":" + r.id });
  const providers = [...active].map(id => ({ id, name: providerName(id) }));
  const content = await foundry.applications.handlebars.renderTemplate(
    `modules/${MODULE_ID}/templates/sheet/crafting-recipe-search.hbs`, { providers, multipleProviders: providers.length > 1 },
  );
  const limit = 8;
  const initial = entries.findIndex(entry => entry.provider === selected?.provider && entry.id === selected.id);
  let page = Math.max(0, Math.floor(initial / limit));
  let hits = entries;
  let chosen;
  await foundry.applications.api.DialogV2.wait({
    window: { title: key("ChooseRecipe"), icon: "fa-solid fa-link" }, content, position: { width: 580 },
    modal: true, rejectClose: false, buttons: [{ action: "cancel", label: "Cancel" }],
    render: (_event, dialog) => {
      const root = dialog.element;
      const input = root.querySelector("input[type=search]");
      const filter = root.querySelector(".brt-recipe-filters select");
      const list = root.querySelector(".brt-recipe-results");
      const empty = root.querySelector(".brt-recipe-empty");
      const previous = root.querySelector(".brt-prev");
      const next = root.querySelector(".brt-next");
      function update() {
        const start = page * limit;
        const end = Math.min(start + limit, hits.length);
        list.replaceChildren(...hits.slice(start, end).map(recipe => {
          const row = document.createElement("li");
          const linked = selected?.provider === recipe.provider && selected.id === recipe.id;
          const link = button(linked ? label("CurrentRecipe") : label("Link"), linked ? "fa-check" : "fa-link");
          link.className = "brt-recipe-option";
          link.setAttribute("aria-label", `${link.title} · ${describe(recipe)}`);
          const details = document.createElement("span");
          details.className = "brt-recipe-details";
          const title = document.createElement("strong");
          title.textContent = recipe.name;
          const source = document.createElement("small");
          source.textContent = recipeSource(recipe);
          details.append(title, source);
          const action = document.createElement("span");
          action.className = "brt-recipe-action";
          action.append(link.firstChild, document.createTextNode(link.title));
          link.append(details, action);
          if (linked) link.setAttribute("aria-current", "true");
          link.onclick = async () => { chosen = recipe; await dialog.close(); };
          row.append(link);
          return row;
        }));
        list.scrollTop = 0;
        empty.hidden = !!hits.length;
        empty.textContent = label(entries.length ? "NoMatches" : "NoRecipes");
        previous.hidden = next.hidden = hits.length <= limit;
        previous.disabled = !page;
        next.disabled = end >= hits.length;
        root.querySelector("output").textContent = hits.length > limit ? `${start + 1}–${end} / ${hits.length}` : "";
      }
      function filterResults() {
        const query = input.value.trim();
        if (query.length === 1) {
          const prefix = NameSearch.normalize(query);
          hits = entries.filter(entry => NameSearch.normalize(describe(entry)).split(" ").some(word => word.startsWith(prefix)));
        } else hits = query ? index.search(query, { suggestions: true }) : entries;
        if (filter?.value) hits = hits.filter(recipe => recipe.provider === filter.value);
        page = 0;
        update();
      }
      input.oninput = filterResults;
      if (filter) filter.onchange = filterResults;
      input.onkeydown = event => {
        if (event.key !== "ArrowDown" && event.key !== "Enter") return;
        event.preventDefault();
        event.stopPropagation();
        list.querySelector("button")?.focus();
      };
      previous.onclick = () => { page--; update(); };
      next.onclick = () => { page++; update(); };
      update();
      input.focus();
    },
  });
  return chosen;
}

/** Compare the displayed recipe and check with the persisted flags, including after a save without a render. */
export function updateRecipeSaveHint(root, table) {
  const zone = root.querySelector(".brt-recipe-control");
  if (!zone) return;
  const step = root.querySelector(`[name="${scope}${CRAFTING_STEP}"]`);
  const changed = Number(step.value) !== craftingStep(table) || [...zone.querySelectorAll("input[type=hidden]")].some(field =>
    field.value !== (table.getFlag(MODULE_ID, field.name.slice(scope.length)) || ""));
  const hint = zone.querySelector(".hint");
  const message = label(changed ? "PendingSave" : "DropRecipe");
  hint.classList.toggle("brt-unsaved", changed);
  if (hint.textContent !== message) hint.textContent = message;
}

/** Add a searchable recipe drop target followed by the shared check field. Changes are saved with the table. */
export async function addRecipeControls(summary, sheet) {
  const active = new Set(craftingProviders.filter(p => p.active).map(p => p.id));
  if (!active.size) return;
  const table = sheet.document;
  if (!game.user.isGM || !sheet.isEditable || !sheet.isEditMode) return;
  const zone = document.createElement("div");
  zone.className = "form-group brt-recipe-control";
  const caption = document.createElement("label");
  caption.textContent = label("Recipe");
  const controls = document.createElement("div");
  controls.className = "brt-recipe-binding";
  const details = document.createElement("div");
  details.className = "brt-recipe-details";
  const name = document.createElement("strong");
  const source = document.createElement("small");
  details.append(name, source);
  const pick = button(label("ChooseRecipe"), "fa-magnifying-glass");
  const pickText = document.createElement("span");
  pick.append(pickText);
  const clear = button(label("ClearRecipe"), "fa-link-slash");
  clear.append(document.createTextNode(label("ClearRecipe")));
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.setAttribute("role", "status");
  controls.append(details, pick, clear);
  zone.append(caption, controls, hint);
  summary.append(zone);
  addCraftingControl(summary, table);
  const number = summary.querySelector(`[name="${scope}${CRAFTING_STEP}"]`);
  const stageHint = number.closest(".form-group")?.querySelector(".hint");
  let stage = number;
  let selected;
  let generation = 0;
  const fields = new Map();
  for (const p of craftingProviders) {
    const field = document.createElement("input");
    field.type = "hidden";
    field.name = scope + p.id + "-recipe";
    field.value = table.getFlag(MODULE_ID, p.id + "-recipe") || "";
    field.disabled = !field.value;
    zone.append(field);
    fields.set(p.id, field);
    if (field.value) selected = { provider: p.id, id: field.value };
  }

  function display(recipe, value) {
    selected = recipe;
    details.hidden = !recipe;
    name.textContent = recipe?.name ?? "";
    source.textContent = recipe ? recipeSource(recipe) : "";
    pickText.textContent = pick.title = pick.ariaLabel = label(recipe ? "ChangeRecipe" : "ChooseRecipe");
    clear.hidden = !recipe;
    const steps = recipe?.stages;
    if (stageHint) stageHint.textContent = label(steps ? "LinkedStepHint" : "Hint");
    const control = steps ? document.createElement("select") : number;
    if (steps) {
      control.add(new Option(label("Off"), "0"));
      steps.forEach((s, i) => control.add(new Option([i + 1, s].filter(Boolean).join(" · "), String(i + 1))));
      if (value > steps.length) control.add(new Option(`${value} · ${label("Unavailable")}`, String(value)));
    }
    control.name = number.name;
    control.id = number.id;
    control.ariaLabel = game.i18n.localize(key("Step"));
    control.value = String(value);
    if (control !== stage) stage.replaceWith(control);
    stage = control;
    stage.oninput = stage.onchange = () => updateRecipeSaveHint(summary, table);
    updateRecipeSaveHint(summary, table);
  }
  async function apply(reference) {
    const ticket = ++generation;
    const resolved = reference && active.has(reference.provider) && await resolveRecipe(reference.provider, reference.id);
    if (ticket !== generation) return;
    if (reference && !resolved) return ui.notifications.warn(label("InvalidRecipe"));
    const current = Number(stage.value);
    const hasSavedLink = [...fields.keys()].some(provider => table.getFlag(MODULE_ID, provider + "-recipe"));
    // On an unbound table, undoing a draft link restores its original numeric check field.
    let value = hasSavedLink ? current : Number(number.value);
    if (resolved) value = stepForRecipeLink(current, resolved.stages.length, !!selected || hasSavedLink);
    for (const [provider, field] of fields) {
      const id = provider === resolved?.provider ? resolved.id : "";
      field.disabled = !id && !table.getFlag(MODULE_ID, provider + "-recipe");
      field.value = id;
    }
    display(resolved, value);
  }
  const saved = selected && active.has(selected.provider) && await resolveRecipe(selected.provider, selected.id).catch(() => undefined);
  display(saved || (selected && { ...selected, name: `${label("Unavailable")} (${selected.id})` }), craftingStep(table));
  for (const provider of craftingProviders) {
    if (provider.active) provider.addControls?.(summary, table);
  }
  pick.onclick = async () => {
    pick.disabled = true;
    try {
      const choice = await chooseRecipe(active, selected);
      if (choice && (choice.provider !== selected?.provider || choice.id !== selected?.id)) await apply(choice);
    } catch (error) {
      logger.warn("Could not select the crafting recipe.", error);
      ui.notifications.warn(label("InvalidRecipe"));
    } finally { pick.disabled = false; }
  };
  clear.onclick = () => apply(null);
  zone.ondragover = event => {
    event.preventDefault();
    event.stopPropagation();
    zone.classList.add("brt-drag-over");
  };
  zone.ondragleave = event => {
    if (!zone.contains(event.relatedTarget)) zone.classList.remove("brt-drag-over");
  };
  zone.ondrop = async event => {
    zone.classList.remove("brt-drag-over");
    event.preventDefault();
    event.stopPropagation();
    const raw = event.dataTransfer?.getData("application/x-brt-fabricate-recipe");
    let data;
    try { data = raw ? JSON.parse(raw) : foundry.applications.ux.TextEditor.implementation.getDragEventData(event); }
    catch { return ui.notifications.warn(label("InvalidRecipe")); }
    const provider = { Item: "beavers-crafting", JournalEntryPage: "mastercrafted", BRTFabricateRecipe: "fabricate" }[data?.type];
    const id = data?.type === "BRTFabricateRecipe" ? data.recipeId : data?.uuid;
    if (!active.has(provider) || typeof id !== "string" || !id) return ui.notifications.warn(label("InvalidRecipe"));
    try { await apply({ provider, id }); } catch { ui.notifications.warn(label("InvalidRecipe")); }
  };
}
