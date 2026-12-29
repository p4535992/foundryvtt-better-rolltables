/** Regression coverage for Roll+ using deterministic Foundry service doubles. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const getProperty = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
function setProperty(object, path, value) {
  const keys = path.split(".");
  const leaf = keys.pop();
  for (const key of keys) object = object[key] ??= {};
  object[leaf] = value;
}
const totals = new Map([
  ["2d20", 23],
  ["1d4", 3],
]);
class TestRoll {
  static validate(formula) {
    return totals.has(formula) || /^\d+$/.test(formula);
  }
  static create(formula) {
    assert.ok(this.validate(formula), `Unexpected roll ${formula}`);
    const total = totals.get(formula) ?? Number(formula);
    return { evaluate: async () => ({ total }), evaluateSync: () => ({ total }) };
  }
}
Object.assign(globalThis, {
  Roll: TestRoll,
  DocumentSheet: class {},
  FormApplication: class {},
  Dialog: class {},
  TableResult: class {},
  game: {
    system: { id: "dnd5e" },
    user: { id: "gm", isGM: true },
    users: [],
    packs: new Map(),
    collections: new Map(),
    settings: { get: () => false },
    modules: new Map(),
    i18n: { format: (k) => k, localize: (k) => k },
    itempiles: {
      API: { getCurrenciesAbbreviations: () => ["PP", "GP", "EP", "SP", "CP"], getActorFlagData: () => ({}) },
    },
  },
  CONFIG: { RollTable: { resultIcon: "table.svg" } },
  CONST: { TABLE_RESULT_TYPES: { TEXT: 0, DOCUMENT: 1, COMPENDIUM: 2 } },
  TextEditor: { decodeHTML: (text) => text, enrichHTML: async (text) => text },
  Hooks: { call: () => true },
  foundry: {
    applications: {
      api: {
        ApplicationV2: class {},
        HandlebarsApplicationMixin: (Base) => class extends Base {},
      },
      sheets: { RollTableSheet: class {} },
    },
    utils: {
      getProperty,
      setProperty,
      hasProperty: (o, p) => getProperty(o, p) !== undefined,
      deepClone: structuredClone,
      mergeObject: Object.assign,
    },
  },
});
const {
  CONSTANTS: { FLAGS, MODULE_ID },
} = await import(new URL("../src/scripts/rolltables/constants/constants.js", import.meta.url).href);
const { BetterResults } = await import(
  new URL("../src/scripts/rolltables/core/brt-table-results.js", import.meta.url).href
);
const { BetterRollTable } = await import(new URL("../src/scripts/rolltables/core/brt-table.js", import.meta.url).href);
const { default: ItemPiles } = await import(
  new URL("../src/scripts/rolltables/lib/item-piles-helpers.js", import.meta.url).href
);
const { BRTBetterHelpers } = await import(
  new URL("../src/scripts/rolltables/tables/better/brt-helper.js", import.meta.url).href
);
const { describeItemFilters, filterItemsData, itemFilterMatches, itemFilterMatchesResult } = await import(
  new URL("../src/scripts/rolltables/lib/lib.js", import.meta.url).href
);
const { StoryBuilder } = await import(
  new URL("../src/scripts/rolltables/tables/story/story-builder.js", import.meta.url).href
);
const { addJournalPageResult, rollFromSheet, scrollPastResults, syncRollButton } = await import(
  new URL("../src/scripts/rolltables/tables/sheet-actions.js", import.meta.url).href
);
const flags = (values) => ({ [MODULE_ID]: values });
const table = { getFlag: () => undefined, replacement: true, formula: "1d4", results: [] };

test("numeric and string zero both override the table's default draw count", async () => {
  for (const rollsAmount of [0, "0"]) {
    const roller = new BetterRollTable(table, { rollsAmount });
    await roller.initialize();
    assert.equal(roller.options.rollsAmount, 0);
    assert.deepEqual((await roller.betterRoll()).results, []);
  }
});

test("every declared locale has the restock, currency and relink messages with their format arguments", async () => {
  const src = new URL("../src/", import.meta.url);
  const readJson = async (path) => JSON.parse(await readFile(new URL(path, src), "utf8"));
  const { languages } = await readJson("module.json");
  const english = (await readJson("lang/en.json"))[MODULE_ID];
  const placeholders = (value) => [...value.matchAll(/\{\w+\}/g)].map(([name]) => name).sort();
  for (const { lang, path } of languages) {
    const locale = (await readJson(path))[MODULE_ID];
    assert.ok(locale.label?.skill, `${lang}.label.skill`);
    for (const section of ["TokenRewards", "RowCurrencies", "ResultLinks"]) {
      for (const [key, reference] of Object.entries(english[section])) {
        const message = locale[section]?.[key];
        const location = `${lang}.${section}.${key}`;
        assert.ok(typeof message === "string" && message.trim(), location);
        assert.deepEqual(placeholders(message), placeholders(reference), location);
      }
    }
  }
});

test("D&D 5e loot evaluates dice once per term and sums repeated denominations, including legacy syntax", async () => {
  assert.deepEqual(await ItemPiles.retrieveCurrenciesSimpleFromString("2d20[gp], 2GP 0ep 4sp"), {
    gp: 25,
    ep: 0,
    sp: 4,
  });
  assert.deepEqual(await ItemPiles.retrieveCurrenciesSimpleFromString("a pouch with 2gp"), {});
  assert.deepEqual(await ItemPiles.retrieveCurrenciesSimpleFromString("2gp and a sword"), {});
  const builder = new BetterResults(
    { getFlag: () => "2gp" },
    [
      { type: 0, text: "/currency 2d20gp" },
      { type: 0, text: "4sp" },
    ],
    false,
    "loot",
  );
  await builder.buildResults();
  assert.deepEqual(builder.getCurrencyData(), { gp: 25, sp: 4 });
});

test("currency rows keep the narrative and evaluate each denomination only once", async () => {
  const sources = [
    { type: 0, name: "/currency 4gp", description: "/currency 4gp" },
    { type: 0, name: "Pouch", description: "/currency 3sp" },
    { type: 0, name: "/currency 2gp", description: "<p>Under the floorboards</p>" },
    { type: 0, name: "Rumour", description: "They owe me 7gp." },
  ];
  const builder = new BetterResults(table, sources, false, "loot");
  const results = await builder.buildResults();
  assert.deepEqual(builder.getCurrencyData(), { gp: 6, sp: 3 });
  assert.equal(results[0].currencyRowLabel, "");
  assert.equal(results[1].currencyRowLabel, "Pouch");
  assert.equal(results[2].currencyRowLabel, "<p>Under the floorboards</p>");
  assert.equal(results[3].currencyRowLabel, undefined);
});

test("reroll waits for confirmation, ignores repeated clicks and updates the complete card once", async (t) => {
  const { BetterTables } = await import("../src/scripts/rolltables/better-tables.js");
  const { foundry, game } = globalThis;
  const previousData = foundry.data;
  foundry.data = { ...previousData, operators: { ForcedReplacement: { create: (value) => ({ replacement: value }) } } };
  t.after(() => {
    if (previousData) foundry.data = previousData;
    else delete foundry.data;
  });
  const dialogApi = foundry.applications.api;
  const previous = dialogApi.DialogV2;
  t.after(() => {
    if (previous) dialogApi.DialogV2 = previous;
    else delete dialogApi.DialogV2;
  });
  let reply;
  dialogApi.DialogV2 = {
    confirm: () =>
      new Promise((resolve) => {
        reply = resolve;
      }),
  };
  t.mock.method(game.settings, "get", () => true);
  const updated = { id: "table", currency: { sp: 3 } };
  const expected = {
    content: "Three silver",
    rolls: [{ total: 3 }],
    flavor: "Second draw",
    flags: { [MODULE_ID]: { loot: updated } },
  };
  const draw = t.mock.method(BetterTables, "prepareCardData", async () => expected);
  const message = {
    whisper: ["gm"],
    flags: { [MODULE_ID]: { loot: { id: "table", currency: { gp: 7 } } } },
    update: t.mock.fn(),
  };
  const cancel = BetterTables.rerollMessage(message, table, "loot");
  await BetterTables.rerollMessage(message, table, "loot");
  assert.equal(draw.mock.callCount(), 0);
  reply(false);
  await cancel;
  assert.equal(message.update.mock.callCount(), 0);
  const confirm = BetterTables.rerollMessage(message, table, "loot");
  reply(true);
  await confirm;
  assert.equal(draw.mock.callCount(), 1);
  assert.deepEqual(message.update.mock.calls[0].arguments[0], {
    content: expected.content,
    flavor: expected.flavor,
    rolls: expected.rolls,
    [`flags.${MODULE_ID}.loot`]: { replacement: updated },
  });
});

test("ordinary table results and custom card labels contain the /roll total without changing the saved formula", async () => {
  for (const kind of [null, "better", "loot", "harvest"]) {
    const source = { type: 0, text: "<p>/roll 0</p>", flags: flags({ [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: "old" }) };
    const [result] = await new BetterResults(table, [source], false, kind).buildResults();
    assert.equal(result.text, "Rolled: 0");
    assert.equal(result.flags[MODULE_ID][FLAGS.GENERIC_RESULT_CUSTOM_NAME], result.text);
    assert.equal(source.text, "<p>/roll 0</p>");
    assert.equal(source.flags[MODULE_ID][FLAGS.GENERIC_RESULT_CUSTOM_NAME], "old");
  }
});

test("the treasure selector resolves every CR band and each d100 value selects exactly one currency row", async () => {
  const load = async (name) =>
    JSON.parse(
      await readFile(new URL(`../packs-src/brt-loot-dnd5e/brt-loot-individual-treasure-${name}.json`, import.meta.url)),
    );
  const selector = await load("by-cr");
  assert.equal(selector.flags[MODULE_ID][FLAGS.GENERIC_TOKEN_ROLL_PATH], "system.details.cr");
  const roller = new BetterRollTable({ ...table, results: selector.results }, {});
  assert.deepEqual(await BRTBetterHelpers.retrieveAvailableRange(roller.table), [0, 9999]);
  for (const [file, first, last] of [
    ["0-4", 0, 4],
    ["5-10", 5, 10],
    ["11-16", 11, 16],
    ["17-plus", 17, 30],
  ]) {
    const tier = await load(`cr-${file}`);
    for (const cr of [first, last]) {
      assert.equal(
        roller.getResultsForRoll(cr)[0].documentUuid,
        `Compendium.${MODULE_ID}.brt-loot-dnd5e.RollTable.${tier._id}`,
      );
    }
    for (let die = 1; die <= 100; die++) {
      const rows = tier.results.filter((row) => row.range[0] <= die && die <= row.range[1]);
      assert.equal(rows.length, 1);
      assert.ok(rows[0].flags[MODULE_ID][FLAGS.GENERIC_RESULT_CURRENCIES].length);
    }
  }
});

test("currency on an inner-table link rolls once while currency on its child rolls once per child draw", async (t) => {
  const item = {
    type: 1,
    documentCollection: "Item",
    documentId: "blade",
    flags: flags({
      [FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY]: 3,
      [FLAGS.GENERIC_RESULT_CURRENCIES]: [{ unit: "sp", formula: "1d4" }],
    }),
  };
  const inner = {
    ...table,
    documentName: "RollTable",
    results: [item],
    getFlag: (_module, key) => (key === FLAGS.LOOT_CURRENCY_STRING_KEY ? "5gp" : undefined),
  };
  const outer = {
    ...table,
    results: [
      {
        type: 1,
        documentCollection: "RollTable",
        documentId: "inner",
        flags: flags({
          [FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY]: 2,
          [FLAGS.GENERIC_RESULT_CURRENCIES]: [{ unit: "gp", formula: "2" }],
        }),
      },
    ],
  };
  const { game } = globalThis;
  const previous = game.collections;
  game.collections = new Map([
    ["RollTable", new Map([["inner", inner]])],
    ["Item", new Map([["blade", { name: "Blade", uuid: "Item.blade" }]])],
  ]);
  t.after(() => {
    game.collections = previous;
  });
  t.mock.method(BetterRollTable.prototype, "initialize", async () => {});
  t.mock.method(BetterRollTable.prototype, "drawMany", function () {
    return { roll: { total: 1 }, results: this.table.results };
  });
  const draw = await new BetterRollTable(outer, {}).betterRoll(1);
  assert.equal(draw.results.length, 6);
  const builder = new BetterResults(outer, draw.results, false, "loot");
  await builder.buildResults(draw.rowCurrencies, draw.nestedCurrencies);
  assert.deepEqual(builder.getCurrencyData(), { gp: 12, sp: 6 });
});

test("restock redraws excluded items and credits only accepted branches, including currency-only rows", async (t) => {
  const { game } = globalThis;
  const { populateSceneTokens } = await import("../src/scripts/rolltables/tables/token-rewards.js");
  const token = { id: "smith", uuid: "Scene.s.Token.smith", actorId: "a", actorLink: false };
  token.actor = { token, isToken: true, items: [] };
  const before = [globalThis.canvas, globalThis.ui, game.collections];
  t.after(() => {
    [globalThis.canvas, globalThis.ui, game.collections] = before;
  });
  globalThis.canvas = { scene: { tokens: new Map([[token.id, token]]) } };
  globalThis.ui = { notifications: { error: assert.fail } };
  const row = (id, coin, amount) => ({
    type: 1,
    documentCollection: "Item",
    documentId: id,
    text: id,
    flags: flags({ [FLAGS.GENERIC_RESULT_CURRENCIES]: [{ unit: coin, formula: String(amount) }] }),
  });
  const shield = row("shield", "sp", 2);
  shield.flags[MODULE_ID][FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY] = 2;
  const excluded = row("spear", "gp", 90);
  const text = { type: 0, text: "/currency 4cp" };
  const child = {
    ...table,
    documentName: "RollTable",
    results: [shield, excluded, text],
    getFlag: (_module, key) => (key === FLAGS.LOOT_CURRENCY_STRING_KEY ? "5gp" : undefined),
  };
  const parent = {
    ...table,
    testUserPermission: () => true,
    results: [{ type: 1, documentCollection: "RollTable", documentId: "child" }],
    getFlag: (_module, key) => {
      if (key === FLAGS.LOOT_CURRENCY_STRING_KEY) return "3gp";
      if (key === FLAGS.GENERIC_ITEM_FILTERS_KEY) return [{ path: "type", scope: "item", value: "armor" }];
    },
  };
  const draws = [[excluded, text], [excluded], [text], [shield]];
  game.collections = new Map([["RollTable", new Map([["child", child]])]]);
  t.mock.method(BetterRollTable.prototype, "initialize", async function () {
    this.options.rollsAmount = 1;
  });
  t.mock.method(BetterRollTable.prototype, "drawMany", async function () {
    return { roll: { total: 1 }, results: this.table === parent ? parent.results : (draws.shift() ?? []) };
  });
  const api = {
    resultToItemData: (r) => ({ name: r.documentId, type: r.documentId === "shield" ? "armor" : "weapon" }),
  };
  t.mock.method(game.modules, "get", () => ({ api }));
  t.mock.method(ItemPiles, "_convertResultsToStackedItems", async (rows, _opts, resolved) => {
    assert.deepEqual(
      rows.map((r) => r.documentId ?? r.text),
      ["4cp", "shield"],
    );
    return rows.map((r) => resolved.get(r)).filter(Boolean);
  });
  t.mock.method(ItemPiles, "hasItemQuantity", () => false);
  t.mock.method(ItemPiles, "findSimilarItem", () => false);
  const add = t.mock.method(ItemPiles, "addItems", async (_actor, data) => data);
  const money = t.mock.method(ItemPiles, "addCurrencies", async () => {});
  await populateSceneTokens(parent, [token], { displayChat: false }, { includeCurrency: true });
  assert.equal(add.mock.calls[0].arguments[1][0].item.name, "shield");
  // Two accepted child draws, one accepted shield slot, and only one parent table bonus.
  assert.equal(money.mock.calls[0].arguments[1], "13gp 2sp 4cp");
});

test("selected tokens share a base actor but get independent inventory, money and cards only on verified synthetic actors", async (t) => {
  const { populateSceneTokens } = await import("../src/scripts/rolltables/tables/token-rewards.js");
  const { LootChatCard } = await import("../src/scripts/rolltables/tables/loot/loot-chat-card.js");
  const base = { isToken: false, balance: 100, items: [], system: { details: { cr: 0.25 } } };
  function makeToken(id) {
    return {
      id,
      name: id,
      uuid: `Scene.here.Token.${id}`,
      actor: base,
      actorLink: true,
      updates: 0,
      async update(changes) {
        assert.deepEqual(changes, { actorLink: false });
        this.updates++;
        this.actorLink = false;
        if (id !== "failed") this.actor = { ...base, items: [], token: this, isToken: true };
      },
    };
  }
  const docs = ["first", "failed", "second", "untouched"].map(makeToken);
  await docs[2].update({ actorLink: false });
  docs[2].actor.system = { details: { cr: 17 } };
  const before = [globalThis.canvas, globalThis.ChatMessage, globalThis.ui];
  t.after(() => {
    [globalThis.canvas, globalThis.ChatMessage, globalThis.ui] = before;
  });
  globalThis.canvas = {
    scene: { tokens: new Map(docs.map((doc) => [doc.id, doc])) },
    tokens: { controlled: docs.slice(0, 3).map((document) => ({ document })) },
  };
  globalThis.ChatMessage = { getSpeaker: ({ token }) => ({ token: token.id }) };
  const errors = [];
  globalThis.ui = { notifications: { error: (message) => errors.push(message) } };
  t.mock.method(console, "error", () => {});
  const totalsRolled = [2, 4, 6];
  const challengeRatings = [];
  t.mock.method(BetterRollTable.prototype, "initialize", async () => {});
  t.mock.method(BetterRollTable.prototype, "betterRoll", async function () {
    challengeRatings.push(this.options.roll);
    const amount = totalsRolled.shift();
    return { results: [{ type: 0, text: "Blade" }], rowCurrencies: [{ unit: "gp", formula: String(amount) }] };
  });
  t.mock.method(ItemPiles, "_convertResultsToStackedItems", async () => ["Blade"]);
  t.mock.method(ItemPiles, "addItems", async (actor, items) => {
    assert.equal(actor.isToken, true);
    actor.items.push(...items);
  });
  t.mock.method(ItemPiles, "addCurrencies", async (actor, money) => {
    assert.equal(actor.isToken, true);
    actor.balance += parseInt(money);
  });
  const cards = [];
  t.mock.method(LootChatCard.prototype, "createChatCard", function () {
    cards.push([this.speaker.token, this.currencyData.gp]);
  });
  const targetTable = {
    ...table,
    testUserPermission: () => true,
    getFlag: (_id, flag) => (flag === FLAGS.GENERIC_TOKEN_ROLL_PATH ? "system.details.cr" : undefined),
  };
  await populateSceneTokens(targetTable);
  assert.deepEqual(challengeRatings, ["0", "0", "17"]);
  assert.deepEqual(cards, [
    ["first", 2],
    ["second", 6],
  ]);
  assert.deepEqual(
    docs.map((doc) => doc.updates),
    [1, 1, 1, 0],
  );
  assert.deepEqual(
    docs.map((doc) => doc.actor.balance),
    [102, 100, 106, 100],
  );
  assert.deepEqual(
    docs.map((doc) => doc.actor.items),
    [["Blade"], [], ["Blade"], []],
  );
  assert.equal(errors.length, 1);
  const untouched = docs[3];
  const restock = { topUp: false, includeCurrency: false };
  const options = { displayChat: false };
  delete base.system.details.cr;
  await populateSceneTokens(targetTable, [untouched], options, restock);
  assert.equal(errors.length, 2);
  assert.equal(challengeRatings.length, 3);
  assert.equal(untouched.actorLink, true);
  base.system.details.cr = 1;
  BetterRollTable.prototype.betterRoll.mock.mockImplementation(async () => {
    throw new Error("Draw failed");
  });
  await populateSceneTokens(targetTable, [untouched], options, restock);
  assert.equal(errors.length, 3);
  assert.equal(untouched.actorLink, true);
  BetterRollTable.prototype.betterRoll.mock.mockImplementation(async () => ({ results: [] }));
  ItemPiles._convertResultsToStackedItems.mock.mockImplementation(async () => []);
  await populateSceneTokens(targetTable, [untouched], options, restock);
  assert.equal(errors.length, 3);
  assert.equal(untouched.updates, 0);
});

test("the public restock action checks the GM, explicit selection and table before opening the dialog", async (t) => {
  const { default: api } = await import(new URL("../src/scripts/rolltables/api.js", import.meta.url).href);
  const { game, foundry } = globalThis;
  const original = [game.user.isGM, globalThis.canvas, globalThis.ui, foundry.utils.fromUuid];
  t.after(() => {
    [game.user.isGM, globalThis.canvas, globalThis.ui, foundry.utils.fromUuid] = original;
  });
  const token = { id: "one", uuid: "Scene.test.Token.one", actor: {} };
  const sceneTokens = new Map([[token.id, token]]);
  globalThis.canvas = { scene: { tokens: sceneTokens }, tokens: { controlled: [{ document: token }] } };
  const warn = t.mock.fn();
  globalThis.ui = { notifications: { warn } };
  const unreadable = { documentName: "RollTable", testUserPermission: () => false };
  const resolveTable = t.mock.fn(async () => unreadable);
  foundry.utils.fromUuid = resolveTable;
  const tableUuid = "Compendium.example.stock.RollTable.one";

  game.user.isGM = false;
  await api.openTokenRestock({ tableUuid });
  assert.equal(warn.mock.callCount(), 0);
  game.user.isGM = true;
  await api.openTokenRestock({ tokens: [], tableUuid });
  assert.equal(resolveTable.mock.callCount(), 0);
  assert.equal(warn.mock.calls.at(-1).arguments[0], `${MODULE_ID}.TokenRewards.Select`);
  await api.openTokenRestock({ tableUuid });
  assert.deepEqual(resolveTable.mock.calls[0].arguments, [tableUuid, { strict: false }]);
  assert.equal(warn.mock.calls.at(-1).arguments[0], `${MODULE_ID}.TokenRewards.DropFailed`);

  // The token is replaced while a compendium document is loading.
  foundry.utils.fromUuid = async () => {
    sceneTokens.set(token.id, { ...token });
    return { documentName: "RollTable", testUserPermission: () => true };
  };
  await api.openTokenRestock({ tokens: token, tableUuid });
  assert.equal(warn.mock.calls.at(-1).arguments[0], `${MODULE_ID}.TokenRewards.TargetChanged`);
});

test("Item Piles intercepts only GM RollTable drops and registers one handler per panel", async (t) => {
  const { game, foundry } = globalThis;
  const { registerItemPilesRestock } = await import("../src/scripts/rolltables/tables/token-restock-dialog.js");
  const hooks = new Map();
  const previous = {
    hooks: globalThis.Hooks,
    ux: foundry.applications.ux,
    fromUuid: foundry.utils.fromUuid,
    ui: globalThis.ui,
    gm: game.user.isGM,
  };
  t.after(() => {
    globalThis.Hooks = previous.hooks;
    foundry.applications.ux = previous.ux;
    foundry.utils.fromUuid = previous.fromUuid;
    globalThis.ui = previous.ui;
    game.user.isGM = previous.gm;
  });
  const resolve = t.mock.fn(async () => null);
  const warn = t.mock.fn();
  foundry.utils.fromUuid = resolve;
  foundry.applications.ux = { TextEditor: { implementation: { getDragEventData: (event) => event.data } } };
  globalThis.Hooks = { on: (name, fn) => hooks.set(name, fn) };
  globalThis.ui = { notifications: { warn } };
  registerItemPilesRestock();
  for (const app of ["MerchantApp", "ItemPileInventoryApp", "VaultApp"]) {
    const listeners = new Map();
    const panel = {
      addEventListener(name, fn, capture) {
        assert.ok(!listeners.has(name));
        listeners.set(name, { fn, capture });
      },
    };
    const render = hooks.get("render" + app);
    const window = { element: [panel] };
    const detachedTemplate = [{}];
    render(window, detachedTemplate);
    render(window, detachedTemplate);
    const drop = listeners.get("drop");
    assert.equal(drop.capture, true);
    const stop = t.mock.fn();
    const event = {
      preventDefault: t.mock.fn(),
      stopImmediatePropagation: stop,
      data: { type: "Item", uuid: "Item.x" },
    };
    drop.fn(event);
    event.data = { type: "RollTable", uuid: "Compendium.pack.tables.RollTable.x" };
    game.user.isGM = false;
    drop.fn(event);
    assert.equal(stop.mock.callCount(), 0);
    game.user.isGM = true;
    drop.fn(event);
    assert.equal(stop.mock.callCount(), 1);
    assert.equal(event.preventDefault.mock.callCount(), 1);
  }
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(resolve.mock.callCount(), 3);
  assert.equal(warn.mock.callCount(), 3);
});

test("token table suggestions include the named parent and direct inventory children, with recent choices scoped to the recipient", async (t) => {
  const { restockTableChoices, rememberRestockTable } =
    await import("../src/scripts/rolltables/tables/token-restock-tables.js");
  const { game, foundry } = globalThis;
  const makeTable = (uuid, name, type, results = []) => ({
    uuid,
    name,
    documentName: "RollTable",
    flags: flags({ [FLAGS.TABLE_TYPE_KEY]: type }),
    results,
    testUserPermission: () => true,
    getFlag: () => undefined,
  });
  const link = (documentUuid) => ({ type: "document", documentUuid });
  const supplies = makeTable("RollTable.tools", "Attrezzi", "loot");
  const parts = makeTable("Compendium.lab.drops.RollTable.parts", "Corteccia", "harvest");
  const story = makeTable("RollTable.story", "Falegname", "story");
  const parent = makeTable("RollTable.carpenter", "brt-better | Falegname", "none", [
    link(supplies.uuid),
    link(parts.uuid),
    link(story.uuid),
    link(supplies.uuid),
    link("RollTable.carpenter"),
    link("RollTable.gone"),
  ]);
  const wolf = makeTable("Compendium.lab.drops.RollTable.wolf", "brt-harvest | Lupo", "harvest");
  const textOnly = makeTable("RollTable.text", "Falegname", "none", [{ type: "text", name: "Una storia" }]);
  const privateTable = { ...story, uuid: "RollTable.private", flags: supplies.flags, testUserPermission: () => false };
  const docs = new Map([parent, supplies, parts, story, wolf, textOnly, privateTable].map((doc) => [doc.uuid, doc]));
  const before = [game.tables, game.packs, game.itempiles.API, foundry.utils.parseUuid, foundry.utils.fromUuid];
  t.after(() => {
    [game.tables, game.packs, game.itempiles.API, foundry.utils.parseUuid, foundry.utils.fromUuid] = before;
  });
  game.tables = new Map([parent, supplies, story, textOnly, privateTable].map((doc) => [doc.uuid, doc]));
  game.packs = new Map([
    [
      "lab.drops",
      {
        visible: true,
        documentName: "RollTable",
        getUuid: (id) => `Compendium.lab.drops.RollTable.${id}`,
        getIndex: async () =>
          [parts, wolf].map((doc) => ({ _id: doc.uuid.split(".").pop(), name: doc.name, flags: doc.flags })),
      },
    ],
  ]);
  game.itempiles.API = { getActorFlagData: () => ({}) };
  foundry.utils.parseUuid = (uuid) => ({ type: uuid.split(".").at(-2) });
  foundry.utils.fromUuid = async (uuid) => docs.get(uuid);
  const carpenter = { name: "Ada la Falegname", actor: { name: "Paesana" } };
  const tables = await restockTableChoices(carpenter, null, true);
  assert.deepEqual(
    tables.groups[0].docs.map(({ table, child }) => [table.uuid, !!child]),
    [
      [parent.uuid, false],
      [supplies.uuid, true],
      [parts.uuid, true],
    ],
  );
  assert.ok([story, privateTable, textOnly].every((doc) => !tables.tables.has(doc.uuid)));
  rememberRestockTable(carpenter, true, parts.uuid, tables.category);
  const next = await restockTableChoices({ name: "Bruno il Falegname", actor: { name: "Paesano" } }, null, true);
  assert.equal(next.groups[0].docs[0].table, parts);
  const monster = await restockTableChoices({ name: "Luppo", actor: { name: "Luppo" } }, null, false);
  assert.equal(monster.groups[0].docs[0].table, wolf);

  const pack = game.packs.get("lab.drops");
  pack.title = "Drops";
  const packedParent = makeTable("Compendium.lab.drops.RollTable.vendor", "Falegname", "better", [link(parts.uuid)]);
  const untyped = makeTable("Compendium.lab.drops.RollTable.gear", "Equipaggiamento", "none", [link("Item.hammer")]);
  const prose = makeTable("Compendium.lab.drops.RollTable.prose", "Racconto", "none", [{ type: "text", name: "Fine" }]);
  const portrait = makeTable("RollTable.portrait", "Portraits", "none", [link("Actor.smith")]);
  const atlas = makeTable("Compendium.lab.drops.RollTable.atlas", "Atlas", "none", [link("Scene.forge")]);
  game.tables.set(portrait.uuid, portrait);
  const catalog = [packedParent, parts, wolf, untyped, prose, atlas];
  for (const doc of catalog) docs.set(doc.uuid, doc);
  pack.getIndex = async ({ fields }) =>
    catalog.map((doc) => ({
      _id: doc.uuid.split(".").pop(),
      name: doc.name,
      flags: doc.flags,
      results: fields.includes("results.documentUuid") ? doc.results : undefined,
    }));
  const load = t.mock.fn(async (uuid) => docs.get(uuid));
  foundry.utils.fromUuid = load;
  const configured = [{ uuid: wolf.uuid, timesToRoll: "2d4" }];
  game.itempiles.API.getActorFlagData = () => ({ tablesForPopulate: configured });
  const withoutLootType = await restockTableChoices([carpenter], null, true);
  assert.ok(!withoutLootType.tables.has(portrait.uuid));
  assert.ok(!withoutLootType.tables.has(atlas.uuid));
  game.itempiles.API.ITEM_CLASS_LOOT_TYPE = "loot";
  const choices = await restockTableChoices([carpenter], null, true);
  assert.ok(choices.tables.has(portrait.uuid));
  assert.ok(choices.tables.has(atlas.uuid));
  const suggested = choices.groups.filter((group) => group.label.includes("Suggested"));
  assert.ok(choices.groups.some((group) => group.label.includes("Configured") && group.docs[0].table === wolf));
  assert.deepEqual(
    suggested.map((group) => group.docs[0].table.uuid),
    [parent.uuid, packedParent.uuid],
  );
  assert.deepEqual(
    suggested[1].docs.map(({ table }) => table.uuid),
    [packedParent.uuid, parts.uuid],
  );
  assert.ok(
    choices.groups.find((group) => group.label === "Drops").docs.some(({ table }) => table.uuid === untyped.uuid),
  );
  assert.ok(!choices.tables.has(prose.uuid));
  assert.ok(!load.mock.calls.some((call) => call.arguments[0] === untyped.uuid));
  configured[0].uuid = "RollTable.missing";
  game.tables.clear();
  const packOnly = await restockTableChoices([carpenter], null, true);
  assert.equal(packOnly.groups.find((group) => group.label.includes("Suggested")).docs[0].table, packedParent);
  assert.ok(packOnly.tables.has(untyped.uuid));
  assert.deepEqual(configured, [{ uuid: "RollTable.missing", timesToRoll: "2d4" }]);
  assert.equal(game.tables.size, 0);

  game.tables.set(supplies.uuid, supplies);
  supplies.flags.tagger = { tags: ["Falegname", "legno", "legno:blu"] };
  packedParent.flags.tagger = { tags: ["FALEGNAME"] };
  wolf.flags.tagger = { tags: ["bosco"] };
  const aldo = {
    name: "Aldo",
    flags: { tagger: { tags: " legno, legno/blu" } },
    actor: { prototypeToken: { flags: { tagger: { tags: ["falegname"] } } } },
  };
  const bruno = { name: "Bruno", actor: { flags: { tagger: { tags: ["BOSCO"] } } } };
  const tagged = await restockTableChoices([aldo, bruno], null, false);
  const groupSearch = t.mock.method(pack, "getIndex");
  const vendorChoices = await tagged.forTargets([aldo], true);
  const wolfChoices = await tagged.forTargets([bruno], false);
  assert.deepEqual(vendorChoices.sharedTags.get(supplies.uuid), ["Falegname", "legno"]);
  assert.deepEqual(vendorChoices.sharedTags.get(packedParent.uuid), ["FALEGNAME"]);
  assert.equal(vendorChoices.sharedTags.has(wolf.uuid), false);
  assert.deepEqual(wolfChoices.sharedTags.get(wolf.uuid), ["bosco"]);
  assert.equal(wolfChoices.sharedTags.has(supplies.uuid), false);
  assert.deepEqual(
    vendorChoices.groups.filter(({ label }) => label.includes("SharedTags")).map(({ docs }) => docs[0].table.uuid),
    [supplies.uuid, packedParent.uuid],
  );
  assert.equal(groupSearch.mock.callCount(), 0);
});

test("the restock notice identifies only native inventory links for the chosen target and link mode", async (t) => {
  const { foundry, game } = globalThis;
  const { describeTokenInventoryLinks } = await import("../src/scripts/rolltables/tables/token-restock-tables.js");
  const uuids = [];
  const before = foundry.utils.fromUuid;
  t.after(() => (foundry.utils.fromUuid = before));
  foundry.utils.fromUuid = async (uuid) => {
    uuids.push(uuid);
    if (uuid === "Compendium.old.pack.RollTable.missing") throw Error("missing pack");
    return { documentName: "RollTable", name: uuid === "RollTable.world" ? "Mercato" : "Erbe" };
  };
  t.mock.method(game.i18n, "format", (_key, { tables, uuid }) => tables ?? `Unavailable (${uuid})`);
  t.mock.method(game.itempiles.API, "getActorFlagData", () => ({
    tablesForPopulate: [{ uuid: "RollTable.global-default" }],
  }));
  const world = { id: "world", timesToRoll: "2d4" };
  const local = [{ uuid: "RollTable.herbs" }, { uuid: "Compendium.old.pack.RollTable.missing" }];
  const actor = { getFlag: () => [{ uuid: "RollTable.brt-list" }] };
  const targets = [
    {
      uuid: "one",
      actorLink: true,
      actor: { flags: { "item-piles": { data: { tablesForPopulate: [world, world] } } } },
      flags: { "item-piles": { data: { tablesForPopulate: local } } },
    },
    { uuid: "two", actorLink: false, flags: { "item-piles": { data: { tablesForPopulate: world } } } },
    { uuid: "three", actorLink: true, actor },
  ];
  const original = JSON.stringify(targets);
  const notices = await describeTokenInventoryLinks(targets);
  assert.deepEqual(notices.get("one"), {
    linked: "Mercato",
    unlinked: "Erbe, Unavailable (Compendium.old.pack.RollTable.missing)",
  });
  assert.deepEqual(notices.get("two"), { linked: "Mercato", unlinked: "Mercato" });
  assert.deepEqual(notices.get("three"), { linked: "", unlinked: "" });
  assert.deepEqual(uuids.sort(), ["Compendium.old.pack.RollTable.missing", "RollTable.herbs", "RollTable.world"]);
  assert.equal(JSON.stringify(targets), original);
});

test("top-up counts all stock from the same UUID, honours commercial names and never reduces excess stock", async (t) => {
  const { planTokenStock } = await import("../src/scripts/rolltables/tables/token-stock.js");
  t.mock.method(ItemPiles, "hasItemQuantity", (item) => item.qty != null);
  t.mock.method(ItemPiles, "getItemQuantity", (item) => item.qty);
  t.mock.method(ItemPiles, "findSimilarItem", (items, item, { returnOne = true } = {}) => {
    const matches = items.filter((owned) => owned.name === item.name);
    return returnOne ? matches[0] : matches;
  });
  const source = "Compendium.lab.herbs.Item.a";
  const item = { name: "Royal tonic", qty: 3, flags: flags({ [FLAGS.GENERIC_RESULT_UUID]: source }) };
  const stock = [
    { id: "p1", name: "Healing potion", qty: 1, _stats: { compendiumSource: source } },
    { id: "p2", name: "Old tonic", qty: 1, flags: flags({ [FLAGS.GENERIC_RESULT_UUID]: source }) },
  ];
  const plan = (topUp) => planTokenStock({ items: stock }, [item], topUp);
  assert.deepEqual(plan(true), [{ item: { ...item, _id: "p1" }, quantity: 1 }]);
  assert.equal(plan(false)[0].quantity, 3);
  stock[1].qty = 3;
  assert.deepEqual(plan(true), []);
  stock.length = 0;
  stock.push({ id: "foreign", name: item.name, qty: 10, flags: flags({ [FLAGS.GENERIC_RESULT_UUID]: "Item.other" }) });
  assert.throws(() => plan(true), /Conflict/);
  assert.equal(stock[0].qty, 10);
  const legacy = { name: item.name, id: "legacy", qty: 1 };
  const otherSource = { ...item, flags: flags({ [FLAGS.GENERIC_RESULT_UUID]: "Item.other" }) };
  assert.throws(() => planTokenStock({ items: [legacy] }, [item, otherSource], true), /Conflict/);
  assert.equal(item._id, undefined);
});

test("commercial variants share a source but keep separate chat rows, new item IDs and top-up targets", async (t) => {
  const { game } = globalThis;
  const { planTokenStock } = await import("../src/scripts/rolltables/tables/token-stock.js");
  const before = [globalThis.Item, globalThis.RollTable, game.itempiles.API];
  t.after(() => {
    [globalThis.Item, globalThis.RollTable, game.itempiles.API] = before;
  });
  globalThis.Item = class {};
  globalThis.RollTable = class {};
  game.itempiles.API = {
    ...game.itempiles.API,
    ITEM_QUANTITY_ATTRIBUTE: "system.quantity",
    findSimilarItem(items, data, { returnOne }) {
      const matches = items.filter((i) => (data._id && i._id === data._id) || i.name === data.name);
      return returnOne ? matches[0] : matches;
    },
  };
  const uuid = "Compendium.shop.gear.Item.spear";
  function variant(name) {
    return {
      type: 1,
      documentUuid: uuid,
      flags: flags({
        [FLAGS.GENERIC_RESULT_UUID]: uuid,
        [FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: "Spear",
        [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: name,
      }),
    };
  }
  const dawn = variant("Dawn");
  const dusk = variant("Dusk");
  const items = new Map(
    [dawn, dusk].map((r) => [
      r,
      {
        _id: "spear",
        name: r.flags[MODULE_ID][FLAGS.GENERIC_RESULT_CUSTOM_NAME],
        flags: r.flags,
        system: { quantity: 1 },
      },
    ]),
  );
  const rows = [dawn, dusk, dawn];
  assert.deepEqual(
    ItemPiles.stackTableResults(rows).map((r) => r.quantity),
    [2, 1],
  );
  const stock = await ItemPiles._convertResultsToStackedItems(rows, { preserveSources: true }, items);
  assert.deepEqual(
    stock.map((i) => [i.name, i.system.quantity, i._id]),
    [
      ["Dawn", 2, undefined],
      ["Dusk", 1, undefined],
    ],
  );
  const owned = { ...stock[0], id: "owned-dawn", name: "Renamed in inventory", system: { quantity: 1 } };
  const increments = planTokenStock({ items: [owned] }, stock, true);
  assert.deepEqual(
    increments.map((x) => [x.item.name, x.quantity, x.item._id]),
    [
      ["Dawn", 1, owned.id],
      ["Dusk", 1, undefined],
    ],
  );
});

test("restock rolls once per shared actor or independently after unlink, with opt-in currency and pile conversion", async (t) => {
  const { game } = globalThis;
  const { populateSceneTokens, preserveLocalPopulationTables } =
    await import("../src/scripts/rolltables/tables/token-rewards.js");
  const { LootChatCard } = await import("../src/scripts/rolltables/tables/loot/loot-chat-card.js");
  const base = { id: "beast", uuid: "Actor.beast", items: [], flags: {} };
  const tokens = ["first", "second", "third"].map((id) => ({
    id,
    name: id,
    uuid: `Scene.s.Token.${id}`,
    actorId: base.id,
    actor: base,
    actorLink: true,
    async update(changes) {
      assert.equal(changes.actorLink, false);
      if ("flags.item-piles.data.tablesForPopulate" in changes) {
        assert.equal(getProperty(this, "flags.item-piles.data.tablesForPopulate"), undefined);
        setProperty(
          this,
          "flags.item-piles.data.tablesForPopulate",
          changes["flags.item-piles.data.tablesForPopulate"],
        );
      }
      this.actorLink = false;
      this.actor = { items: [...base.items], token: this, isToken: true };
    },
  }));
  const [first, second, third] = tokens;
  const originals = [globalThis.canvas, globalThis.ui, globalThis.ChatMessage];
  const originalActors = game.actors;
  const originalApi = game.itempiles.API;
  t.after(() => {
    [globalThis.canvas, globalThis.ui, globalThis.ChatMessage] = originals;
    game.actors = originalActors;
    game.itempiles.API = originalApi;
  });
  globalThis.canvas = {
    scene: { tokens: new Map(tokens.map((token) => [token.id, token])) },
    tokens: { controlled: [] },
  };
  const warnings = [];
  game.actors = new Map([[base.id, base]]);
  globalThis.ui = { notifications: { warn: (k) => warnings.push(k), error: assert.fail } };
  globalThis.ChatMessage = { getSpeaker: ({ token }) => ({ token: token.id }) };
  t.mock.method(BetterRollTable.prototype, "initialize", async () => {});
  const rolls = t.mock.method(BetterRollTable.prototype, "betterRoll", async () => ({
    results: [{ type: 0, text: "/currency 4gp" }],
  }));
  const herb = { name: "Herb" };
  t.mock.method(ItemPiles, "_convertResultsToStackedItems", async () => [herb]);
  t.mock.method(ItemPiles, "findSimilarItem", () => []);
  t.mock.method(ItemPiles, "hasItemQuantity", () => false);
  const money = t.mock.fn();
  const sharedTables = [{ uuid: "RollTable.herbs", timesToRoll: "2d4", addAll: true, items: { leaf: "1d6" } }];
  const localTables = [{ uuid: "RollTable.tools", timesToRoll: 2, customCategory: "Wood" }];
  const itemPileData = (doc) => getProperty(doc, "flags.item-piles.data") ?? {};
  const conversion = t.mock.fn(async (docs, { pileSettings, tokenSettings }) => {
    const data = { tablesForPopulate: [{ uuid: "RollTable.default" }], ...pileSettings };
    if (docs[0].actorLink) setProperty(base, "flags.item-piles.data", structuredClone(data));
    for (const token of docs) {
      const changes = structuredClone(tokenSettings ?? {});
      setProperty(changes, "flags.item-piles.data", structuredClone(data));
      preserveLocalPopulationTables(token, changes);
      assert.deepEqual(changes.flags[MODULE_ID] ?? {}, {});
      setProperty(token, "flags.item-piles.data", itemPileData(changes));
    }
    return docs.map((token) => token.uuid);
  });
  const addItems = t.mock.fn(async (actor, items) => {
    actor.items.push(...items.map((entry) => entry.item));
    return items;
  });
  game.itempiles.API = {
    ...originalApi,
    addItems,
    addCurrencies: money,
    getActorFlagData: (token) => itemPileData(token.actorLink ? base : token),
    turnTokensIntoItemPiles: conversion,
  };
  const cards = [];
  t.mock.method(LootChatCard.prototype, "createChatCard", function () {
    cards.push([this.speaker.token, this.currencyData]);
  });
  const doc = { ...table, testUserPermission: () => true };
  const worldActors = new Map(tokens.map((token) => [token.uuid, base.uuid]));
  const config = { topUp: false, includeCurrency: false, worldActors };
  setProperty(base, "flags.item-piles.data.tablesForPopulate", sharedTables);
  setProperty(second, "flags.item-piles.data.tablesForPopulate", localTables);
  await populateSceneTokens(doc, [], {}, config);
  assert.equal(rolls.mock.callCount(), 0);
  await populateSceneTokens(doc, tokens, {}, config);
  assert.equal(rolls.mock.callCount(), 1);
  assert.deepEqual(cards, [["first", {}]]);
  assert.deepEqual(base.items, [herb]);
  assert.ok(tokens.every((token) => token.actorLink));
  assert.equal(money.mock.callCount(), 0);
  assert.equal(conversion.mock.callCount(), 0);
  assert.deepEqual(itemPileData(base).tablesForPopulate, sharedTables);
  assert.deepEqual(itemPileData(second).tablesForPopulate, localTables);

  const conversions = new Map(tokens.map((token) => [token.uuid, "extension-type"]));
  await populateSceneTokens(doc, [second, first, third], {}, { ...config, conversions, includeCurrency: true });
  assert.deepEqual(money.mock.calls[0].arguments, [base, "4gp"]);
  assert.deepEqual(conversion.mock.calls[0].arguments[0], [second, first, third]);
  assert.deepEqual(conversion.mock.calls[0].arguments[1].pileSettings, {
    type: "extension-type",
    tablesForPopulate: sharedTables,
  });
  assert.deepEqual(itemPileData(base).tablesForPopulate, sharedTables);
  assert.deepEqual(itemPileData(second).tablesForPopulate, localTables);
  assert.deepEqual(cards[1], ["second", { gp: 4 }]);

  await third.update({ actorLink: false });
  first.flags = {};
  await populateSceneTokens(
    doc,
    tokens,
    {},
    {
      conversions: new Map([
        [first.uuid, "container"],
        [second.uuid, "vault"],
      ]),
      includeCurrency: true,
    },
  );
  assert.equal(rolls.mock.callCount(), 5);
  assert.ok(tokens.every((token) => token.actorLink === false));
  assert.equal(money.mock.callCount(), 4);
  for (const [i, token] of tokens.entries()) {
    assert.deepEqual(money.mock.calls[i + 1].arguments, [token.actor, "4gp"]);
    assert.equal(token.actor.items.length, 3);
  }
  assert.deepEqual(base.items, [herb, herb]);
  assert.deepEqual(conversion.mock.calls[1].arguments, [
    [first],
    { pileSettings: { type: "container", tablesForPopulate: sharedTables } },
  ]);
  assert.deepEqual(conversion.mock.calls[2].arguments, [
    [second],
    { pileSettings: { type: "vault", tablesForPopulate: localTables } },
  ]);
  assert.deepEqual(itemPileData(first).tablesForPopulate, sharedTables);
  assert.deepEqual(itemPileData(second).tablesForPopulate, localTables);
  assert.equal(conversion.mock.callCount(), 3);
  assert.equal(warnings.length, 1);

  const { BRTHarvestHelpers } = await import("../src/scripts/rolltables/tables/harvest/harvest-helpers.js");
  const harvest = { ...doc, getFlag: (_module, key) => (key === FLAGS.TABLE_TYPE_KEY ? "harvest" : undefined) };
  const onRestocked = t.mock.fn();
  const assignments = {
    tablesByToken: new Map([
      [second.uuid, harvest],
      [third.uuid, harvest],
    ]),
    onRestocked,
  };
  const options = { displayChat: false, rollAsTableType: "loot" };
  const harvestCheck = t.mock.method(BRTHarvestHelpers, "rollFromSheet", async () => undefined);
  await populateSceneTokens(doc, tokens, options, assignments);
  assert.equal(rolls.mock.callCount(), 8);
  assert.deepEqual(
    onRestocked.mock.calls.map(({ arguments: [token, source] }) => [token.id, source === harvest]),
    [
      ["first", false],
      ["second", true],
      ["third", true],
    ],
  );
  assert.deepEqual(
    rolls.mock.calls.slice(-3).map((call) => [call.this.rollAsTableType, call.this.options.dc]),
    [
      ["loot", undefined],
      ["harvest", undefined],
      ["harvest", undefined],
    ],
  );
  assert.equal(harvestCheck.mock.callCount(), 0);
});

test("compendium links resolve by current document ID, tolerate name-only legacy rows and never merge different packs", async () => {
  const entries = [
    { _id: "a", name: "Sword +1" },
    { _id: "b", name: "Sword +2" },
  ];
  globalThis.game.packs.set("world.weapons", {
    getDocument: async (id) => entries.find((e) => e._id === id),
    getIndex: async () => entries,
  });
  const row = {
    type: 2,
    documentCollection: "world.weapons",
    documentId: "b",
    text: "Sword +2",
    flags: flags({ [FLAGS.GENERIC_RESULT_UUID]: "Item.stale" }),
  };
  assert.equal(await BRTBetterHelpers.retrieveDocumentFromResult(row), entries[1]);
  assert.equal(
    await BRTBetterHelpers.retrieveDocumentFromResult({ type: 2, collection: "world.weapons", text: "Sword +2" }),
    entries[1],
  );
  assert.deepEqual(
    ItemPiles.stackTableResults([row, row, { ...row, documentCollection: "world.other" }]).map((r) => r.quantity),
    [2, 1],
  );
  assert.equal(row.quantity, undefined);
});

test("nested encounter draws expand the quantity on each level and leave the parent roll override in place", async (t) => {
  const link = (collection, id, qty) => ({
    type: 1,
    documentCollection: collection,
    documentId: id,
    flags: flags({ [FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY]: qty }),
  });
  const npc = { documentName: "Actor", uuid: "Actor.wolf" };
  const child = {
    ...table,
    documentName: "RollTable",
    results: [link("Actor", "wolf", "1d4"), link("Actor", "wolf", 0)],
  };
  globalThis.game.collections.set("Actor", new Map([["wolf", npc]]));
  globalThis.game.collections.set("RollTable", new Map([["encounter", child]]));
  t.mock.method(BetterRollTable.prototype, "initialize", async () => {});
  const calls = [];
  const childRoll = { total: 4, dice: [{ faces: 6 }] };
  const quantityRoll = { total: 3, dice: [{ faces: 4 }] };
  const originalCreate = TestRoll.create.bind(TestRoll);
  t.mock.method(TestRoll, "create", (formula) =>
    formula === "1d4" ? { evaluate: async () => quantityRoll } : originalCreate(formula),
  );
  t.mock.method(BetterRollTable.prototype, "drawMany", function (amount, options) {
    calls.push([amount, this.options.roll, options.recursive]);
    return {
      roll: this.table === child ? childRoll : { total: 1, dice: [{ faces: 20 }] },
      results: this.table.results,
    };
  });
  const outer = new BetterRollTable(
    { ...table, results: [link("RollTable", "encounter", 2)] },
    { roll: "99", rollAsTableType: "better" },
  );
  const additionalRolls = [];
  const { results } = await outer.rollManyOnTable(1, { additionalRolls });
  assert.deepEqual(additionalRolls, [childRoll, quantityRoll, childRoll, quantityRoll]);
  assert.equal(results.length, 6);
  assert.ok(results.every((r) => r.flags[MODULE_ID][FLAGS.GENERIC_RESULT_UUID] === "Actor.wolf"));
  assert.deepEqual(calls, [
    [1, "99", false],
    [1, null, false],
    [1, null, false],
  ]);
  assert.equal(outer.options.roll, "99");
  child.displayRoll = false;
  const concealed = [];
  outer.mainRoll = undefined;
  const privateDraw = await outer.rollManyOnTable(1, { additionalRolls: concealed });
  assert.equal(privateDraw.results.length, 6);
  assert.deepEqual(concealed, []);

  const packedChild = {
    ...child,
    pack: "lab.stock",
    uuid: "Compendium.lab.stock.RollTable.wolves",
    isOwner: true,
    formula: "",
  };
  const previousFromUuid = globalThis.fromUuid;
  t.after(() => (globalThis.fromUuid = previousFromUuid));
  globalThis.fromUuid = async (uuid) => (uuid === packedChild.uuid ? packedChild : null);
  const packedParent = new BetterRollTable(
    {
      ...table,
      isOwner: true,
      pack: "lab.stock",
      formula: "",
      results: [{ type: "document", documentUuid: packedChild.uuid, range: [1, 1] }],
    },
    {},
  );
  const roll = Object.assign(new TestRoll(), { total: 1, reroll: async () => roll });
  assert.deepEqual((await packedParent.roll({ roll, recursive: false })).results, packedParent.table.results);
  assert.equal((await packedParent.rollManyOnTable(1)).results.length, 3);
});

test("nested tables resolve their own percentage mode through multiple levels and honor explicit overrides", async (t) => {
  const { game } = globalThis;
  const normal = { ...table, results: [{ type: 0, id: "ordinary", range: [1, 1] }] };
  const percent = {
    ...normal,
    documentName: "RollTable",
    uuid: "RollTable.percent",
    flags: flags({ [FLAGS.GENERIC_USE_PERCENTAGE]: true }),
    results: [
      {
        type: 0,
        id: "rare",
        range: [2, 2],
        flags: flags({
          [FLAGS.GENERIC_RESULT_PERCENTAGE_LOW_VALUE]: 70,
          [FLAGS.GENERIC_RESULT_PERCENTAGE_HIGH_VALUE]: 80,
        }),
      },
    ],
  };
  const entry = { type: 1, documentCollection: "RollTable", documentId: "percent", range: [1, 1] };
  const outer = { ...normal, results: [entry] };
  const previous = game.collections;
  game.collections = new Map([["RollTable", new Map([["percent", percent]])]]);
  t.after(() => {
    game.collections = previous;
  });
  t.mock.method(BetterRollTable.prototype, "drawMany", function () {
    const total = this.options.usePercentage ? 750 : 1;
    return { roll: { total }, results: this.getResultsForRoll(total) };
  });
  const parent = new BetterRollTable(outer, {});
  await parent.initialize();
  assert.deepEqual(
    (await parent.betterRoll(1)).results.map((r) => r.id),
    ["rare"],
  );
  const nested = await parent.childRoller(percent);
  assert.equal((await nested.childRoller(normal)).options.usePercentage, false);
  for (const usePercentage of [false, true]) {
    const override = new BetterRollTable(outer, { usePercentage });
    await override.initialize();
    const child = await override.childRoller(percent);
    assert.equal(child.options.usePercentage, usePercentage);
    assert.equal((await child.childRoller(normal)).options.usePercentage, usePercentage);
  }
});

test("harvest checks can fail a DC of 99, accept equality, and use the selected D&D skill", () => {
  const row = {
    range: [1, 1],
    flags: flags({ [FLAGS.HARVEST_DC_VALUE_KEY]: 99, [FLAGS.HARVEST_RESULT_DYNAMIC_DC_VALUE]: "nat=15,arc=20" }),
  };
  const harvest = new BetterRollTable({ ...table, results: [row] }, { rollAsTableType: "harvest", dc: 0 });
  assert.deepEqual(harvest.getResultsForRoll(1), []);
  harvest.options.dc = 98;
  assert.deepEqual(harvest.getResultsForRoll(1), []);
  harvest.options.dc = 99;
  assert.deepEqual(harvest.getResultsForRoll(1), [row]);
  Object.assign(harvest.options, { useDynamicDc: true, skills: ["arc"], dc: 15 });
  assert.deepEqual(harvest.getResultsForRoll(1), []);
  harvest.options.skills = ["arc", "nat"];
  assert.deepEqual(harvest.getResultsForRoll(1), [row]);
});

test("GM restocking ignores static and dynamic Harvest checks on the selected table and its children", async () => {
  const row = {
    range: [1, 1],
    flags: flags({ [FLAGS.HARVEST_DC_VALUE_KEY]: 20, [FLAGS.HARVEST_RESULT_DYNAMIC_DC_VALUE]: "nat=20" }),
  };
  for (const dynamic of [false, true]) {
    const config = {
      [FLAGS.TABLE_TYPE_KEY]: "harvest",
      [FLAGS.HARVEST_DC_VALUE_KEY]: 5,
      [FLAGS.HARVEST_SKILL_VALUE_KEY]: "arc",
      [FLAGS.HARVEST_USE_DYNAMIC_DC]: dynamic,
    };
    const source = { ...table, results: [row], flags: flags(config), getFlag: (_module, key) => config[key] };
    const parent = new BetterRollTable(table, {}, true);
    await parent.initialize();
    const child = await parent.childRoller(source);
    const direct = new BetterRollTable(source, {}, true);
    await direct.initialize();
    for (const roller of [direct, child]) {
      assert.deepEqual(roller.getResultsForRoll(1), [row]);
      assert.deepEqual(roller.getResultsForRoll(2), []);
    }
    const character = new BetterRollTable(source, { dc: 5, skill: "nat" });
    await character.initialize();
    assert.deepEqual(character.getResultsForRoll(1), []);
  }
});

test("distinct percentage rolls consume only selected rows and honor macro overrides", async (t) => {
  t.mock.method(globalThis.Roll, "create", () => ({ evaluate: async () => ({ total: 250, options: {} }) }));
  const rows = ["a", "b"].map((id) => ({ id, type: 0 }));
  const doc = { ...table, results: rows, flags: flags({ [FLAGS.GENERIC_DISTINCT_RESULT]: true }) };
  const make = async (target, options) => {
    const roller = new BetterRollTable(target, { usePercentage: true, rollsAmount: 1, ...options });
    await roller.initialize();
    return roller;
  };
  const drawIds = async (roller) => (await roller.roll({ recursive: false })).results.map((r) => r.id);
  const saved = await make(doc);
  assert.deepEqual(saved.getResultsForRoll(250), rows);
  const first = await drawIds(saved);
  const second = await drawIds(saved);
  assert.deepEqual([...first, ...second].sort(), ["a", "b"]);
  assert.deepEqual(await drawIds(saved), []);

  const single = { ...doc, results: [rows[0]] };
  for (const [options, expectedSecond] of [
    [{ distinct: false }, ["a"]],
    [{ distinct: true }, []],
    [{ distinct: true, distinctKeepRolling: true }, ["a"]],
  ]) {
    const roller = await make(
      { ...single, flags: flags({ [FLAGS.GENERIC_DISTINCT_RESULT]: !options.distinct }) },
      options,
    );
    assert.deepEqual(await drawIds(roller), ["a"]);
    assert.deepEqual(await drawIds(roller), expectedSecond);
  }
});

test("nested restock selectors read the actor value only for tables that configure a path", async () => {
  const selector = {
    ...table,
    getFlag: (_module, flag) => (flag === FLAGS.GENERIC_TOKEN_ROLL_PATH ? "system.details.cr" : undefined),
  };
  const actor = { system: { details: { cr: 17 } } };
  const tokenRoll = (doc) => {
    const path = doc.getFlag(MODULE_ID, FLAGS.GENERIC_TOKEN_ROLL_PATH);
    return path ? String(getProperty(actor, path)) : null;
  };
  const root = new BetterRollTable(table, { roll: "2", rollsAmount: 1 }, true, tokenRoll);
  const child = await root.childRoller(selector);
  assert.equal(root.options.roll, "2");
  assert.equal(child.options.roll, "17");
  assert.equal((await child.childRoller(table)).options.roll, null);
  const ordinary = new BetterRollTable(table, { rollsAmount: 1 });
  assert.equal((await ordinary.childRoller(selector)).options.roll, null);
});

test("percentage draws keep hits and misses in the dice pool and never construct an empty formula", async (t) => {
  const sequence = [850, 350, 900, 850, 850, 101, 401];
  const config = globalThis.CONFIG;
  const previous = config.Dice;
  t.after(() => {
    config.Dice = previous;
    globalThis.Roll = TestRoll;
  });
  config.Dice = {
    termTypes: {
      PoolTerm: {
        fromRolls(rolls) {
          assert.ok(rolls.length, "an empty pool produces the invalid formula {}");
          return { rolls };
        },
      },
    },
  };
  globalThis.Roll = class extends TestRoll {
    static get defaultImplementation() {
      return this;
    }
    static create(formula) {
      if (formula === "0") return { evaluate: async () => ({ formula, total: 0, terms: [{}], options: {} }) };
      assert.equal(formula, "1d1000");
      return {
        evaluate: async () => {
          assert.ok(sequence.length, "unexpected reroll");
          return { formula, total: sequence.shift(), options: {} };
        },
      };
    }
    static fromTerms([pool]) {
      return { terms: [pool], options: {}, total: pool.rolls.reduce((sum, roll) => sum + roll.total, 0) };
    }
  };
  const row = {
    id: "spell",
    type: 0,
    flags: flags({
      [FLAGS.GENERIC_RESULT_PERCENTAGE_LOW_VALUE]: "10.1",
      [FLAGS.GENERIC_RESULT_PERCENTAGE_HIGH_VALUE]: 40,
    }),
  };
  const roller = new BetterRollTable({ ...table, results: [row] }, { usePercentage: true, rollsAmount: 3 });
  const mixed = await roller.betterRoll();
  assert.deepEqual(
    mixed.roll.terms[0].rolls.map((r) => r.total),
    [850, 350, 900],
  );
  assert.deepEqual(
    mixed.results.map((r) => r.id),
    ["spell"],
  );
  assert.equal(mixed.roll.options[MODULE_ID], undefined);
  const miss = await roller.betterRoll(1, { poolRolls: true });
  assert.equal(miss.roll.total, 850);
  assert.equal(miss.roll.options[MODULE_ID].percentageMiss, true);
  assert.deepEqual(miss.results, []);
  const batch = await roller.drawMany(3, { recursive: false });
  assert.deepEqual(
    batch.roll.terms[0].rolls.map((r) => r.total),
    [850, 101, 401],
  );
  assert.deepEqual(
    batch.results.map((r) => r.id),
    ["spell"],
  );
  assert.equal((await roller.drawMany(0)).roll.formula, "0");
  assert.equal(sequence.length, 0);
  const sourceRow = { ...row, uuid: "Compendium.world.loot.RollTable.gems.TableResult.gem", drawn: false };
  const pack = new BetterRollTable(
    {
      ...table,
      uuid: "Compendium.world.loot.RollTable.gems",
      documentName: "RollTable",
      flags: flags({ [FLAGS.GENERIC_USE_PERCENTAGE]: true }),
      pack: "world.loot",
      replacement: false,
      results: [sourceRow],
    },
    { usePercentage: true, rollsAmount: 3, resetTable: false },
  );
  sequence.push(350, 350);
  assert.equal((await pack.betterRoll()).results.length, 1);
  assert.equal((await pack.betterRoll()).results.length, 1);
  assert.equal(sequence.length, 0);
  assert.equal(sourceRow.drawn, false);
  const previousFromUuid = globalThis.fromUuid;
  t.after(() => {
    globalThis.fromUuid = previousFromUuid;
  });
  globalThis.fromUuid = async (uuid) => (uuid === pack.table.uuid ? pack.table : null);
  const link = { type: 1, documentUuid: pack.table.uuid };
  const parent = new BetterRollTable(table, {});
  t.mock.method(parent, "drawMany", () => ({ roll: { total: 1 }, results: [link, link] }));
  sequence.push(350);
  assert.equal((await parent.rollManyOnTable(1)).results.length, 1);
  assert.equal(sequence.length, 0);
});

test("Roll+ ignores duplicate clicks, releases the replacement footer after failure, and an observer never edits the table", async () => {
  const button = { disabled: false };
  let currentButton = button;
  const event = { preventDefault() {}, currentTarget: button };
  const doc = { testUserPermission: (_user, p) => p === "OBSERVER" };
  const sheet = { document: doc, isEditable: false, element: { querySelector: () => currentButton } };
  const gate = Promise.withResolvers();
  let draws = 0;
  const draw = () => {
    draws++;
    return gate.promise;
  };
  const first = rollFromSheet(sheet, event, "better", draw);
  await rollFromSheet(sheet, event, "better", draw);
  currentButton = { disabled: false };
  syncRollButton(sheet);
  assert.equal(currentButton.disabled, true);
  await rollFromSheet(sheet, { ...event, currentTarget: currentButton }, "better", draw);
  assert.equal(draws, 1);
  gate.reject(new Error("roll failed"));
  await assert.rejects(first, /roll failed/);
  assert.equal(button.disabled, false);
  assert.equal(currentButton.disabled, false);
  assert.equal(await rollFromSheet(sheet, event, "better", () => 7), 7);
  doc.testUserPermission = () => false;
  await rollFromSheet(sheet, event, "better", draw);
  assert.equal(draws, 1);
});

test("the wheel scrolls the sheet only at a results boundary, respecting nested controls and wheel units", () => {
  const content = { scrollHeight: 900, clientHeight: 300, scrollTop: 100 };
  const list = {
    scrollHeight: 600,
    clientHeight: 200,
    scrollTop: 250,
    closest: () => content,
    ownerDocument: { defaultView: { getComputedStyle: () => ({ lineHeight: "normal", fontSize: "16px" }) } },
  };
  function wheel(deltaY, options = {}) {
    let prevented = false;
    scrollPastResults({
      currentTarget: list,
      target: { closest: () => list },
      cancelable: true,
      deltaX: 0,
      deltaY,
      deltaMode: 0,
      DOM_DELTA_LINE: 1,
      DOM_DELTA_PAGE: 2,
      preventDefault() {
        prevented = true;
      },
      ...options,
    });
    return prevented;
  }
  assert.equal(wheel(20), false);
  list.scrollTop = 399.7;
  assert.equal(wheel(20), true);
  assert.equal(content.scrollTop, 120);
  for (const options of [
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
    { deltaX: 30 },
    { defaultPrevented: true },
    { cancelable: false },
    { target: { closest: () => ({}) } },
  ]) {
    assert.equal(wheel(20, options), false);
  }
  assert.equal(wheel(-1), false);
  list.scrollTop = 0;
  assert.equal(wheel(-2, { deltaMode: 1 }), true);
  assert.equal(content.scrollTop, 88);
  content.scrollTop = 350;
  assert.equal(wheel(-1, { deltaMode: 2 }), true);
  assert.equal(content.scrollTop, 50);
  content.scrollTop = 0;
  assert.equal(wheel(-20), false);
  content.scrollTop = 600;
  list.scrollTop = 400;
  assert.equal(wheel(20), false);
});

test("editing a table keeps its resized height while initial and explicit render sizes remain configurable", async (t) => {
  const { BetterRollTableSheet: Sheet } = await import(
    new URL("../src/scripts/rolltables/tables/rolltable-sheet.js", import.meta.url).href
  );
  const parent = globalThis.foundry.applications.sheets.RollTableSheet.prototype;
  parent._configureRenderOptions = (options) => ({ height: "auto", ...options.position });
  t.after(() => delete parent._configureRenderOptions);
  const sheet = Object.assign(new Sheet(), { position: { height: 320 } });
  assert.deepEqual(sheet._configureRenderOptions({}), { height: 320 });
  assert.deepEqual(sheet._configureRenderOptions({ position: { width: 720 } }), { width: 720, height: 320 });
  assert.deepEqual(sheet._configureRenderOptions({ position: { height: 500 } }), { height: 500 });
  assert.deepEqual(sheet._configureRenderOptions({ position: { height: "auto" } }), { height: "auto" });
  assert.deepEqual(sheet._configureRenderOptions({ isFirstRender: true }), { height: "auto" });
  sheet.position.height = "auto";
  assert.deepEqual(sheet._configureRenderOptions({}), { height: "auto" });
});

test("sheet restocking requires a controlled, owned token with an actor and the GM role", async (t) => {
  const { BetterRollTableSheet: Sheet } = await import("../src/scripts/rolltables/tables/rolltable-sheet.js");
  const { foundry, game } = globalThis;
  const parent = foundry.applications.sheets.RollTableSheet.prototype;
  const before = [globalThis.canvas, game.user.isGM, parent._preparePartContext];
  t.after(() => {
    [globalThis.canvas, game.user.isGM, parent._preparePartContext] = before;
  });
  parent._preparePartContext = (_part, context) => context;
  const sheet = Object.assign(new Sheet(), { document: { testUserPermission: () => true } });
  const button = async () => {
    const footer = await sheet._preparePartContext("footer", { buttons: [] }, {});
    return footer.buttons.find((entry) => entry.action === "brtPopulateTokens");
  };
  const controlled = [];
  globalThis.canvas = { ready: true, tokens: { controlled } };
  game.user.isGM = true;
  assert.equal((await button()).hidden, true);
  controlled.push({ document: { isOwner: false }, actor: {} }, { document: { isOwner: true }, actor: null });
  assert.equal((await button()).hidden, true);
  assert.equal(await Sheet.DEFAULT_OPTIONS.actions.brtPopulateTokens.call(sheet), undefined);
  controlled.push({ document: { isOwner: true }, actor: {} });
  assert.equal((await button()).hidden, false);
  globalThis.canvas.ready = false;
  assert.equal((await button()).hidden, true);
  globalThis.canvas.ready = true;
  game.user.isGM = false;
  assert.equal(await button(), undefined);
  assert.equal(await Sheet.DEFAULT_OPTIONS.actions.brtPopulateTokens.call(sheet), undefined);
});

test("the Foundry 14 footer dispatches Roll+ from the actual button and renders existing journal page links", async (t) => {
  const { BetterRollTableSheet: Sheet } = await import(
    new URL("../src/scripts/rolltables/tables/rolltable-sheet.js", import.meta.url).href
  );
  const parent = globalThis.foundry.applications.sheets.RollTableSheet.prototype;
  parent._preparePartContext = (_id, context) => context;
  parent._prepareResult = () => ({ documentLink: "parent link" });
  t.after(() => {
    delete parent._preparePartContext;
    delete parent._prepareResult;
  });
  const button = { disabled: false };
  const doc = { testUserPermission: (_user, level) => level === "OBSERVER" };
  const sheet = Object.assign(new Sheet(), {
    document: doc,
    isEditable: false,
    _onBetterRollTablesRoll(event, target) {
      return rollFromSheet(this, event, "better", () => target.disabled, target);
    },
  });
  const footer = await sheet._preparePartContext("footer", { buttons: [{ action: "drawResult" }] }, {});
  assert.deepEqual(
    footer.buttons.filter((b) => !b.hidden).map((b) => b.action),
    ["drawResult", "brtRollPlus"],
  );
  assert.deepEqual(
    footer.buttons.map((b) => b.tooltip),
    [
      "better-rolltables.TableActions.Draw",
      "better-rolltables.TableActions.RollPlus",
      "better-rolltables.TableActions.Restock",
    ],
  );
  const event = { preventDefault() {}, currentTarget: { disabled: true } };
  assert.equal(await Sheet.DEFAULT_OPTIONS.actions.brtRollPlus.call(sheet, event, button), true);
  assert.equal(button.disabled, false);
  doc.testUserPermission = () => false;
  assert.deepEqual((await sheet._preparePartContext("footer", { buttons: [] }, {})).buttons, []);

  const journal = { uuid: "JournalEntry.j" };
  const page = { documentName: "JournalEntryPage", parent: journal, toAnchor: () => ({ outerHTML: "page link" }) };
  const previous = globalThis.fromUuid;
  t.after(() => {
    globalThis.fromUuid = previous;
  });
  globalThis.fromUuid = async (uuid) => (uuid === "JournalEntry.j.JournalEntryPage.p" ? page : null);
  const result = { documentUuid: journal.uuid, getFlag: () => "JournalEntry.j.JournalEntryPage.p" };
  assert.equal((await sheet._prepareResult(result)).documentLink, "page link");
  result.documentUuid = "JournalEntry.other";
  assert.equal((await sheet._prepareResult(result)).documentLink, "parent link");
  result.getFlag = () => "JournalEntry.j.JournalEntryPage.missing";
  assert.equal((await sheet._prepareResult(result)).documentLink, "parent link");
});

test("a document converted to text loses its target and journal page while legacy text links survive edits", async () => {
  const { clearConvertedResultLinks } = await import("../src/scripts/rolltables/tables/result-links.js");
  const saved = flags({
    [FLAGS.GENERIC_RESULT_UUID]: "JournalEntry.j",
    [FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]: "JournalEntry.j.JournalEntryPage.p",
  });
  const changes = {
    type: "text",
    name: "A rumour",
    flags: flags({
      [FLAGS.GENERIC_RESULT_UUID]: "JournalEntry.j",
      [FLAGS.GENERIC_RESULT_CURRENCIES]: [{ unit: "gp", formula: "1" }],
    }),
  };
  clearConvertedResultLinks({ type: "document", flags: saved }, changes);
  assert.deepEqual(changes.flags[MODULE_ID], {
    ["-=" + FLAGS.GENERIC_RESULT_UUID]: null,
    ["-=" + FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]: null,
    [FLAGS.GENERIC_RESULT_CURRENCIES]: [{ unit: "gp", formula: "1" }],
  });
  const edit = { type: "text", name: "New label" };
  clearConvertedResultLinks({ type: "text", flags: saved }, edit);
  assert.deepEqual(edit, { type: "text", name: "New label" });
});

test("retargeting a native document row updates its repair name, backup and journal page together", async (t) => {
  const { syncResultLinks } = await import("../src/scripts/rolltables/tables/result-links.js");
  const old = globalThis.fromUuidSync;
  t.after(() => {
    globalThis.fromUuidSync = old;
  });
  globalThis.fromUuidSync = () => ({ name: "Lantern" });
  const result = {
    type: "document",
    documentUuid: "JournalEntry.old",
    flags: flags({
      [FLAGS.GENERIC_RESULT_UUID]: "JournalEntry.old",
      [FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: "Cord",
      [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: "Shop label",
      [FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]: "JournalEntry.old.JournalEntryPage.page",
    }),
  };
  const change = { documentUuid: "Item.new", name: "My label" };
  syncResultLinks(result, change);
  assert.deepEqual(change.flags[MODULE_ID], {
    [FLAGS.GENERIC_RESULT_UUID]: "Item.new",
    [FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: "Lantern",
    ["-=" + FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]: null,
  });
  assert.equal(result.flags[MODULE_ID][FLAGS.GENERIC_RESULT_CUSTOM_NAME], "Shop label");
});

test("relink repairs unique world and pack matches and preserves text, ambiguous, locked and valid results", async (t) => {
  const { relinkResult, relinkTables, resultLinkStatus } =
    await import("../src/scripts/rolltables/tables/result-links.js");
  const { game, CONST, foundry } = globalThis;
  const docs = new Map();
  for (const [uuid, name] of [
    ["Actor.new", "Cave Bear"],
    ["Compendium.pack.gear.Item.new", "Moonstone"],
    ["Item.one", "Key"],
    ["Item.two", "Key"],
    ["Item.healing", "Healing Potion"],
    ["Item.greater", "Greater Healing Potion"],
    ["Item.dagger", "Dagger +2"],
    ["Scene.one", "Cave Bear"],
  ]) {
    docs.set(uuid, { uuid, name, documentName: uuid.split(".").at(-2), visible: true });
  }
  const original = {
    sync: globalThis.fromUuidSync,
    async: globalThis.fromUuid,
    packs: game.packs,
    collections: game.collections,
  };
  t.after(() => {
    globalThis.fromUuidSync = original.sync;
    globalThis.fromUuid = original.async;
    game.packs = original.packs;
    game.collections = original.collections;
    delete CONST.COMPENDIUM_DOCUMENT_TYPES;
    delete foundry.utils.parseUuid;
  });
  CONST.COMPENDIUM_DOCUMENT_TYPES = ["Item", "Actor", "Scene"];
  foundry.utils.parseUuid = (uuid) => {
    if (!uuid) return null;
    const parts = uuid.split(".");
    return { type: parts.length === 4 ? null : parts.at(-2), id: parts.at(-1), embedded: [] };
  };
  globalThis.fromUuidSync = (uuid) => docs.get(uuid);
  globalThis.fromUuid = async (uuid) => docs.get(uuid);
  game.collections = new Map(
    CONST.COMPENDIUM_DOCUMENT_TYPES.map((type) => [
      type,
      [...docs.values()].filter((doc) => doc.documentName === type && !doc.uuid.startsWith("Compendium.")),
    ]),
  );
  const packUuid = "Compendium.pack.gear.Item.new";
  const journal = { uuid: "JournalEntry.j", documentName: "JournalEntry", name: "Chapel journal" };
  const page = {
    uuid: "JournalEntry.j.JournalEntryPage.p",
    documentName: "JournalEntryPage",
    name: "Chapel",
    parent: journal,
  };
  journal.pages = new Map([["p", page]]);
  docs.set(journal.uuid, journal);
  docs.set(page.uuid, page);
  game.packs = new Map([
    [
      "pack.gear",
      { visible: true, documentName: "Item", getIndex: async () => [docs.get(packUuid)], getUuid: () => packUuid },
    ],
  ]);
  const rows = new Map();
  const add = (id, name, documentUuid, type = "document") => {
    const row = { id, name, documentUuid, type };
    rows.set(id, row);
    return row;
  };
  add("ok", "Former name", "Actor.new");
  add("world", "Cave Bear", "Actor.old");
  add("pack", "Moonstone", "Compendium.old.pack.Item.old");
  add("ambiguous", "Key", "Item.old");
  add("legacy", "Moonstone", "Compendium.old.pack.old");
  add("unknown", "Unobtainium", "Item.gone");
  add("page", "Chapel", journal.uuid).flags = flags({
    [FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]: "JournalEntry.j.JournalEntryPage.old",
  });
  assert.equal(await resultLinkStatus(add("text", "Cave Bear", "Actor.old", "text")), null);
  const linkedText = add("linkedText", "Merchant label", null, 0);
  linkedText.flags = flags({ [FLAGS.GENERIC_RESULT_UUID]: "Actor.new" });
  assert.equal(await resultLinkStatus(linkedText), true);
  const brokenText = add("brokenText", "Merchant label", null, "text");
  brokenText.flags = flags({
    [FLAGS.GENERIC_RESULT_UUID]: "Actor.old",
    [FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: "Cave Bear",
  });
  assert.equal(await resultLinkStatus(brokenText), false);
  const saved = [];
  const table = {
    isOwner: true,
    results: rows,
    async updateEmbeddedDocuments(type, updates) {
      assert.equal(type, "TableResult");
      return updates.map((update) => {
        saved.push(update._id);
        const row = rows.get(update._id);
        for (const [key, value] of Object.entries(update)) setProperty(row, key, value);
        return row;
      });
    },
  };
  const locked = { ...table, pack: "pack.gear", compendium: { locked: true } };
  const report = await relinkTables([locked, table]);
  assert.deepEqual(saved, ["world", "pack", "legacy", "page", "brokenText"]);
  assert.equal(await resultLinkStatus(brokenText), true);
  assert.equal(brokenText.flags[MODULE_ID][FLAGS.GENERIC_RESULT_UUID], "Actor.new");
  assert.equal(brokenText.name, "Merchant label");
  assert.equal(brokenText.type, "text");
  assert.equal(brokenText.documentUuid, null);
  assert.equal(rows.get("world").documentUuid, "Actor.new");
  assert.equal(rows.get("pack").documentUuid, packUuid);
  assert.equal(rows.get("legacy").flags[MODULE_ID][FLAGS.GENERIC_RESULT_UUID], packUuid);
  assert.equal(rows.get("page").flags[MODULE_ID][FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID], page.uuid);
  assert.equal(report.repaired, 5);
  assert.equal(report.missing, 2);
  assert.equal(report.skipped, 1);
  assert.equal((await relinkTables([table])).repaired, 0);

  const neverPrompt = () => assert.fail("This result should not open a picker");
  assert.equal(await relinkResult(locked, "ambiguous", neverPrompt), "Changed");
  assert.equal(await relinkResult(table, "ok", neverPrompt), "Changed");
  assert.equal(await relinkResult(table, "text", neverPrompt), "Changed");
  assert.equal(await relinkResult(table, "unknown", neverPrompt), "NoCandidates");
  assert.equal(await relinkResult(table, "ambiguous", () => null), "Cancelled");
  assert.equal(await relinkResult(table, "ambiguous", () => "Scene.one"), "Changed");
  const ambiguous = rows.get("ambiguous");
  const changed = await relinkResult(table, ambiguous.id, () => {
    ambiguous.name = "Renamed during review";
    return "Item.one";
  });
  assert.equal(changed, "Changed");
  assert.equal(ambiguous.documentUuid, "Item.old");
  ambiguous.name = "Key";
  saved.length = 0;
  const chosen = await relinkResult(table, ambiguous.id, (options, name) => {
    assert.deepEqual(
      options.map((entry) => entry.uuid),
      ["Item.one", "Item.two"],
    );
    assert.equal(name, "Key");
    return "Item.two";
  });
  assert.equal(chosen, "Repaired");
  assert.deepEqual(saved, ["ambiguous"]);
  assert.equal(ambiguous.documentUuid, "Item.two");
  assert.equal(rows.get("unknown").documentUuid, "Item.gone");

  const typo = add("typo", "Dagger +2", "Item.deletedGem");
  typo.flags = flags({
    [FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: "Moonsxone",
    [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: "Dagger +2",
  });
  add("reordered", "Potion Healing", "Item.deletedPotion");
  add("bonus", "Dagger +1", "Item.deletedBlade").flags = flags({ [FLAGS.GENERIC_RESULT_UUID]: "Item.dagger" });
  add("aliasOnly", "Dagger +2", "Item.unknown").flags = flags({ [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: "Dagger +2" });
  assert.equal((await relinkTables([table])).repaired, 0);
  assert.equal(await relinkResult(table, "aliasOnly", neverPrompt), "NoCandidates");
  assert.equal(
    await relinkResult(table, "reordered", (options) => {
      assert.deepEqual(
        options.map((entry) => entry.name),
        ["Healing Potion", "Greater Healing Potion"],
      );
      return null;
    }),
    "Cancelled",
  );
  assert.equal(
    await relinkResult(table, "bonus", (options) => {
      assert.deepEqual(
        options.map((entry) => entry.name),
        ["Dagger +2"],
      );
      return null;
    }),
    "Cancelled",
  );
  assert.equal(rows.get("bonus").documentUuid, "Item.deletedBlade");
  assert.equal(await relinkResult(table, "bonus", () => "Item.dagger"), "Repaired");
  assert.equal(rows.get("bonus").name, "Dagger +2");
  assert.equal(
    await relinkResult(table, "typo", (options, query) => {
      assert.equal(query, "Moonsxone");
      assert.deepEqual(
        options.map((entry) => entry.uuid),
        [packUuid],
      );
      return packUuid;
    }),
    "Repaired",
  );
  assert.equal(typo.name, "Moonstone");
  assert.equal(typo.flags[MODULE_ID][FLAGS.GENERIC_RESULT_ORIGINAL_NAME], "Moonstone");
  assert.equal(typo.flags[MODULE_ID][FLAGS.GENERIC_RESULT_CUSTOM_NAME], "Dagger +2");

  const requests = [];
  docs.get("Item.one").flags = { tagger: { tags: ["Moonstone", "Skeleton key"] } };
  docs.get("Actor.new").prototypeToken = { flags: { tagger: { tags: "Guardian, Forest warden" } } };
  page.flags = { tagger: { tags: ["Sanctuary"] } };
  const packActor = {
    uuid: "Compendium.pack.bestiary.Actor.wolf",
    name: "Dire Wolf",
    documentName: "Actor",
    visible: true,
  };
  docs.set(packActor.uuid, packActor);
  for (const [doc, tagFields] of [
    [docs.get(packUuid), { flags: { tagger: { tags: ["Lunar shard"] } } }],
    [packActor, { prototypeToken: { flags: { tagger: { tags: ["Winterfang"] } } } }],
  ]) {
    game.packs.set(doc.uuid.split(".").slice(1, 3).join("."), {
      documentName: doc.documentName,
      visible: true,
      getUuid: () => doc.uuid,
      getIndex: async ({ fields = [] } = {}) => {
        requests.push(fields);
        const tagPath = doc.documentName === "Actor" ? "prototypeToken.flags.tagger.tags" : "flags.tagger.tags";
        return [{ name: doc.name, ...(fields.includes(tagPath) ? tagFields : {}) }];
      },
    });
  }
  for (const [name, type] of [
    ["Skeleton key", "Item"],
    ["Lunar shard", "Item"],
    ["Forest warden", "Actor"],
    ["Winterfang", "Actor"],
  ]) {
    add(name, name, type + ".removed");
  }
  add("taggedPage", "Sanctuary", journal.uuid).flags = flags({
    [FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]: "JournalEntry.j.JournalEntryPage.removed",
  });
  assert.equal((await relinkTables([table])).repaired, 0);
  assert.ok(requests.length && requests.every((fields) => fields.length === 0));
  for (const [id, uuid] of [
    ["Skeleton key", "Item.one"],
    ["Lunar shard", packUuid],
    ["Forest warden", "Actor.new"],
    ["Winterfang", packActor.uuid],
    ["taggedPage", page.uuid],
  ]) {
    assert.equal(
      await relinkResult(table, id, (options) => {
        assert.ok(
          options.some((entry) => entry.uuid === uuid),
          id,
        );
        return uuid;
      }),
      "Repaired",
    );
  }
  add("rank", "Moonstone", "Item.old");
  assert.equal(
    await relinkResult(table, "rank", (options) => {
      assert.equal(options[0].uuid, packUuid);
      assert.ok(options.some((entry) => entry.uuid === "Item.one"));
      return null;
    }),
    "Cancelled",
  );
  const offline = t.mock.fn(async () => {
    throw new Error("Pack unavailable");
  });
  t.mock.method(console, "warn", () => {});
  game.packs.set("lab.offline", { collection: "lab.offline", visible: true, documentName: "Item", getIndex: offline });
  add("partial", "Healing Potion", "Item.old");
  add("complete", "Cave Bear", "Actor.old");
  const partialReport = await relinkTables([table]);
  assert.equal(offline.mock.callCount(), 1);
  assert.equal(partialReport.partial, true);
  assert.equal(rows.get("complete").documentUuid, "Actor.new");
  assert.equal(rows.get("partial").documentUuid, "Item.old");
  assert.equal(await relinkResult(table, "unknown", neverPrompt), "PartialNoCandidates");
  assert.equal(
    await relinkResult(table, "partial", (options, _name, partial) => {
      assert.equal(partial, true);
      assert.ok(options.some((entry) => entry.uuid === "Item.healing"));
      return "Item.healing";
    }),
    "Repaired",
  );
});

test("the v14 directory Roll+ action rechecks the world setting and Observer permission at click time", async (t) => {
  const { BetterTables } = await import(new URL("../src/scripts/rolltables/better-tables.js", import.meta.url).href);
  const { default: api } = await import(new URL("../src/scripts/rolltables/api.js", import.meta.url).href);
  const game = globalThis.game;
  let enabled = false;
  let permitted = true;
  const table = {
    sheet: { constructor: { brtTableType: "better" } },
    getFlag: () => undefined,
    testUserPermission: (_user, level) => permitted && level === "OBSERVER",
  };
  const oldTables = game.tables;
  t.after(() => {
    game.tables = oldTables;
  });
  game.tables = new Map([["t", table]]);
  t.mock.method(game.settings, "get", () => enabled);
  const roll = t.mock.method(api, "betterTableRoll", () => {});
  const options = [];
  BetterTables.enhanceRolltableContextMenu({ collection: new Map() }, options);
  assert.deepEqual(options, []);
  BetterTables.enhanceRolltableContextMenu({ collection: game.tables }, options);
  const [action] = options;
  const entry = { dataset: { entryId: "t" } };
  assert.equal(action.visible(entry), false);
  enabled = true;
  assert.equal(action.visible(entry), true);
  await action.onClick({}, entry);
  assert.deepEqual(roll.mock.calls[0].arguments, [table, { rollAsTableType: "better" }]);
  permitted = false;
  assert.equal(action.visible(entry), false);
  await action.onClick({}, entry);
  permitted = true;
  enabled = false;
  await action.onClick({}, entry);
  assert.equal(roll.mock.callCount(), 1);
});

test("simultaneous observer draws consume the last shared row once and retry cleanly after a failed save", async (t) => {
  const { registerObserverDraw } = await import(
    new URL("../src/scripts/rolltables/observer-draw.js", import.meta.url).href
  );
  const { moduleSocket } = await import(new URL("../src/scripts/socket/module-socket.js", import.meta.url).href);
  let receive, authorize;
  t.mock.method(moduleSocket, "register", (_action, fn, options) => {
    receive = fn;
    authorize = options.authorize;
  });
  registerObserverDraw();
  const game = globalThis.game;
  const old = { tables: game.tables, users: game.users, user: game.user };
  t.after(() => Object.assign(game, old));
  const observer = { id: "p", active: true };
  const owner = { id: "o", active: true };
  const gm = { id: "gm", active: true, isGM: true };
  const row = { id: "r", drawn: false };
  let fail = true;
  let miss = true;
  let saved = 0;
  const table = {
    id: "t",
    isOwner: true,
    replacement: false,
    results: Object.assign([row], { get: (id) => (id === row.id ? row : undefined) }),
    getFlag: () => "better",
    testUserPermission: (user, level) => (user === observer && level === "OBSERVER") || user === owner,
    async updateEmbeddedDocuments(type, changes) {
      assert.equal(type, "TableResult");
      assert.deepEqual(changes, [{ _id: "r", drawn: true }]);
      if (fail) throw new Error("failed save");
      await new Promise((resolve) => setImmediate(resolve));
      row.drawn = true;
      saved++;
    },
  };
  game.user = gm;
  game.tables = new Map([[table.id, table]]);
  game.users = Object.assign([owner, observer, gm], { activeGM: gm });
  t.mock.method(BetterRollTable.prototype, "initialize", async function () {
    assert.equal(this.options.resetTable, false);
    assert.equal(this.options.normalizeTable, false);
    this.options.usePercentage = true;
  });
  t.mock.method(BetterRollTable.prototype, "roll", async (options) => {
    assert.deepEqual(options, { recursive: false, allowTableUpdates: false });
    if (miss) return { roll: { total: 850, formula: "1d1000" }, results: [] };
    return { roll: { total: 1 }, results: [row] };
  });
  const request = { tableId: table.id };
  assert.equal(authorize(observer, request), true);
  assert.equal(authorize({ id: "limited" }, request), false);
  assert.deepEqual(await receive(request, { user: observer }), { roll: { total: 850, formula: "1d1000" }, ids: [] });
  assert.equal(saved, 0);
  assert.equal(row.drawn, false);
  miss = false;
  await assert.rejects(receive(request, { user: observer }), /failed save/);
  assert.equal(row.drawn, false);
  fail = false;
  const [a, b] = await Promise.all([receive(request, { user: observer }), receive(request, { user: observer })]);
  assert.deepEqual(a.ids, ["r"]);
  assert.deepEqual(b.ids, []);
  assert.equal(saved, 1);
  game.users.activeGM = null;
  game.user = owner;
  assert.equal(authorize(observer, request), true);
  table.replacement = true;
  assert.equal(authorize(observer, request), false);
});

test("a solo Observer previews remaining rows once per draw without consuming any shared result", async (t) => {
  const { drawObserverRow } = await import(new URL("../src/scripts/rolltables/observer-draw.js", import.meta.url).href);
  const game = globalThis.game;
  const old = { users: game.users, user: game.user };
  const oldUI = globalThis.ui;
  t.after(() => {
    Object.assign(game, old);
    globalThis.ui = oldUI;
  });
  game.user = { id: "p", active: true };
  game.users = [game.user];
  const info = t.mock.fn();
  globalThis.ui = { notifications: { info } };
  const rows = [
    { id: "used", drawn: true },
    { id: "a", drawn: false },
    { id: "b", drawn: false },
  ];
  const table = { results: rows, getFlag: () => undefined, testUserPermission: (_u, level) => level === "OBSERVER" };
  const roller = new BetterRollTable(table, {});
  t.mock.method(roller, "roll", async (options) => {
    assert.equal(options.allowTableUpdates, false);
    return { roll: null, results: rows.filter((row) => roller.isResultAvailable(row)).slice(0, 1) };
  });
  assert.deepEqual((await drawObserverRow(roller, null, 0)).results, [rows[1]]);
  assert.deepEqual((await drawObserverRow(roller, null, 0)).results, [rows[2]]);
  assert.deepEqual((await drawObserverRow(roller, null, 0)).results, []);
  assert.deepEqual(
    rows.map((row) => row.drawn),
    [true, false, false],
  );
  assert.equal(info.mock.callCount(), 1);
  table.testUserPermission = () => false;
  await assert.rejects(drawObserverRow(roller, null, 0), /UpdateDenied/);
});

test("a missed percentage draw reports the roll and respects hidden tables and roll mode", async (t) => {
  const { publishRollCard } = await import(
    new URL("../src/scripts/rolltables/tables/chat-card.js", import.meta.url).href
  );
  const game = globalThis.game;
  const old = { users: game.users, user: game.user, userId: game.userId };
  const oldChat = globalThis.ChatMessage;
  const utils = globalThis.foundry.utils;
  const oldEscape = utils.escapeHTML;
  t.after(() => {
    Object.assign(game, old);
    globalThis.ChatMessage = oldChat;
    utils.escapeHTML = oldEscape;
  });
  utils.escapeHTML = (s) => s.replaceAll("<", "&lt;");
  t.mock.method(game.i18n, "format", (key, { name }) => key + " " + name);
  game.user = { id: "p", isGM: false };
  game.userId = game.user.id;
  game.users = [game.user, { id: "gm", isGM: true }];
  const create = t.mock.fn();
  globalThis.ChatMessage = { create };
  const roll = { total: 850, options: flags({ percentageMiss: true }) };
  const card = {
    itemsData: [],
    betterResults: [],
    roll,
    rollMode: "selfroll",
    findOrCreateItems() {},
    prepareCharCart: () => ({ rolls: [roll] }),
  };
  const table = { name: "<spells>", getFlag: () => false };
  await publishRollCard(card, table, "better");
  assert.deepEqual(create.mock.calls[0].arguments[0], {
    rolls: [roll],
    whisper: ["p"],
    flavor: MODULE_ID + ".DrawNoMatch &lt;spells>",
  });
  table.getFlag = () => true;
  await publishRollCard(card, table, "better");
  assert.equal(create.mock.calls[1].arguments[0].blind, true);
  assert.deepEqual(create.mock.calls[1].arguments[0].whisper, ["gm"]);
  game.user = { id: "gm", isGM: true };
  card.roll = { options: {}, total: 4 };
  await publishRollCard(card, table, "better");
  assert.equal(create.mock.callCount(), 2);
});

test("hidden offline cards are blind to their player author and addressed to the world’s GM accounts", async (t) => {
  const { publishRollCard } = await import(
    new URL("../src/scripts/rolltables/tables/chat-card.js", import.meta.url).href
  );
  const game = globalThis.game;
  const old = { users: game.users, user: game.user };
  const oldChat = globalThis.ChatMessage;
  t.after(() => {
    Object.assign(game, old);
    globalThis.ChatMessage = oldChat;
  });
  game.user = { id: "p", isGM: false };
  game.users = [game.user, { id: "gm1", isGM: true }, { id: "gm2", isGM: true }];
  const create = t.mock.fn();
  globalThis.ChatMessage = { create };
  const card = {
    atLeastOneRollIsHidden: true,
    itemsData: [],
    findOrCreateItems() {},
    prepareCharCartGM: () => ({ content: "private" }),
  };
  await publishRollCard(card, {}, "better");
  assert.deepEqual(
    create.mock.calls.map((c) => c.arguments[0]),
    [{ content: "private", whisper: ["gm1", "gm2"], blind: true }],
  );
  game.users = [game.user];
  await assert.rejects(publishRollCard(card, {}, "better"), /noGMRecipient/);
  assert.equal(create.mock.callCount(), 1);
});

test("a dropped compendium journal page retains its parent link and page UUID and starts after the last result", async () => {
  const journal = {
    documentName: "JournalEntry",
    id: "j",
    name: "Campaign journal",
    uuid: "Compendium.world.journals.JournalEntry.j",
    pack: "world.journals",
  };
  const page = {
    documentName: "JournalEntryPage",
    parent: journal,
    uuid: "Compendium.world.journals.JournalEntry.j.JournalEntryPage.p",
    name: "Encounter",
  };
  globalThis.fromUuid = async (uuid) => (uuid === page.uuid ? page : null);
  const sheet = {
    isEditable: true,
    document: {
      results: [{ range: [3, 7] }, { range: [1, 2] }],
      createEmbeddedDocuments: (type, rows) => ({ type, rows }),
    },
  };
  const {
    type,
    rows: [row],
  } = await addJournalPageResult(sheet, { uuid: page.uuid });
  assert.equal(type, "TableResult");
  assert.deepEqual(row.range, [8, 8]);
  assert.equal(row.documentUuid, journal.uuid);
  assert.equal(row.type, globalThis.CONST.TABLE_RESULT_TYPES.DOCUMENT);
  assert.equal(row.name, page.name);
  assert.equal(row.flags[MODULE_ID][FLAGS.GENERIC_RESULT_CUSTOM_NAME], "Encounter");
  assert.equal(row.flags[MODULE_ID][FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID], page.uuid);
});

test("Story uses the selected page of the original draw and shares token totals between public and GM text", async () => {
  const builder = new StoryBuilder(table);
  const page = {
    documentName: "JournalEntryPage",
    text: {
      content:
        "<p>#definition</p><p style='text-align:center'>[[0]] as {count}</p><p><b>#story</b></p><p>Public {count} #Amber</p><p style='color:#ff0000'>Red</p><p>#storyGM</p><p>Secret {count} mentions #story</p>",
    },
  };
  globalThis.fromUuid = async (uuid) => (uuid === "JournalEntry.j.JournalEntryPage.p" ? page : null);
  await builder.drawStory([
    { flags: flags({ [FLAGS.GENERIC_RESULT_JOURNAL_PAGE_UUID]: "JournalEntry.j.JournalEntryPage.p" }) },
  ]);
  assert.equal(builder.getGeneratedStory(), "<p>Public 0 #Amber</p><p style='color:#ff0000'>Red</p>");
  assert.equal(builder.getGeneratedStoryGM(), "<p>Secret 0 mentions #story</p>");
  const sample = JSON.parse(
    await readFile(new URL("../packs-src/brt-story/brt-better-random-npc.json", import.meta.url)),
  );
  assert.equal(sample.flags[MODULE_ID][FLAGS.TABLE_TYPE_KEY], "story");
  for (const name of ["human-male-npc-generator", "human-female-npc-generator"]) {
    const file = new URL(`../packs-src/brt-better-gen/brt-better-${name}.json`, import.meta.url);
    const journal = JSON.parse(await readFile(file));
    const result = sample.results.find((r) => r.documentId === journal._id);
    assert.equal(result?.documentCollection, `${MODULE_ID}.brt-better-gen`);
    assert.equal(result.text, journal.name);
    assert.match(journal.pages[0].text.content, /#story/i);
  }
});

test("Story evaluates conditions against earlier definitions before rolling the first matching branch", async () => {
  const builder = new StoryBuilder(table);
  await builder._parseStoryDefinition(
    [
      "<p>#definition</p>",
      "<p>[[1]] AS {flag}</p>",
      '<p>IF (flag == "2") [[8]] AS {prize}</p>',
      '<p>IF (flag != "1" OR flag == "1" AND missing != "x") [[7]] AS {prize}</p>',
      '<p>IF (flag == "2" OR flag == "1" AND flag != "0") [[3]] AS {prize}</p>',
      "<p>[[9]] AS {prize}</p>",
      '<p>IF (flag == "1" OR garbage) [[8]] AS {fallback}</p>',
      "<p>[[4]] AS {fallback}</p>",
      "<p>#story</p>",
      "<p>{prize} and {fallback}</p>",
    ].join("\n"),
  );
  assert.equal(builder.getGeneratedStory(), "<p>3 and 4</p>");
});

test("Story uses result names, visible descriptions and conditions outside link labels", async (t) => {
  const { foundry } = globalThis;
  const oldFromUuid = globalThis.fromUuid;
  const oldDocument = globalThis.document;
  const oldEscape = foundry.utils.escapeHTML;
  t.after(() => {
    globalThis.fromUuid = oldFromUuid;
    globalThis.document = oldDocument;
    foundry.utils.escapeHTML = oldEscape;
  });
  foundry.utils.escapeHTML = (text) => text.replaceAll("&", "&amp;");
  const rich = "<p><strong>Blue</strong></p>";
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, "template");
      const fragment = {
        innerHTML: "",
        content: { textContent: "Blue", querySelectorAll: (selector) => (selector === "p" ? [paragraph] : []) },
      };
      const paragraph = {
        childNodes: [],
        replaceWith() {
          assert.equal(fragment.innerHTML, rich);
          fragment.innerHTML = "<strong>Blue</strong> ";
        },
      };
      return fragment;
    },
  };
  for (const [row, display] of [
    [{ name: "Blue" }, "Blue"],
    [{ description: "Blue" }, "Blue"],
    [{ description: "", text: "Blue" }, "Blue"],
    [{ description: rich }, "<strong>Blue</strong>"],
  ]) {
    const draws = t.mock.fn(async () => ({ results: [{ type: "text", ...row }] }));
    globalThis.fromUuid = async () => ({ documentName: "RollTable", replacement: true, drawMany: draws });
    const builder = new StoryBuilder(table);
    const link = "@UUID[RollTable.colors]{What If (Weather)}";
    await builder._parseStoryDefinition(
      [
        "<p>[[1]] AS {flag}</p>",
        `<p>${link} IF (flag == "2") AS {color}</p>`,
        `<p>${link} AS {color}</p>`,
        '<p>IF (color == "Blue") [[1]] AS {prize}</p>',
        "<p>[[2]] AS {prize}</p>",
        "<p>#story</p>",
        "<p>{color} {prize}</p>",
        "<p>#storyGM</p>",
        "<p>{color}</p>",
      ].join("\n"),
    );
    assert.equal(builder.getGeneratedStory(), `<p>${display} 1</p>`);
    assert.equal(builder.getGeneratedStoryGM(), `<p>${display}</p>`);
    assert.equal(draws.mock.callCount(), 1);
  }
});

test("Story resets an exhausted definition table once and leaves available rows alone", async (t) => {
  const row = { type: "text", description: "Blue", drawn: false };
  const definition = {
    documentName: "RollTable",
    replacement: false,
    isOwner: true,
    results: { size: 1, some: (testRow) => testRow(row) },
    resetResults: t.mock.fn(async () => (row.drawn = false)),
    drawMany: async () => {
      if (row.drawn) return { results: [] };
      row.drawn = true;
      return { results: [row] };
    },
  };
  const previous = globalThis.fromUuid;
  t.after(() => (globalThis.fromUuid = previous));
  globalThis.fromUuid = async () => definition;
  for (const resets of [0, 1]) {
    const builder = new StoryBuilder(table);
    await builder._parseStoryDefinition("<p>@UUID[RollTable.colors] AS {color}</p>\n<p>#story</p>\n<p>{color}</p>");
    assert.equal(builder.getGeneratedStory(), "<p>Blue</p>");
    assert.equal(definition.resetResults.mock.callCount(), resets);
  }
});

test("Story chat attaches the original table dice to visible stories and withholds hidden dice", async (t) => {
  const { StoryChatCard } = await import(
    new URL("../src/scripts/rolltables/tables/story/story-chat-card.js", import.meta.url).href
  );
  t.mock.method(StoryBuilder.prototype, "drawStory", async () => {});
  t.mock.method(StoryBuilder.prototype, "getGeneratedStory", () => "<p>Public story</p>");
  const previous = globalThis.ChatMessage;
  t.after(() => {
    globalThis.ChatMessage = previous;
  });
  globalThis.ChatMessage = { create: async (data) => data };
  const rootRoll = { total: 14 };
  const childRoll = { total: 5 };
  const row = { flags: flags({}) };
  const source = { ...table, id: "story", displayRoll: true };
  const card = new StoryChatCard([row], "publicroll", rootRoll);
  const draw = () => card.createChatCard(source, { additionalRolls: [childRoll] });
  const visible = await draw();
  assert.deepEqual(visible.rolls, [rootRoll, childRoll]);
  assert.equal(visible.flags.core.RollTable, source.id);
  row.flags[MODULE_ID][FLAGS.GENERIC_RESULT_HIDDEN_TABLE] = true;
  assert.deepEqual((await draw()).rolls, []);
  row.flags[MODULE_ID][FLAGS.GENERIC_RESULT_HIDDEN_TABLE] = false;
  source.displayRoll = false;
  assert.deepEqual((await draw()).rolls, []);
});

test("Better, Loot and Harvest chat attach visible rolls and omit hidden rolls from public messages", async () => {
  const { BetterChatCard } = await import(
    new URL("../src/scripts/rolltables/tables/better/brt-chat-card.js", import.meta.url).href
  );
  const { LootChatCard } = await import(
    new URL("../src/scripts/rolltables/tables/loot/loot-chat-card.js", import.meta.url).href
  );
  const { HarvestChatCard } = await import(
    new URL("../src/scripts/rolltables/tables/harvest/harvest-chat-card.js", import.meta.url).href
  );
  for (const Card of [BetterChatCard, LootChatCard, HarvestChatCard]) {
    const card = Object.assign(Object.create(Card.prototype), {
      renderMessage: async () => "",
      numberOfDraws: 1,
      roll: { total: 12 },
    });
    const source = { id: "treasure", displayRoll: true };
    const additionalRolls = [{ total: 4 }, { total: 2 }];
    const visible = await card.prepareCharCart(source, additionalRolls);
    assert.deepEqual(visible.rolls, [card.roll, ...additionalRolls]);
    assert.equal(visible.flags.core.RollTable, source.id);
    card.atLeastOneRollIsHidden = true;
    assert.deepEqual((await card.prepareCharCart(source, additionalRolls)).rolls, []);
    const privateCard = await card.prepareCharCartGM(source, additionalRolls);
    assert.deepEqual(privateCard.rolls, visible.rolls);
    assert.equal(privateCard.flags.core.RollTable, source.id);
    source.displayRoll = false;
    assert.deepEqual((await card.prepareCharCartGM(source, additionalRolls)).rolls, []);
  }
});

test("Harvest Roll+ keeps the table DC separate from the entered check, including zero and cancellation", async (t) => {
  const { foundry } = globalThis;
  const { BRTHarvestHelpers } = await import(
    new URL("../src/scripts/rolltables/tables/harvest/harvest-helpers.js", import.meta.url).href
  );
  const { BRTUtils } = await import(new URL("../src/scripts/rolltables/core/utils.js", import.meta.url).href);
  const data = {
    ...table,
    results: [{ range: [1, 1] }],
    getFlag: (_id, k) => (k === FLAGS.HARVEST_DC_VALUE_KEY ? 99 : undefined),
  };
  const draws = [];
  t.mock.method(BRTHarvestHelpers, "generateChatHarvest", async (table, opts) => {
    const options = await BRTUtils.updateOptions(table, { ...opts, rollAsTableType: "harvest" });
    draws.push(new BetterRollTable(table, options).getResultsForRoll(1));
  });
  const answers = [0, 98, 99, null];
  const previousDialog = foundry.applications.api.DialogV2;
  const previousEscape = foundry.utils.escapeHTML;
  t.after(() => {
    foundry.applications.api.DialogV2 = previousDialog;
    foundry.utils.escapeHTML = previousEscape;
  });
  foundry.utils.escapeHTML = (s) => s.replaceAll("<", "&lt;");
  let skill;
  let content;
  foundry.applications.api.DialogV2 = {
    async input(dialog) {
      content = dialog.content;
      const check = answers.shift();
      return check === null ? null : { check, skill };
    },
  };
  for (let i = 0; i < 4; i++) await BRTHarvestHelpers.rollFromSheet(data);
  assert.deepEqual(draws, [[], [], data.results]);
  assert.doesNotMatch(content, /<select/);
  data.flags = flags({ [FLAGS.HARVEST_USE_DYNAMIC_DC]: true });
  data.getFlag = (ns, key) => data.flags[ns][key];
  data.results[0].flags = flags({ [FLAGS.HARVEST_RESULT_DYNAMIC_DC_VALUE]: "nat=10, arc=20" });
  for (skill of ["nat", "arc"]) {
    answers.push(15);
    await BRTHarvestHelpers.rollFromSheet(data);
    assert.match(content, /value="nat"/);
    assert.match(content, /value="arc"/);
    assert.match(content, /value="" selected disabled/);
  }
  assert.deepEqual(draws.slice(-2), [data.results, []]);
  data.flags[MODULE_ID][FLAGS.HARVEST_SKILL_VALUE_KEY] = " nat ";
  answers.push(null);
  await BRTHarvestHelpers.rollFromSheet(data);
  assert.match(content, /value="nat"/);
  assert.doesNotMatch(content, /value="arc"/);
  assert.doesNotMatch(content, /value="" selected disabled/);
  assert.equal(draws.length, 5);
});

test("percentage draws honor decimal bounds and drawn rows", () => {
  const row = {
    flags: flags({
      [FLAGS.GENERIC_RESULT_PERCENTAGE_LOW_VALUE]: 25.1,
      [FLAGS.GENERIC_RESULT_PERCENTAGE_HIGH_VALUE]: 25.5,
    }),
  };
  const roll = new BetterRollTable({ ...table, results: [row] }, { usePercentage: true });
  assert.deepEqual(roll.getResultsForRoll(250), []);
  assert.deepEqual(roll.getResultsForRoll(251), [row]);
  assert.deepEqual(roll.getResultsForRoll(255), [row]);
  assert.deepEqual(roll.getResultsForRoll(256), []);
  row.drawn = true;
  assert.deepEqual(roll.getResultsForRoll(252), []);
});

test("compendium rows create distinct clickable and draggable chat targets without changing either source item", async () => {
  const { BetterChatCard } = await import(
    new URL("../src/scripts/rolltables/tables/better/brt-chat-card.js", import.meta.url).href
  );
  const entries = ["a", "b"].map((id) =>
    Object.freeze({
      id,
      uuid: `Compendium.world.weapons.Item.${id}`,
      documentName: "Item",
      name: `Sword ${id}`,
      pack: "world.weapons",
    }),
  );
  globalThis.JournalEntry = class {};
  globalThis.fromUuid = async (uuid) => entries.find((d) => d.uuid === uuid);
  const rows = entries.map((e) => ({
    type: 2,
    documentId: e.id,
    documentCollection: e.pack,
    text: e.name,
    flags: flags({ [FLAGS.GENERIC_RESULT_UUID]: e.uuid, [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: `Label ${e.id}` }),
  }));
  const card = new BetterChatCard(rows, "publicroll", null);
  await card.findOrCreateItems();
  assert.deepEqual(
    card.itemsData.map((r) => [r.type, r.item.id, r.item.uuid, r.item.name]),
    entries.map((e) => ["pack", e.id, e.uuid, `Label ${e.id}`]),
  );
});

test("rolled document copies retain the TableResult API and identity without changing source text", async () => {
  class Row extends globalThis.TableResult {
    constructor(data) {
      super();
      Object.assign(this, data);
    }
    get uuid() {
      return `RollTable.t.TableResult.${this._id}`;
    }
    getChatText() {
      return this.text;
    }
    toObject() {
      return structuredClone({ ...this });
    }
    clone(changes, { keepId }) {
      assert.equal(keepId, true);
      return new Row({ ...this.toObject(), ...changes });
    }
  }
  const row = new Row({ _id: "r", type: 0, text: "/roll 0", flags: {} });
  const [copy] = await new BetterResults(table, [row], false).buildResults();
  assert.ok(copy instanceof Row);
  assert.equal(copy.uuid, row.uuid);
  assert.equal(copy.getChatText(), "Rolled: 0");
  assert.equal(copy.isText, true);
  assert.equal(row.getChatText(), "/roll 0");
});

test("an edited +1 result yields the +2 compendium document in Roll+, chat and actor item data", async (t) => {
  const { BetterChatCard } = await import(
    new URL("../src/scripts/rolltables/tables/better/brt-chat-card.js", import.meta.url).href
  );
  const { RollTableToActorHelpers } = await import(
    new URL("../src/scripts/rolltables/apps/rolltable-to-actor/rolltable-to-actor-helpers.js", import.meta.url).href
  );
  const pack = "world.enchanted-weapons";
  class Weapon {
    constructor(bonus) {
      Object.assign(this, {
        id: `sword${bonus}`,
        name: `Sword +${bonus}`,
        img: `sword${bonus}.webp`,
        documentName: "Item",
        pack,
        uuid: `Compendium.${pack}.Item.sword${bonus}`,
        system: { magicalBonus: bonus },
      });
    }
    toObject() {
      return structuredClone({ ...this });
    }
  }
  const [one, two] = [new Weapon(1), new Weapon(2)];
  const items = [one, two];
  globalThis.Item = Weapon;
  globalThis.JournalEntry = class {};
  globalThis.fromUuid = async (uuid) => items.find((d) => d.uuid === uuid);
  globalThis.game.packs.set(pack, {
    getDocument: async (id) => items.find((d) => d.id === id),
    getIndex: async () => items.map((d) => ({ _id: d.id, name: d.name })),
  });
  const links = flags({
    [FLAGS.GENERIC_RESULT_UUID]: one.uuid,
    [FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: one.name,
    [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: one.name,
  });
  const source = {
    _id: "tableResult",
    type: 2,
    documentCollection: pack,
    documentId: one.id,
    text: two.name,
    flags: links,
  };
  const before = structuredClone(source);
  const roller = new BetterRollTable(table, { rollAsTableType: "better" });
  t.mock.method(roller, "drawMany", async () => ({ roll: { total: 1 }, results: [source] }));
  const draw = await roller.rollManyOnTable(1);
  assert.equal(draw.results[0].documentId, two.id);
  const results = await new BetterResults(table, draw.results, false, "better").buildResults();
  const card = new BetterChatCard(results, "publicroll", draw.roll);
  await card.findOrCreateItems();
  assert.equal(card.itemsData[0].item.name, two.name);
  assert.equal(card.itemsData[0].item.uuid, two.uuid);
  const inventory = await RollTableToActorHelpers.resultToItemData(structuredClone(source));
  assert.equal(inventory.uuid, two.uuid);
  assert.equal(inventory.name, two.name);
  assert.equal(inventory.system.magicalBonus, 2);
  assert.equal(inventory.flags[MODULE_ID][FLAGS.GENERIC_RESULT_UUID], two.uuid);
  assert.deepEqual(source, before);
  const aliasOnly = {
    ...source,
    text: one.name,
    flags: flags({ ...links[MODULE_ID], [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: two.name }),
  };
  assert.equal(await BRTBetterHelpers.retrieveDocumentFromResult(aliasOnly), one);
  const missingWithAlias = {
    ...source,
    documentId: "deleted",
    text: two.name,
    flags: flags({ [FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: one.name, [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: two.name }),
  };
  assert.equal(await BRTBetterHelpers.retrieveDocumentFromResult(missingWithAlias), one);
  const customAlias = {
    ...source,
    flags: flags({ ...links[MODULE_ID], [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: "Dawnblade" }),
  };
  const customItem = await RollTableToActorHelpers.resultToItemData(customAlias);
  assert.equal(customItem.uuid, two.uuid);
  assert.equal(customItem.name, "Dawnblade");
  const withoutHistory = structuredClone(source);
  delete withoutHistory.flags[MODULE_ID][FLAGS.GENERIC_RESULT_ORIGINAL_NAME];
  const [repaired] = await new BetterResults(table, [withoutHistory], false, "better").buildResults();
  assert.equal(repaired.documentId, two.id);
  assert.equal(repaired.flags[MODULE_ID][FLAGS.GENERIC_RESULT_CUSTOM_NAME], two.name);
  const nativeUuid = { ...source, documentUuid: one.uuid };
  const [corrected] = await new BetterResults(table, [nativeUuid], false, "better").buildResults();
  assert.equal(corrected.documentUuid, one.uuid);
  assert.equal(corrected.documentId, one.id);
  const nativeWithoutHistory = { ...nativeUuid, flags: {} };
  assert.equal(await BRTBetterHelpers.retrieveDocumentFromResult(nativeWithoutHistory), one);
  const [delivered] = await new BetterResults(table, [nativeWithoutHistory], false, "better").buildResults();
  assert.equal((await RollTableToActorHelpers.resultToItemData(delivered)).name, one.name);
  const nativeAlias = { ...nativeWithoutHistory, flags: flags({ [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: "Dawnblade" }) };
  const [withAlias] = await new BetterResults(table, [nativeAlias], false, "better").buildResults();
  assert.equal((await RollTableToActorHelpers.resultToItemData(withAlias)).name, "Dawnblade");
  const legacy = { ...source, collection: pack, resultId: one.id };
  delete legacy.documentId;
  delete legacy.documentCollection;
  assert.equal(await BRTBetterHelpers.retrieveDocumentFromResult(legacy), two);
  // If the source itself was renamed, an unchanged linked-name field still denotes the same ID.
  const renamed = { ...source, text: two.name, flags: flags({ [FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: two.name }) };
  assert.equal(await BRTBetterHelpers.retrieveDocumentFromResult(renamed), one);
});

test("BRT sheet submissions persist the linked weapon and preserve explicit display names", async (t) => {
  const { BetterRollTableBetterConfig } = await import(
    new URL("../src/scripts/rolltables/tables/better/brt-rolltable-config.js", import.meta.url).href
  );
  const { BetterRollTableLootConfig } = await import(
    new URL("../src/scripts/rolltables/tables/loot/loot-rolltable-config.js", import.meta.url).href
  );
  const { BetterRollTableHarvestConfig } = await import(
    new URL("../src/scripts/rolltables/tables/harvest/harvest-rolltable-config.js", import.meta.url).href
  );
  const { BetterRollTableStoryConfig } = await import(
    new URL("../src/scripts/rolltables/tables/story/story-rolltable-config.js", import.meta.url).href
  );
  const parent = globalThis.foundry.applications.sheets.RollTableSheet.prototype;
  parent._updateObject = (_event, data) => data;
  t.after(() => {
    delete parent._updateObject;
  });
  const pack = "world.test-blades";
  const [one, two] = [1, 2].map((n) => ({
    id: `blade${n}`,
    name: `Sword +${n}`,
    img: `blade${n}.webp`,
    uuid: `Compendium.${pack}.Item.blade${n}`,
  }));
  const index = new Map([one, two].map((d) => [d.id, { _id: d.id, name: d.name }]));
  globalThis.game.packs.set(pack, {
    getIndex: async () => index,
    getDocument: async (id) => [one, two].find((d) => d.id === id),
  });
  const saved = {
    _id: "row",
    text: one.name,
    type: 2,
    documentId: one.id,
    documentCollection: pack,
    img: one.img,
    flags: flags({
      [FLAGS.GENERIC_RESULT_UUID]: one.uuid,
      [FLAGS.GENERIC_RESULT_ORIGINAL_NAME]: one.name,
      [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: one.name,
      [FLAGS.GENERIC_RESULT_CUSTOM_ICON]: one.img,
    }),
  };
  const sheet = { document: { results: new Map([[saved._id, saved]]) } };
  const form = (updates = {}) => ({ ...structuredClone(saved), text: two.name, ...updates });
  for (const Sheet of [
    BetterRollTableBetterConfig,
    BetterRollTableLootConfig,
    BetterRollTableHarvestConfig,
    BetterRollTableStoryConfig,
  ]) {
    const {
      results: [row],
    } = await Sheet.prototype._updateObject.call(sheet, null, { results: [form()] });
    assert.equal(row.documentId, two.id);
    assert.equal(row.img, two.img);
    for (const [flag, value] of [
      [FLAGS.GENERIC_RESULT_UUID, two.uuid],
      [FLAGS.GENERIC_RESULT_CUSTOM_NAME, two.name],
      [FLAGS.GENERIC_RESULT_ORIGINAL_NAME, two.name],
      [FLAGS.GENERIC_RESULT_CUSTOM_ICON, two.img],
    ])
      assert.equal(row.flags[MODULE_ID][flag], value);
  }
  const worldDocs = new Map(
    [one, two].map((doc) => [doc.id, { ...doc, pack: null, documentName: "Item", uuid: `Item.${doc.id}` }]),
  );
  globalThis.game.collections.set("Item", worldDocs);
  const worldRow = form({ documentCollection: "Item" });
  const worldSheet = { document: { results: new Map([[saved._id, { ...saved, documentCollection: "Item" }]]) } };
  const world = await BetterRollTableBetterConfig.prototype._updateObject.call(worldSheet, null, {
    results: [worldRow],
  });
  assert.equal(world.results[0].flags[MODULE_ID][FLAGS.GENERIC_RESULT_UUID], `Item.${two.id}`);
  const flat = {
    "results.0._id": "row",
    "results.0.type": "2",
    "results.0.documentId": one.id,
    "results.0.documentCollection": pack,
    "results.0.text": two.name,
    [`results.0.flags.${MODULE_ID}.${FLAGS.GENERIC_RESULT_CUSTOM_NAME}`]: "Dawnblade",
  };
  globalThis.foundry.utils.expandObject = (flat) => {
    const out = {};
    for (const [key, value] of Object.entries(flat)) setProperty(out, key, value);
    return out;
  };
  const data = await BetterRollTableBetterConfig.prototype._updateObject.call(sheet, null, flat);
  assert.equal(data["results.0.documentId"], two.id);
  assert.equal(data[`results.0.flags.${MODULE_ID}.${FLAGS.GENERIC_RESULT_UUID}`], two.uuid);
  assert.equal(data[`results.0.flags.${MODULE_ID}.${FLAGS.GENERIC_RESULT_CUSTOM_NAME}`], "Dawnblade");
  const alias = form({ text: one.name, flags: flags({ [FLAGS.GENERIC_RESULT_CUSTOM_NAME]: two.name }) });
  const aliasForm = await BetterRollTableBetterConfig.prototype._updateObject.call(sheet, null, { results: [alias] });
  assert.equal(aliasForm.results[0].documentId, one.id);
  index.set("namesake", { _id: "namesake", name: two.name });
  globalThis.ui = { notifications: { warn: () => {} } };
  for (const target of [two.name, "Missing sword"]) {
    await assert.rejects(
      BetterRollTableBetterConfig.prototype._updateObject.call(sheet, null, { results: [form({ text: target })] }),
      /unresolvedResultTarget/,
    );
  }
  const disambiguated = await BetterRollTableBetterConfig.prototype._updateObject.call(sheet, null, {
    results: [form({ text: two.id })],
  });
  assert.equal(disambiguated.results[0].text, two.name);
  assert.equal(disambiguated.results[0].documentId, two.id);
  assert.equal(saved.documentId, one.id);
});

test("crafting integrations require independent world settings and active modules", async (t) => {
  const { game } = globalThis;
  const { craftingProviders } = await import("../src/scripts/rolltables/crafting/integrations/registry.js");
  const providers = new Map(craftingProviders.map((provider) => [provider.id, provider]));
  const { registerSettings } = await import("../src/scripts/rolltables/settings.js");
  const modules = new Map();
  const settings = new Map();
  const values = new Map();
  t.mock.method(game.modules, "get", (id) => modules.get(id));
  t.mock.method(game.settings, "get", (_module, key) => values.get(key) ?? settings.get(key)?.default);
  const savedRegister = game.settings.register;
  game.settings.register = (_module, key, options) => settings.set(key, options);
  t.after(() => {
    if (savedRegister) game.settings.register = savedRegister;
    else delete game.settings.register;
  });
  registerSettings();
  for (const id of ["beavers-crafting", "fabricate", "mastercrafted"]) {
    const option = settings.get(`integration-${id}`);
    assert.deepEqual(
      [option.scope, option.type, option.default, option.requiresReload],
      ["world", Boolean, false, true],
    );
    modules.set(id, { active: true });
    assert.equal(providers.get(id).isEnabled(), false);
  }
  for (const [id, other] of [
    ["beavers-crafting", "mastercrafted"],
    ["mastercrafted", "beavers-crafting"],
  ]) {
    values.clear();
    values.set(`integration-${id}`, true);
    assert.equal(providers.get(id).isEnabled(), true);
    assert.equal(providers.get(other).isEnabled(), false);
    modules.set(id, { active: false });
    assert.equal(providers.get(id).isEnabled(), false);
    modules.set(id, { active: true });
  }
  for (const id of ["hexplorer", "monks-active-tiles"]) {
    modules.set(id, { active: true });
    registerSettings();
    assert.equal(settings.get("default-roll-plus").default, true);
    modules.delete(id);
  }
});

test("crafting providers activate on the correct hook and forward the Beaver API", async (t) => {
  const { craftingProviders, registerCraftingHooks, activateReadyCraftingProviders } =
    await import("../src/scripts/rolltables/crafting/integrations/registry.js");
  const calls = [];
  for (const provider of craftingProviders) {
    t.mock.method(provider, "activate", (...args) => calls.push([provider.id, ...args]));
  }
  const hooks = new Map();
  const previous = globalThis.Hooks;
  globalThis.Hooks = { once: (name, callback) => hooks.set(name, callback) };
  t.after(() => (globalThis.Hooks = previous));

  registerCraftingHooks();
  assert.deepEqual([...hooks.keys()], ["beavers-crafting.ready", "fabricate.ready"]);
  activateReadyCraftingProviders();
  const api = {};
  hooks.get("beavers-crafting.ready")(api);
  hooks.get("fabricate.ready")();
  assert.deepEqual(calls, [["mastercrafted"], ["beavers-crafting", api], ["fabricate"]]);
});

test("Fabricate keeps native rewards and scopes range matches to the successful recipe stage", async (t) => {
  const originalDocument = globalThis.document;
  globalThis.document = new EventTarget();
  t.after(() => (globalThis.document = originalDocument));
  const { game } = globalThis;
  const { default: provider } =
    await import("../src/scripts/rolltables/crafting/integrations/fabricate/index.js?rewards");
  t.mock.method(game.settings, "get", () => true);
  t.mock.method(game.modules, "get", () => ({ active: true }));
  t.mock.method(BRTBetterHelpers, "resolveResultLink", async (row) => ({ document: row.item }));
  const old = { fabricate: game.fabricate, tables: game.tables, packs: game.packs };
  t.after(() => Object.assign(game, old));
  const native = [{ results: [{ itemUuid: "Item.original", quantity: 1 }] }];
  const service = { resolveResultGroups: (disposition) => ({ groups: native, meta: { disposition } }) };
  const engine = {
    resolutionModeService: service,
    _isMisconfigurationDisposition: (disposition) => disposition === "error",
    _isFailureAwardDisposition: (disposition) => disposition === "failure",
    async _createResultItems(actor) {
      await Promise.resolve();
      return this.resolutionModeService.resolveResultGroups(actor.disposition).groups;
    },
  };
  game.fabricate = { getRecipeManager: () => ({ getRecipes: () => [] }), getCraftingEngine: () => engine };
  assert.equal(provider.activate(), true);
  assert.equal(provider.activate(), true);
  const table = (uuid) => ({
    flags: flags({ "fabricate-recipe": "recipe", "crafting-check-step": 2 }),
    testUserPermission: () => true,
    getResultsForRoll: (total) => (total === 15 ? [{ item: { uuid, documentName: "Item" }, getFlag: () => 2 }] : []),
  });
  const world = table("Item.world");
  const packed = table("Item.packed");
  const index = t.mock.fn(async () => [{ _id: "table", flags: packed.flags }]);
  game.tables = [world];
  game.packs = [{ visible: true, documentName: "RollTable", getIndex: index, getDocument: async () => packed }];
  const attempt = (check, stage = "second", disposition = "success") =>
    engine._createResultItems(
      { disposition },
      { id: "recipe", steps: [{ id: "first" }, { id: "second" }] },
      { id: stage },
      null,
      [],
      [],
      check,
    );
  const success = { success: true, value: 3, data: { total: 15 } };
  const expected = (uuid) => [...native, { results: [{ itemUuid: uuid, quantity: 2 }] }];
  const [yes, no] = await Promise.all([attempt(success), attempt({ success: true, value: 6 })]);
  assert.deepEqual(yes, expected("Item.world"));
  assert.equal(no, native);
  assert.equal(index.mock.callCount(), 0);
  for (const check of [
    { ...success, success: false },
    { ...success, cancelled: true },
    { ...success, misconfigured: true },
    { success: true, value: null },
    { success: true, value: 15, data: { zeroPool: true } },
  ]) {
    assert.equal(await attempt(check), native);
  }
  assert.equal(await attempt(success, "first"), native);
  for (const disposition of ["error", "failure", "miss"])
    assert.equal(await attempt(success, "second", disposition), native);
  game.tables = [];
  assert.deepEqual(await attempt(success), expected("Item.packed"));
  assert.equal(engine.resolutionModeService, service);
});

test("Beaver 5 records the chosen DC, awards once on success and leaves unrelated recipes alone", async (t) => {
  const { game, foundry } = globalThis;
  const { default: provider } =
    await import("../src/scripts/rolltables/crafting/integrations/beavers-crafting/index.js?modern-rewards");
  const hooks = new Map();
  const original = { tables: game.tables, hooks: globalThis.Hooks, resolve: foundry.utils.fromUuid };
  t.after(() => {
    game.tables = original.tables;
    globalThis.Hooks = original.hooks;
    foundry.utils.fromUuid = original.resolve;
  });
  globalThis.Hooks = { on: (name, fn) => hooks.set(name.split(".").at(-1), fn) };
  t.mock.method(game.settings, "get", () => true);
  t.mock.method(game.modules, "get", () => ({ active: true }));
  assert.equal(provider.activate({ recipeOf() {}, craftingsOf() {}, registerKind() {} }), true);
  const item = { uuid: "Item.potion", documentName: "Item", name: "Potion", img: "potion.svg" };
  const totals = [];
  const table = {
    uuid: "RollTable.reward",
    flags: flags({ "beavers-crafting-recipe": "Item.recipe", "crafting-check-step": 2 }),
    testUserPermission: () => true,
    getFlag: (_ns, key) => table.flags[MODULE_ID][key],
    getResultsForRoll: (total) => {
      totals.push(total);
      return [{ getFlag: () => 2 }];
    },
  };
  t.mock.method(BRTBetterHelpers, "resolveResultLink", async () => ({ document: item }));
  foundry.utils.fromUuid = async (uuid) => (uuid === table.uuid ? table : { getFlag: () => null });
  game.tables = [table];
  const add = t.mock.fn();
  const tasks = [];
  const ctx = {
    recipeUuid: "Item.recipe",
    data: {},
    recipe: {
      checks: {
        steps: [
          { hits: 2, options: [{}] },
          { hits: 1, options: [{}] },
        ],
      },
      results: [],
    },
    crafting: { checks: { log: [] } },
    results: { add },
    waitFor: (task) => tasks.push(task),
  };
  const start = () => hooks.get("start")(null, null, ctx.waitFor, ctx);
  start();
  await Promise.all(tasks.splice(0));
  for (const [success, margin, dc] of [
    [1, 2, 10],
    [1, 1, 10],
    [1, 3, 12],
  ]) {
    hooks.get("check")(ctx, { check: { type: "SkillTest", data: { dc } } });
    ctx.crafting.checks.log.push({ success, margin });
  }
  hooks.get("finish")(ctx, false);
  assert.equal(tasks.length, 0);
  hooks.get("finish")(ctx, true);
  await Promise.all(tasks.splice(0));
  assert.deepEqual(totals, [15]);
  assert.deepEqual(add.mock.calls[0].arguments[0], {
    kind: "item",
    ref: item.uuid,
    name: item.name,
    img: item.img,
    qty: 2,
  });
  ctx.data = {};
  ctx.recipe.results = [{ options: [{ kind: "table", ref: table.uuid }] }];
  start();
  await Promise.all(tasks.splice(0));
  assert.deepEqual(ctx.data, {});
  ctx.recipeUuid = "Item.unrelated";
  ctx.recipe.results = [];
  start();
  await Promise.all(tasks.splice(0));
  assert.deepEqual(ctx.data, {});
});

test("Beaver wraps all three legacy crafting methods only when the full API is present", async (t) => {
  const { default: beaver } = await import(
    new URL(
      "../src/scripts/rolltables/crafting/integrations/beavers-crafting/index.js?legacy-api-test",
      import.meta.url,
    ).href
  );
  const { game } = globalThis;
  t.mock.method(game.modules, "get", () => ({ active: true }));
  t.mock.method(game.settings, "get", () => true);
  t.mock.method(console, "warn", () => {});
  const previous = {
    wrapper: Object.getOwnPropertyDescriptor(globalThis, "libWrapper"),
    systemInterface: Object.getOwnPropertyDescriptor(globalThis, "beaversSystemInterface"),
  };
  t.after(() => {
    for (const [key, descriptor] of [
      ["libWrapper", previous.wrapper],
      ["beaversSystemInterface", previous.systemInterface],
    ]) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const register = t.mock.fn();
  globalThis.libWrapper = { is_fallback: false, register };
  globalThis.beaversSystemInterface = {};
  class Crafting {
    _rollTableToComponents() {}
    checkTests() {}
  }
  assert.equal(beaver.activate({ Crafting }), false);
  assert.equal(register.mock.callCount(), 0);
  Crafting.prototype.executeOutputMacros = () => {};
  assert.equal(beaver.activate({ Crafting }), true);
  assert.equal(beaver.activate({ Crafting }), true);
  assert.deepEqual(
    register.mock.calls.map(({ arguments: args }) => args[1]),
    [
      'game["beavers-crafting"].Crafting.prototype._rollTableToComponents',
      'game["beavers-crafting"].Crafting.prototype.checkTests',
      'game["beavers-crafting"].Crafting.prototype.executeOutputMacros',
    ],
  );
});

test("crafting provider installs once, on a supported system with a usable API", async (t) => {
  const { CraftingProvider } = await import("../src/scripts/rolltables/crafting/crafting-provider.js");
  const { game } = globalThis;
  const install = t.mock.fn((api) => api?.ready === true);
  const provider = new CraftingProvider({ id: "example", systems: ["dnd5e"], install });
  t.mock.method(console, "warn", () => {});
  t.mock.method(game.modules, "get", () => ({ active: true }));
  t.mock.method(game.settings, "get", () => true);
  const originalSystem = game.system;
  t.after(() => (game.system = originalSystem));

  game.system = { id: "pf2e" };
  assert.equal(provider.activate(), false);
  assert.equal(install.mock.callCount(), 0);
  game.system = { id: "dnd5e" };
  assert.equal(provider.activate(), false);
  assert.equal(provider.active, false);
  assert.equal(provider.activate({ ready: true }), true);
  assert.equal(provider.activate(), true);
  assert.equal(provider.active, true);
  assert.equal(install.mock.callCount(), 2);

  const brokenInstall = t.mock.fn(() => {
    throw new Error("Partial installation");
  });
  const broken = new CraftingProvider({ id: "broken", install: brokenInstall });
  assert.equal(broken.activate(), false);
  assert.equal(broken.activate(), false);
  assert.equal(brokenInstall.mock.callCount(), 1);
});

test("the Roll+ world setting is opt-in without tile integrations and external draws preserve caller contracts", async (t) => {
  const { registerSettings } = await import(new URL("../src/scripts/rolltables/settings.js", import.meta.url).href);
  const { registerDefaultRollPlus, NATIVE_TABLE_DRAW } = await import(
    new URL("../src/scripts/rolltables/default-roll-plus.js", import.meta.url).href
  );
  const settings = new Map();
  const { game } = globalThis;
  const previousSettings = game.settings;
  const previousLibWrapper = globalThis.libWrapper;
  const wrappers = new Map();
  t.after(() => {
    game.settings = previousSettings;
    if (previousLibWrapper === undefined) delete globalThis.libWrapper;
    else globalThis.libWrapper = previousLibWrapper;
  });
  game.settings = { ...previousSettings, register: (_id, name, data) => settings.set(name, data) };
  registerSettings();
  const opt = settings.get("default-roll-plus");
  assert.deepEqual(
    [opt.scope, opt.type, opt.default, opt.config, opt.requiresReload],
    ["world", Boolean, false, true, true],
  );
  globalThis.libWrapper = {
    is_fallback: false,
    register: (id, path, wrapper, mode) => {
      assert.equal(id, MODULE_ID);
      assert.equal(mode, "MIXED");
      wrappers.set(path.split(".").at(-1), wrapper);
    },
  };
  const doc = { id: "result" };
  const roll = { total: 7 };
  const calls = [];
  registerDefaultRollPlus({
    async executeRollPlus(tableDoc, options, args) {
      calls.push({ tableDoc, options, args });
      return { results: [doc], roll, currenciesData: {} };
    },
  });
  const native = t.mock.fn(() => "native draw");
  const single = wrappers.get("draw");
  const many = wrappers.get("drawMany");
  const supplied = { results: [doc], roll };
  assert.equal(await single.call(table, native, supplied), "native draw");
  assert.strictEqual(native.mock.calls[0].arguments[0], supplied);
  assert.equal(await single.call(table, native, { messageMode: "custom-private" }), "native draw");
  assert.equal(await many.call(table, native, 0), "native draw");
  assert.deepEqual(
    await many.call(table, native, "2", { displayChat: false, rollMode: "gmroll", recursive: false, roll }),
    { results: [doc], roll },
  );
  assert.equal(calls[0].tableDoc, table);
  assert.deepEqual(calls[0].options, {
    displayChat: false,
    rollMode: "gmroll",
    recursive: false,
    roll,
    resetTable: false,
  });
  assert.deepEqual(calls[0].args, { number: 2, skipEmptyChat: true });
  await single.call(table, native, { messageMode: "blind" });
  assert.equal(calls[1].options.rollMode, "blindroll");
  assert.equal(calls[1].options.displayChat, true);
  assert.equal(calls[1].args.number, null);
  const localMode = t.mock.method(game.settings, "get", () => "selfroll");
  await single.call(table, native);
  assert.equal(calls[2].options.rollMode, "selfroll");
  assert.deepEqual(localMode.mock.calls[0].arguments, ["core", "rollMode"]);
  assert.equal(await many.call(table, native, 1, { [NATIVE_TABLE_DRAW]: true }), "native draw");
  assert.equal(calls.length, 3);
});

test("Foundry 14 text draws expose the evaluated command to Monk's and preserve authored labels", async () => {
  for (const [label, expected] of [
    ["/roll 7", "Rolled: 7"],
    ["Treasure", "Treasure"],
  ]) {
    const data = { type: 0, name: label, description: "<p>/roll 7</p>", flags: {} };
    const source = {
      toObject: () => structuredClone(data),
      clone: (changes) => ({ ...data, ...changes }),
    };
    const [result] = await new BetterResults(table, [source], false, "better").buildResults();
    assert.equal(result.name, expected);
    assert.equal(result.description, "Rolled: 7");
    assert.equal(data.description, "<p>/roll 7</p>");
  }
});

test("external draws stop at exhaustion and leave resetting to the caller", async () => {
  const exhausted = { ...table, results: [{ drawn: true }], replacement: false, isOwner: true };
  const roller = new BetterRollTable(exhausted, { resetTable: false });
  assert.deepEqual((await roller.rollManyOnTable(2)).results, []);
});

test("the v14 adapter sends a player's private draw to the GM using native queries and document references", async (t) => {
  const { game, CONFIG } = globalThis;
  const { registerGameplayQueries, requestChatCardAsGM } = await import(
    new URL("../src/scripts/rolltables/socket.js", import.meta.url).href
  );
  const { moduleSocket } = await import(new URL("../src/scripts/socket/module-socket.js", import.meta.url).href);
  const { BetterChatCard } = await import(
    new URL("../src/scripts/rolltables/tables/better/brt-chat-card.js", import.meta.url).href
  );
  const saved = { user: game.user, users: game.users, queries: CONFIG.queries, fromUuid: globalThis.fromUuid };
  const sender = { id: "player", active: true, isGM: false, can: (key) => key === "QUERY_USER" };
  const gm = {
    id: "gm",
    active: true,
    isGM: true,
    async query(action, payload) {
      assert.equal(game.user, sender);
      game.user = gm;
      try {
        return await CONFIG.queries[action](structuredClone(payload), { user: sender });
      } finally {
        game.user = sender;
      }
    },
  };
  CONFIG.queries = {};
  game.user = sender;
  game.users = {
    get: (id) => [gm, sender].find((u) => u.id === id),
    activeGM: gm,
    filter: (fn) => [gm, sender].filter(fn),
  };
  t.after(() => {
    moduleSocket.dispose();
    game.user = saved.user;
    game.users = saved.users;
    if (saved.queries === undefined) delete CONFIG.queries;
    else CONFIG.queries = saved.queries;
    if (saved.fromUuid === undefined) delete globalThis.fromUuid;
    else globalThis.fromUuid = saved.fromUuid;
    delete TestRoll.fromData;
  });
  const doc = {
    documentName: "RollTable",
    uuid: "RollTable.t",
    getFlag: () => undefined,
    testUserPermission: (user, level) => user === sender && level === "OBSERVER",
  };
  const row = {
    uuid: "RollTable.t.TableResult.r",
    documentName: "TableResult",
    parent: doc,
    type: 0,
    description: "<p>/roll 1d4</p>",
    toObject: () => ({
      type: 0,
      name: "Reward",
      description: "<p>/roll 1d4</p>",
      flags: flags({ [FLAGS.GENERIC_RESULT_HIDDEN_TABLE]: true }),
    }),
  };
  globalThis.fromUuid = async (id) => ({ [doc.uuid]: doc, [row.uuid]: row })[id];
  class SentRoll {
    toJSON() {
      return { formula: "1d4", total: 3 };
    }
  }
  TestRoll.fromData = (data) => Object.assign(new SentRoll(), data);
  registerGameplayQueries();
  moduleSocket.activate();
  const messages = [];
  const { LootChatCard } = await import(
    new URL("../src/scripts/rolltables/tables/loot/loot-chat-card.js", import.meta.url).href
  );
  const { HarvestChatCard } = await import(
    new URL("../src/scripts/rolltables/tables/harvest/harvest-chat-card.js", import.meta.url).href
  );
  let printedCurrency;
  for (const [type, Card] of [
    ["better", BetterChatCard],
    ["loot", LootChatCard],
    ["harvest", HarvestChatCard],
  ]) {
    t.mock.method(Card.prototype, "createChatCard", function (table, additionalRolls) {
      printedCurrency = this.currencyData;
      messages.push({
        type,
        table,
        author: game.user,
        text: this.betterResults[0].text,
        hidden: this.atLeastOneRollIsHidden,
        quantity: this.betterResults[0].quantity,
        total: this.roll.total,
        additional: additionalRolls.map((r) => [r instanceof SentRoll, r.total]),
        rollMode: this.rollMode,
      });
    });
    await requestChatCardAsGM(
      doc,
      [{ uuid: row.uuid, description: "Rolled: 3", quantity: 2 }],
      "gmroll",
      new SentRoll(),
      type,
      [new SentRoll()],
    );
    assert.deepEqual(messages.at(-1), {
      type,
      table: doc,
      author: gm,
      text: "Rolled: 3",
      hidden: true,
      quantity: 2,
      total: 3,
      additional: [[true, 3]],
      rollMode: "gmroll",
    });
  }
  const { publishRollCard } = await import("../src/scripts/rolltables/tables/chat-card.js");
  doc.getFlag = (_ns, key) => (key === FLAGS.LOOT_CURRENCY_STRING_KEY ? "2gp" : undefined);
  row.description = "/currency 1d4sp";
  row.toObject = () => ({ uuid: row.uuid, type: 0, name: "Reward", description: row.description });
  const builder = new BetterResults(doc, [row.toObject()], false, "loot");
  const prepared = await builder.buildResults([{ unit: "gp", formula: "2" }], ["1d4gp"]);
  assert.deepEqual(builder.getCurrencyData(), { gp: 7, sp: 3 });
  const dice = t.mock.method(TestRoll, "create");
  for (const [type, card] of [
    ["loot", new LootChatCard(prepared, builder.getCurrencyData(), "gmroll", new SentRoll())],
    ["harvest", new HarvestChatCard(prepared, "gmroll", new SentRoll(), builder.getCurrencyData())],
  ]) {
    await publishRollCard(card, doc, type);
    assert.deepEqual(printedCurrency, builder.getCurrencyData());
  }
  assert.equal(dice.mock.callCount(), 0);
  for (const invalid of [{ gp: "1d4" }, { unknown: 7 }]) {
    await assert.rejects(
      requestChatCardAsGM(doc, [], "gmroll", null, "loot", [], invalid),
      /Invalid Roll\+ currency totals/,
    );
  }
  await assert.rejects(moduleSocket.compat.executeAsGM("invokeBetterTableRollArr", doc.uuid, {}), /not authorized/);
  doc.testUserPermission = () => false;
  await assert.rejects(requestChatCardAsGM(doc, [{ uuid: row.uuid }], "gmroll", null, "better"), /not authorized/);
  assert.equal(messages.length, 5);
});

test("changing a crafting recipe retains Disabled while a first link selects an available check", async () => {
  const { stepForRecipeLink } = await import("../src/scripts/rolltables/crafting/tables.js");
  assert.equal(stepForRecipeLink(0, 3, true), 0);
  assert.equal(stepForRecipeLink(0, 3, false), 1);
  assert.equal(stepForRecipeLink(2, 3, true), 2);
  assert.equal(stepForRecipeLink(2, 3, false), 2);
  assert.equal(stepForRecipeLink(3, 1, true), 1);
  assert.equal(stepForRecipeLink(2, 0, true), 0);
  assert.equal(stepForRecipeLink(0, 0, false), 0);
});

test("recipe hint follows the saved recipe and stage, including saves without a render", async () => {
  const { updateRecipeSaveHint } = await import("../src/scripts/rolltables/crafting/recipe-controls.js");
  const saved = { "fabricate-recipe": "first", "crafting-check-step": 0 };
  const table = { getFlag: (_module, key) => saved[key] };
  const step = { value: "0" };
  const recipe = { name: "flags.better-rolltables.fabricate-recipe", value: "first" };
  const hint = { classList: { toggle() {} }, textContent: "" };
  const zone = { querySelectorAll: () => [recipe], querySelector: () => hint };
  const root = { querySelector: (selector) => (selector === ".brt-recipe-control" ? zone : step) };
  function expectHint(key) {
    updateRecipeSaveHint(root, table);
    assert.equal(hint.textContent, "better-rolltables.Crafting." + key);
  }
  expectHint("DropRecipe");
  step.value = "1";
  expectHint("PendingSave");
  step.value = "0";
  expectHint("DropRecipe");
  recipe.value = "";
  expectHint("PendingSave");
  recipe.value = "first";
  expectHint("DropRecipe");
  recipe.value = "second";
  expectHint("PendingSave");
  saved["fabricate-recipe"] = "second";
  expectHint("DropRecipe");
});

test("crafting rewards select the available matching Item rows and respect zero and formula quantities", async (t) => {
  const { craftingRewards, craftingStep } = await import(
    new URL("../src/scripts/rolltables/crafting/tables.js", import.meta.url).href
  );
  for (const [value, expected] of [
    [undefined, 0],
    ["", 0],
    [-1, 0],
    [1.5, 0],
    ["2", 2],
  ]) {
    assert.equal(craftingStep({ getFlag: () => value }), expected);
  }
  const item = { documentName: "Item" };
  const entry = (doc, custom, fallback) => ({
    doc,
    getFlag: (_module, key) => (key === FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY ? custom : fallback),
  });
  const rows = [entry(item, 0, "4"), entry({ documentName: "Actor" }, 1), entry(item, "", "1d4"), entry(item)];
  t.mock.method(BRTBetterHelpers, "resolveResultLink", async (row) => ({ document: row.doc }));
  const totals = [];
  const quality = {
    getResultsForRoll(total) {
      totals.push(total);
      return total === 15 ? rows : [];
    },
  };
  assert.deepEqual(await craftingRewards(quality, 15), [
    { item, quantity: 3 },
    { item, quantity: 1 },
  ]);
  assert.deepEqual(await craftingRewards(quality, 14), []);
  assert.deepEqual(await craftingRewards(quality, null), []);
  assert.deepEqual(totals, [15, 14]);
});

test("registered Item Piles currencies come from each primary and secondary record", (t) => {
  const { game } = globalThis;
  const primary = { primary: true, name: "Gold", abbreviation: "{#}GP", exchange: 1, data: {}, img: "gold.png" };
  const secondary = { primary: false, name: "Gems", abbreviation: "{#}GEM", exchange: 5, data: {}, img: "gem.png" };
  const previous = game.itempiles.API;
  game.itempiles.API = { ...previous, CURRENCIES: [primary], SECONDARY_CURRENCIES: [secondary] };
  t.after(() => {
    game.itempiles.API = previous;
  });
  assert.deepEqual(ItemPiles.retrieveCurrenciesRegistered(), [primary, { ...secondary, abbreviation: "gem" }]);
});

test("an exhausted table has no available range and does not roll", async () => {
  const range = await BRTBetterHelpers.retrieveAvailableRange({ results: [{ drawn: true, range: [1, 4] }] });
  assert.deepEqual(range, [null, null]);
});

test("item filters read any system property and never hide items on an unknown operator", () => {
  const items = [
    { name: "Common blade", system: { rarity: "common", price: { value: 10 } }, flags: { custom: { tier: 1 } } },
    { name: "Rare blade", system: { rarity: "rare", price: { value: 500 }, properties: ["mgc"] } },
    { name: "Legendary blade", system: { rarity: "legendary", price: { value: 5000 } } },
  ];
  const names = (filters) => filterItemsData(items, filters).map((item) => item.name);
  assert.deepEqual(names([{ path: "system.rarity", value: "rare" }]), ["Rare blade"]);
  // A text field sends strings, so a numeric property must still match.
  assert.deepEqual(names([{ path: "system.price.value", operator: "lte", value: "500" }]), [
    "Common blade",
    "Rare blade",
  ]);
  assert.deepEqual(names([{ path: "system.rarity", operator: "in", value: "common,rare" }]), [
    "Common blade",
    "Rare blade",
  ]);
  assert.deepEqual(names([{ path: "system.properties", operator: "includes", value: "mgc" }]), ["Rare blade"]);
  assert.deepEqual(names([{ path: "flags.custom.tier", operator: "exists" }]), ["Common blade"]);
  // Filters combine with AND.
  assert.deepEqual(
    names([
      { path: "system.price.value", operator: "gte", value: 500 },
      { path: "system.rarity", operator: "neq", value: "legendary" },
    ]),
    ["Rare blade"],
  );
  // A typo must not empty a merchant, and no filters keep the original list.
  assert.deepEqual(filterItemsData(items, [{ path: "system.rarity", operator: "unknown", value: "x" }]), items);
  assert.equal(filterItemsData(items, []), items);
  assert.equal(itemFilterMatches(items[1], { path: "system.rarity", value: "rare" }), true);
  assert.equal(itemFilterMatches(items[1], { path: "system.rarity", value: "common" }), false);
});

test("item filters read array indexes and a comma separated includes list", () => {
  const items = [
    { name: "Potion", system: { rarities: [{ type: "common" }], properties: ["mgc", "healing"] } },
    { name: "Wand", system: { rarities: [{ type: "rare" }], properties: ["mgc"] } },
    { name: "Rock", system: { rarities: [], properties: [] } },
  ];
  const names = (filters) => filterItemsData(items, filters).map((item) => item.name);
  // The path is a plain string: bracket notation reaches the array entry.
  assert.deepEqual(names([{ path: "system.rarities[0].type", value: "rare" }]), ["Wand"]);
  assert.deepEqual(names([{ path: "system.rarities.0.type", value: "common" }]), ["Potion"]);
  assert.deepEqual(names([{ path: 'system["rarities"][0]["type"]', value: "common" }]), ["Potion"]);
  // includes matches any entry of a comma separated list, on an array and on a text property.
  assert.deepEqual(names([{ path: "system.properties", operator: "includes", value: "healing, mgc" }]), [
    "Potion",
    "Wand",
  ]);
  assert.deepEqual(names([{ path: "system.properties", operator: "includes", value: "mgc", negate: true }]), ["Rock"]);
  // Every entry is trimmed, so a spaced list is not a literal value.
  assert.equal(names([{ path: "system.properties", operator: "includes", value: " healing , mgc " }]).length, 2);
  const text = { system: { description: "Deals fire damage" } };
  assert.equal(
    itemFilterMatches(text, { path: "system.description", operator: "includes", value: "cold, fire" }),
    true,
  );
  assert.equal(
    itemFilterMatches(text, { path: "system.description", operator: "includes", value: "cold, acid" }),
    false,
  );
});

test("item filters compare numbers, booleans and text, and honor the enabled and negate toggles", () => {
  const items = [
    { name: "Dagger", system: { rarity: "Common", price: { value: 2 }, level: 0, equipped: false } },
    { name: "Sword", system: { rarity: "rare", price: { value: 15 }, level: 3, equipped: true } },
    { name: "Plate", system: { rarity: "RARE", price: { value: "1500" }, level: 10, equipped: true } },
  ];
  const names = (filters) => filterItemsData(items, filters).map((item) => item.name);

  // Text ignores case, and numbers typed in a text field compare as numbers.
  assert.deepEqual(names([{ path: "system.rarity", value: "rare" }]), ["Sword", "Plate"]);
  assert.deepEqual(names([{ path: "system.price.value", operator: "eq", value: "15" }]), ["Sword"]);
  assert.deepEqual(names([{ path: "system.price.value", operator: "gt", value: "10" }]), ["Sword", "Plate"]);
  assert.deepEqual(names([{ path: "system.level", operator: "lte", value: 3 }]), ["Dagger", "Sword"]);
  // Booleans compare as booleans, not as text.
  assert.deepEqual(names([{ path: "system.equipped", value: "true" }]), ["Sword", "Plate"]);
  assert.deepEqual(names([{ path: "system.equipped", value: false }]), ["Dagger"]);
  // A list tolerates the spaces typed after the commas.
  assert.deepEqual(names([{ path: "system.rarity", operator: "in", value: "common, rare" }]), [
    "Dagger",
    "Sword",
    "Plate",
  ]);
  assert.deepEqual(names([{ path: "system.rarity", operator: "nin", value: "rare" }]), ["Dagger"]);

  // "Not" hides the items that satisfy the condition.
  assert.deepEqual(names([{ path: "system.rarity", value: "rare", negate: true }]), ["Dagger"]);
  // A turned off row stays on the table without filtering.
  assert.equal(filterItemsData(items, [{ path: "system.rarity", value: "rare", enabled: false }]), items);
  // An incomplete row never empties the merchant.
  assert.deepEqual(filterItemsData(items, [{ path: "system.rarity", value: "  " }]), items);
  assert.deepEqual(filterItemsData(items, [{ path: "system.rarity", operator: "in", value: "" }]), items);
  // A typo in the operator keeps the items even with "Not" enabled.
  assert.deepEqual(
    filterItemsData(items, [{ path: "system.rarity", operator: "nope", value: "rare", negate: true }]),
    items,
  );
});

test("mixed positive and negated conditions merge with AND and report contradictions", () => {
  const items = [
    { name: "Rare potion", system: { rarity: "rare", type: { value: "consumable" } } },
    { name: "Rare blade", system: { rarity: "rare", type: { value: "weapon" } } },
    { name: "Common blade", system: { rarity: "common", type: { value: "weapon" } } },
    { name: "Legendary potion", system: { rarity: "legendary", type: { value: "consumable" } } },
  ];
  const names = (filters) => filterItemsData(items, filters).map((item) => item.name);

  // A AND NOT B: a positive row and a negated row on different properties.
  assert.deepEqual(
    names([
      { path: "system.rarity", value: "rare" },
      { path: "system.type.value", value: "consumable", negate: true },
    ]),
    ["Rare blade"],
  );
  // (A OR B) AND NOT C: the list operator stays a single positive term.
  assert.deepEqual(
    names([
      { path: "system.rarity", operator: "in", value: "rare, legendary" },
      { path: "system.type.value", value: "consumable", negate: true },
    ]),
    ["Rare blade"],
  );
  // Two rows that exclude each other cannot keep any item.
  assert.deepEqual(
    names([
      { path: "system.rarity", value: "rare" },
      { path: "system.rarity", value: "RARE", negate: true },
    ]),
    [],
  );

  const merged = describeItemFilters([
    { path: "system.rarity", value: "rare" },
    { path: "system.type.value", value: "consumable", negate: true },
    { path: "system.price.value", value: "10", enabled: false },
  ]);
  assert.deepEqual(merged.terms, [
    { path: "system.rarity", operator: "eq", value: "rare", negate: false },
    { path: "system.type.value", operator: "eq", value: "consumable", negate: true },
  ]);
  assert.equal(merged.contradiction, false);
  assert.equal(
    describeItemFilters([
      { path: "system.rarity", value: "rare" },
      { path: "system.rarity", value: "RARE", negate: true },
    ]).contradiction,
    true,
  );
  // A negated row alone is not a contradiction, and no active row has no terms.
  assert.equal(describeItemFilters([{ path: "system.rarity", value: "rare", negate: true }]).contradiction, false);
  assert.deepEqual(describeItemFilters([]), { terms: [], contradiction: false });
});

test("item filters saved on a table flag are normalized and drive the result filtering", async () => {
  const { itemFiltersFromTable, itemFiltersHint } = await import(
    new URL("../src/scripts/rolltables/tables/item-filters-control.js", import.meta.url).href
  );
  const stored = [
    { path: " system.rarity ", operator: "in", value: " common, rare " },
    { path: "   ", operator: "eq", value: "dropped" },
    { path: "system.price.value", value: 10 },
    { path: "system.rarity", operator: "unknown", value: "x" },
  ];
  const table = {
    getFlag: (scope, key) => (scope === MODULE_ID && key === FLAGS.GENERIC_ITEM_FILTERS_KEY ? stored : undefined),
  };
  assert.deepEqual(itemFiltersFromTable(table), [
    { path: "system.rarity", operator: "in", value: "common, rare", enabled: true, negate: false },
    { path: "system.price.value", operator: "eq", value: 10, enabled: true, negate: false },
    { path: "system.rarity", operator: "unknown", value: "x", enabled: true, negate: false },
  ]);
  assert.deepEqual(itemFiltersFromTable({ getFlag: () => undefined }), []);
  assert.deepEqual(itemFiltersFromTable(undefined), []);
  assert.equal(itemFiltersHint([]), `${MODULE_ID}.ItemFilters.None`);
  assert.equal(itemFiltersHint([{ path: "system.rarity" }]), `${MODULE_ID}.ItemFilters.Active`);
  assert.equal(itemFiltersHint([{ path: "system.rarity", enabled: false }]), `${MODULE_ID}.ItemFilters.DisabledOnly`);
  assert.equal(
    itemFiltersHint([{ path: "system.rarity" }, { path: "system.price.value", enabled: false }]),
    `${MODULE_ID}.ItemFilters.ActiveWithDisabled`,
  );

  const items = [
    { name: "Common blade", system: { rarity: "common" } },
    { name: "Rare blade", system: { rarity: "rare" } },
  ];
  // A condition on a property the items do not have hides them, and an unknown operator keeps them.
  assert.deepEqual(filterItemsData(items, itemFiltersFromTable(table)), []);
  const rarityTable = { getFlag: () => [{ path: "system.rarity", operator: "in", value: "common,rare" }] };
  assert.deepEqual(
    filterItemsData(items, itemFiltersFromTable(rarityTable)).map((item) => item.name),
    ["Common blade", "Rare blade"],
  );
});

test("item filters select the drawn results before the conversion and draw again the rejected ones", async (t) => {
  const game = globalThis.game;
  const result = { text: "Sword", flags: { [MODULE_ID]: { "brt-skill-value": 12 } } };
  const itemData = { name: "Sword", system: { rarity: "rare" } };

  // A result flag is read on the result, an item property on the resolved item.
  assert.equal(
    itemFilterMatchesResult(result, itemData, {
      path: `flags.${MODULE_ID}.brt-skill-value`,
      operator: "lte",
      value: "15",
    }),
    true,
  );
  assert.equal(
    itemFilterMatchesResult(result, itemData, {
      path: `flags.${MODULE_ID}.brt-skill-value`,
      operator: "lte",
      value: "10",
    }),
    false,
  );
  assert.equal(itemFilterMatchesResult(result, itemData, { path: "system.rarity", value: "rare" }), true);
  // An explicit scope never falls back to the other source.
  assert.equal(
    itemFilterMatchesResult(result, itemData, { path: "system.rarity", value: "rare", scope: "result" }),
    false,
  );
  assert.equal(
    itemFilterMatchesResult(result, itemData, {
      path: `flags.${MODULE_ID}.brt-skill-value`,
      operator: "lte",
      value: "15",
      scope: "item",
    }),
    false,
  );

  // Five requested results: the three rejected draws are drawn again instead of being dropped.
  const draws = [
    [
      { id: 1, flags: { value: 20 } },
      { id: 2, flags: { value: 5 } },
      { id: 3, flags: { value: 30 } },
      { id: 4, flags: { value: 10 } },
      { id: 5, flags: { value: 40 } },
    ],
    [
      { id: 6, flags: { value: 1 } },
      { id: 7, flags: { value: 2 } },
      { id: 8, flags: { value: 3 } },
    ],
  ];
  const requested = [];
  const api = {
    betterTables: {
      executeRollPlus: async (_table, options) => {
        requested.push(options.rollsAmount);
        return { results: draws.shift() ?? [] };
      },
    },
    resultToItemData: t.mock.fn(async (drawn) => ({ name: `Item ${drawn.id}`, flags: drawn.flags })),
  };
  t.mock.method(game.modules, "get", (id) => (id === MODULE_ID ? { active: true, api } : undefined));

  const { results, resolvedItems } = await ItemPiles._drawFilteredResults({ id: "table" }, { rollsAmount: 5 }, [
    { path: "flags.value", operator: "lte", value: 15, enabled: true, negate: false },
  ]);

  assert.deepEqual(
    results.map((drawn) => drawn.id),
    [2, 4, 6, 7, 8],
  );
  assert.deepEqual(requested, [5, 3]);
  assert.equal(resolvedItems.get(results[0]).name, "Item 2");
});

test("the property picker lists the result flags and the item paths without rolling the table", async (t) => {
  const game = globalThis.game;
  const { itemFilterProperties } = await import(
    new URL("../src/scripts/rolltables/tables/item-filters-control.js", import.meta.url).href
  );
  const results = [
    {
      toObject: () => ({
        text: "Sword",
        img: "sword.png",
        flags: { [MODULE_ID]: { "brt-skill-value": 12 } },
        documentUuid: "Item.sword",
      }),
    },
    { toObject: () => ({ text: "Gold", img: "gold.png", flags: {} }) },
  ];
  const item = {
    toObject: () => ({
      documentName: "Item",
      name: "Sword",
      type: "weapon",
      system: {
        rarity: "rare",
        price: { value: 15 },
        description: { value: "A blade" },
        // dnd5e stores these as a Set; the picker must still expose the indexed entry.
        rarities: new Set(["rare"]),
        properties: ["mgc"],
        activities: [{ type: "attack" }],
      },
    }),
  };
  const api = { resultToItemData: t.mock.fn(async () => item) };
  t.mock.method(game.modules, "get", (id) => (id === MODULE_ID ? { active: true, api } : undefined));

  const properties = await itemFilterProperties({ results });
  const byPath = new Map(properties.map((property) => [property.path, property]));

  assert.equal(byPath.get("text").value, "Sword");
  assert.equal(byPath.get(`flags.${MODULE_ID}.brt-skill-value`).value, "12");
  assert.equal(byPath.get("system.rarity").value, "rare");
  assert.equal(byPath.get("system.price.value").value, "15");
  // A Set and an array expose their first entry with the index, so the path can be picked.
  assert.equal(byPath.get("system.rarities").value, "rare");
  assert.equal(byPath.get("system.rarities[0]").value, "rare");
  assert.equal(byPath.get("system.properties[0]").value, "mgc");
  assert.equal(byPath.get("system.activities[0].type").value, "attack");
  // The item is resolved once, from the first result that points to a document.
  assert.equal(api.resultToItemData.mock.callCount(), 1);
  // A property that is not on the item is not invented.
  assert.equal(byPath.has("system.level"), false);
});

test("zero and exhausted inventory draws preserve drawn rows and pay no table currency", async (t) => {
  const { BetterTables } = await import("../src/scripts/rolltables/better-tables.js");
  const source = {
    ...table,
    uuid: "RollTable.stock",
    isOwner: true,
    replacement: false,
    results: [{ drawn: true }],
    getFlag: (_ns, key) => (key === FLAGS.LOOT_CURRENCY_STRING_KEY ? "7gp" : undefined),
    resetResults() {
      this.results[0].drawn = false;
    },
  };
  const reset = t.mock.method(source, "resetResults");
  const betterTables = new BetterTables();
  for (const [amount, resetTable] of [
    [0, true],
    ["0", true],
    [1, false],
  ]) {
    const draw = await betterTables.betterTableRollV2(source, { displayChat: false, rollsAmount: amount, resetTable });
    assert.deepEqual(draw, { results: [], currenciesData: {} });
    assert.equal(source.results[0].drawn, true);
  }
  assert.equal(reset.mock.callCount(), 0);
  const currencyOnly = { ...source, results: [], replacement: true };
  for (const [amount, reward] of [
    [0, {}],
    [1, { gp: 7 }],
  ]) {
    assert.deepEqual(
      await betterTables.betterTableRollV2(currencyOnly, {
        rollsAmount: amount,
        resetTable: false,
        displayChat: false,
      }),
      { results: [], currenciesData: reward },
    );
  }
});

for (const packed of [false, true]) {
  test(`filtered ${packed ? "compendium" : "world"} inventory draws consume only the requested matching rows`, async (t) => {
    const { game } = globalThis;
    const { BetterTables } = await import("../src/scripts/rolltables/better-tables.js");
    const rows = ["A", "Weapon", "B", "C"].map((name) => ({ name, text: name, id: name, type: 0, drawn: false }));
    const doc = {
      ...table,
      uuid: packed ? "Compendium.lab.goods.RollTable.stock" : "RollTable.stock",
      pack: packed ? "lab.goods" : null,
      replacement: false,
      results: rows,
      isOwner: true,
    };
    const api = {
      betterTables: new BetterTables(),
      resultToItemData: (row) => ({ name: row.name, type: row.name === "Weapon" ? "weapon" : "loot" }),
    };
    t.mock.method(game.modules, "get", () => ({ api }));
    // Make the first pair one match and one rejection. Use the roller's actual availability rules.
    t.mock.method(BetterRollTable.prototype, "drawMany", async function (_n, { packDraws }) {
      const row = rows.find((candidate) => this.isResultAvailable(candidate, packDraws));
      if (row && packed) packDraws.add(row);
      else if (row) row.drawn = true;
      return { roll: { total: 1 }, results: row ? [row] : [] };
    });
    const draw = () =>
      ItemPiles._drawFilteredResults(doc, { displayChat: false, rollsAmount: 2, resetTable: false }, [
        { path: "type", scope: "item", value: "loot" },
      ]);
    const names = async () => (await draw()).results.map((row) => row.name);
    assert.deepEqual(await names(), ["A", "B"]);
    assert.equal(rows[3].drawn, false);
    if (packed) {
      rows.splice(2);
      assert.deepEqual(await names(), ["A"]);
      assert.deepEqual(await names(), ["A"]);
      assert.ok(rows.every((row) => !row.drawn));
    }
  });
}

test("Story Roll+ publishes public and GM passages from one evaluation, including GM-only stories", async (t) => {
  const { BetterTables } = await import("../src/scripts/rolltables/better-tables.js");
  const { game } = globalThis;
  const saved = [globalThis.ChatMessage, game.users];
  t.after(() => {
    [globalThis.ChatMessage, game.users] = saved;
  });
  game.users = [{ id: "p" }, { id: "gm", isGM: true }, { id: "assistant", isGM: true }];
  const messages = [];
  globalThis.ChatMessage = {
    create: async (data) => {
      messages.push(data);
      return data;
    },
  };
  let publicText = "Public story";
  t.mock.method(StoryBuilder.prototype, "getGeneratedStory", () => publicText);
  t.mock.method(StoryBuilder.prototype, "getGeneratedStoryGM", () => "Secret passage");
  const parse = t.mock.method(StoryBuilder.prototype, "drawStory", async () => {});
  t.mock.method(BetterRollTable.prototype, "betterRoll", async () => ({ results: [{ name: "Page", type: 0 }] }));
  const betterTables = new BetterTables();
  const roll = () =>
    betterTables.betterTableRoll(table, { rollAsTableType: "story", rollMode: "publicroll", displayChat: true });
  await roll();
  assert.equal(messages.length, 2);
  assert.match(messages[0].content, /Public story/);
  assert.equal(messages[0].whisper, undefined);
  assert.match(messages[1].content, /Secret passage/);
  assert.deepEqual(messages[1].whisper, ["gm", "assistant"]);
  publicText = "";
  messages.length = 0;
  await roll();
  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0].whisper, ["gm", "assistant"]);
  assert.equal(parse.mock.callCount(), 2);
});

test("actor-list item API concatenates inventory data in table order and skips empty results", async (t) => {
  const { default: api } = await import("../src/scripts/rolltables/api.js");
  const { RetrieveHelpers } = await import("../src/scripts/rolltables/lib/retrieve-helpers.js");
  const draws = [[{ name: "Rope", quantity: 2 }], [], [{ name: "Shield", quantity: 1 }]];
  t.mock.method(RetrieveHelpers, "getActorAsync", async () => ({}));
  t.mock.method(api, "retrieveActorList", async () => ({
    rollTableList: draws.map((_, index) => ({ rollTable: index })),
  }));
  t.mock.method(api, "retrieveItemsDataFromRollTableResult", async ({ table }) => draws[table]);
  assert.deepEqual(await api.retrieveItemsDataFromRollTableResultActorList({}), [draws[0][0], draws[2][0]]);
});

test("restocking a linked token with a zero loot count neither unlinks it nor credits the table currency", async (t) => {
  const { populateSceneTokens } = await import("../src/scripts/rolltables/tables/token-rewards.js");
  const token = {
    id: "smith",
    uuid: "Scene.test.Token.smith",
    actorId: "actor",
    actorLink: true,
    actor: { items: [] },
    update: t.mock.fn(),
  };
  const globals = [globalThis.canvas, globalThis.ui];
  t.after(() => {
    [globalThis.canvas, globalThis.ui] = globals;
  });
  globalThis.canvas = { scene: { tokens: new Map([[token.id, token]]) } };
  globalThis.ui = { notifications: { error: assert.fail } };
  const source = {
    ...table,
    uuid: "RollTable.stock",
    isOwner: true,
    replacement: false,
    results: [{ drawn: true }],
    getFlag: (_ns, key) =>
      ({ [FLAGS.TABLE_TYPE_KEY]: "loot", [FLAGS.LOOT_AMOUNT_KEY]: "0", [FLAGS.LOOT_CURRENCY_STRING_KEY]: "7gp" })[key],
    testUserPermission: () => true,
    resetResults: t.mock.fn(),
  };
  const addItems = t.mock.method(ItemPiles, "addItems", assert.fail);
  const addCoins = t.mock.method(ItemPiles, "addCurrencies", assert.fail);
  await populateSceneTokens(source, [token], { displayChat: false }, { includeCurrency: true });
  assert.equal(token.update.mock.callCount(), 0);
  assert.equal(source.resetResults.mock.callCount(), 0);
  assert.equal(addItems.mock.callCount(), 0);
  assert.equal(addCoins.mock.callCount(), 0);
});

test("two visits to one world deck consume different rows within each parent operation", async (t) => {
  const { game } = globalThis;
  const link = { type: 1, documentCollection: "RollTable", documentId: "deck" };
  const rows = ["A", "B"].map((text) => ({ type: 0, text, drawn: true }));
  const reset = t.mock.fn(() =>
    rows.forEach((row) => {
      row.drawn = false;
    }),
  );
  const deck = {
    ...table,
    uuid: "RollTable.deck",
    documentName: "RollTable",
    isOwner: true,
    replacement: false,
    results: rows,
    resetResults: reset,
  };
  const parent = { ...table, results: [link] };
  const collections = game.collections;
  game.collections = new Map([["RollTable", new Map([["deck", deck]])]]);
  t.after(() => {
    game.collections = collections;
  });
  t.mock.method(BetterRollTable.prototype, "drawMany", function () {
    if (this.table === parent) return { roll: { total: 1 }, results: [link] };
    const next = rows.find((row) => !row.drawn);
    next.drawn = true;
    return { roll: { total: 1 }, results: [next] };
  });
  for (let i = 1; i <= 2; i++) {
    const roller = new BetterRollTable(parent, { resetTable: true });
    await roller.initialize();
    assert.deepEqual(
      (await roller.betterRoll(2)).results.map((r) => r.text),
      ["A", "B"],
    );
    assert.equal(reset.mock.callCount(), i);
  }
});

test("a rowless nested currency reward carries the link and table awards through inventory filters", async (t) => {
  const { game } = globalThis;
  const { prepareRollPlus } = await import("../src/scripts/rolltables/core/brt-table.js");
  const link = {
    type: 1,
    documentCollection: "RollTable",
    documentId: "wallet",
    flags: flags({
      [FLAGS.GENERIC_RESULT_CUSTOM_QUANTITY]: 2,
      [FLAGS.GENERIC_RESULT_CURRENCIES]: [{ unit: "sp", formula: "3" }],
    }),
  };
  const wallet = {
    ...table,
    documentName: "RollTable",
    getFlag(_module, key) {
      if (key === FLAGS.LOOT_CURRENCY_STRING_KEY) return "7gp";
      if (key === FLAGS.HIDDEN_TABLE) return true;
    },
  };
  const parent = {
    ...table,
    results: [link],
    getFlag(_module, key) {
      if (key === FLAGS.GENERIC_ITEM_FILTERS_KEY) return [{ path: "type", scope: "item", value: "loot" }];
      if (key === FLAGS.LOOT_CURRENCY_STRING_KEY) return "1cp";
    },
  };
  const collections = game.collections;
  game.collections = new Map([["RollTable", new Map([["wallet", wallet]])]]);
  t.after(() => {
    game.collections = collections;
  });
  t.mock.method(BetterRollTable.prototype, "drawMany", () => ({ roll: { total: 1 }, results: [link] }));
  const run = (rollsAmount) =>
    prepareRollPlus(parent, { rollsAmount, rollMode: "publicroll" }, { forTokenRestock: true });
  const { draw, brtTable } = await run(1);
  assert.deepEqual(draw.results, []);
  assert.deepEqual(draw.currenciesData, { gp: 14, sp: 3, cp: 1 });
  assert.equal(brtTable.rollMode, "gmroll");
  assert.deepEqual((await run(0)).draw.currenciesData, {});
});

test("placing a pile credits the selected money row and the table currency from a single draw", async (t) => {
  const { RetrieveHelpers } = await import("../src/scripts/rolltables/lib/retrieve-helpers.js");
  const selected = {
    type: 0,
    text: "/currency 2sp",
    flags: flags({ [FLAGS.GENERIC_RESULT_CURRENCIES]: [{ unit: "cp", formula: "7" }] }),
  };
  const skipped = { type: 0, text: "/currency 99gp" };
  const source = {
    ...table,
    results: [selected, skipped],
    getFlag: (_, key) => (key === FLAGS.LOOT_CURRENCY_STRING_KEY ? "1d4gp" : undefined),
  };
  t.mock.method(RetrieveHelpers, "getRollTableAsync", async () => source);
  t.mock.method(BetterRollTable.prototype, "initialize", async function () {
    this.options.rollsAmount = 1;
  });
  const draw = t.mock.method(BetterRollTable.prototype, "drawMany", async () => ({
    roll: { total: 1 },
    results: [selected],
  }));
  t.mock.method(globalThis.game.modules, "get", () => ({
    api: { resultToItemData: async () => null, getPackageDebugValue: () => false },
  }));
  const { items, currencies } = await ItemPiles._rollPopulationTable({ uuid: "RollTable.money" });
  assert.equal(draw.mock.callCount(), 1);
  assert.deepEqual(items, []);
  assert.deepEqual(currencies, { gp: 3, sp: 2, cp: 7 });
});

test("merchant addAll applies saved item and row filters and keeps the configured quantity", async (t) => {
  const { game } = globalThis;
  const old = [globalThis.RollTable, game.modules];
  t.after(() => {
    [globalThis.RollTable, game.modules] = old;
  });
  globalThis.RollTable = class {};
  const filters = [
    { path: "type", scope: "item", value: "loot" },
    { path: "enabled", scope: "result", value: true },
  ];
  const reward = (formula) => flags({ [FLAGS.GENERIC_RESULT_CURRENCIES]: [{ unit: "sp", formula }] });
  const rows = new Map([
    ["allowed", { enabled: true, flags: reward("3"), item: { name: "Gem", type: "loot" } }],
    ["itemRejected", { enabled: true, flags: reward("99"), item: { name: "Knife", type: "weapon" } }],
    ["rowRejected", { enabled: false, flags: reward("99"), item: { name: "Box", type: "loot" } }],
  ]);
  const child = new globalThis.RollTable();
  child.getFlag = () => [{ path: "system.rarity", scope: "item", value: "rare" }];
  rows.set("child", { enabled: true });
  rows.set("currency", { type: globalThis.CONST.TABLE_RESULT_TYPES.TEXT, text: "/currency 4cp", enabled: true });
  const source = {
    results: rows,
    getFlag: (_, key) =>
      key === FLAGS.GENERIC_ITEM_FILTERS_KEY ? filters : key === FLAGS.LOOT_CURRENCY_STRING_KEY ? "3gp" : undefined,
  };
  game.modules = new Map([[MODULE_ID, { api: { resultToItemData: async (row) => row.item } }]]);
  t.mock.method(BRTBetterHelpers, "resolveResultLink", async () => ({ document: child }));
  const nested = t.mock.method(ItemPiles, "_drawPileStock", async () => ({
    items: [{ name: "Ruby" }],
    currencies: { gp: 2 },
    awarded: true,
  }));
  t.mock.method(ItemPiles, "getItemQuantity", () => 1);
  t.mock.method(ItemPiles, "setItemQuantity", (item, quantity) => ({ ...item, quantity }));
  const { items, currencies } = await ItemPiles._rollAddAllPopulationTable(
    source,
    { items: { allowed: "2", itemRejected: "1", rowRejected: "1", child: "1", currency: "1" } },
    false,
  );
  assert.deepEqual(
    items.map((i) => [i.name, i.quantity]),
    [
      ["Gem", 2],
      ["Ruby", undefined],
    ],
  );
  assert.deepEqual(currencies, { gp: 5, sp: 3, cp: 4 });
  assert.deepEqual(
    nested.mock.calls[0].arguments[3].map((f) => f.path),
    ["system.rarity", "type"],
  );
});

test("currency-only cards publish the awarded amount once with the table's visibility", async (t) => {
  const { game } = globalThis;
  const { publishRollCard } = await import("../src/scripts/rolltables/tables/chat-card.js");
  const old = [globalThis.ChatMessage, game.users];
  t.after(() => {
    [globalThis.ChatMessage, game.users] = old;
  });
  const create = t.mock.fn();
  globalThis.ChatMessage = { create };
  game.users = [game.user];
  const card = {
    itemsData: [],
    betterResults: [],
    rollMode: "publicroll",
    currencyData: { gp: 7 },
    findOrCreateItems() {},
    prepareCharCart() {
      return { content: String(this.currencyData.gp) };
    },
  };
  await publishRollCard(card, table, "loot");
  assert.equal(create.mock.calls[0].arguments[0].content, "7");
  assert.equal(create.mock.calls[0].arguments[0].whisper?.length ?? 0, 0);
  await publishRollCard(card, { getFlag: () => true }, "loot");
  assert.deepEqual(create.mock.calls[1].arguments[0].whisper, [game.user.id]);
  card.currencyData = { gp: 0 };
  await publishRollCard(card, table, "loot");
  assert.equal(create.mock.callCount(), 2);
});

test("a native draw posts rowless currency only for chat cards that display it", async (t) => {
  const { BetterTables } = await import("../src/scripts/rolltables/better-tables.js");
  const { LootChatCard } = await import("../src/scripts/rolltables/tables/loot/loot-chat-card.js");
  const { HarvestChatCard } = await import("../src/scripts/rolltables/tables/harvest/harvest-chat-card.js");
  const { StoryChatCard } = await import("../src/scripts/rolltables/tables/story/story-chat-card.js");
  const loot = t.mock.method(LootChatCard.prototype, "createChatCard", () => {});
  const harvest = t.mock.method(HarvestChatCard.prototype, "createChatCard", () => {});
  const story = t.mock.method(StoryChatCard.prototype, "createChatCard", () => {});
  const source = { ...table, getFlag: (_module, key) => (key === FLAGS.LOOT_CURRENCY_STRING_KEY ? "7gp" : undefined) };
  for (const type of ["loot", "harvest", "story"]) {
    const draw = await new BetterTables().executeRollPlus(
      source,
      { displayChat: true, rollsAmount: 1, rollAsTableType: type },
      { skipEmptyChat: true },
    );
    assert.deepEqual(draw.currenciesData, { gp: 7 });
  }
  assert.equal(loot.mock.callCount(), 1);
  assert.equal(harvest.mock.callCount(), 1);
  assert.equal(story.mock.callCount(), 0);
});
