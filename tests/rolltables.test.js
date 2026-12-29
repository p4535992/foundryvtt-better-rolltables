/**
 * Exercise the shipped Better Roll Tables lifecycle with the Foundry 14 services it consumes.
 * @module
 */

import assert from "node:assert/strict";
import test from "node:test";

test("Foundry 14 registers the sheets, macro aliases and native gameplay queries without external socketlib", async (t) => {
  const id = "better-rolltables";
  const source = { socket: true, version: "14.0.0-beta.1" };
  const record = { ...source, active: true, toObject: () => ({ ...source }), toJSON: () => ({ ...source }) };
  const hooks = new Map();
  const sheets = [];
  const settings = new Map();
  const queries = {};
  const templates = [];
  const helpers = new Map();
  const game = {
    modules: new Map([
      [id, record],
      ["item-piles", { active: true }],
    ]),
    user: { isGM: true },
    settings: {
      register(namespace, key, options) {
        assert.equal(namespace, id);
        assert.equal(settings.has(key), false, key);
        settings.set(key, options.default);
      },
      get: (_namespace, key) => settings.get(key),
    },
    i18n: { localize: (key) => key },
  };
  const globals = {
    game,
    Hooks: {
      once: (name, callback) => hooks.set(name, callback),
      on: (name, callback) => hooks.set(name, callback),
      callAll: (name, api) => hooks.get(name)?.(api),
    },
    Handlebars: { registerHelper: (name, callback) => helpers.set(name, callback) },
    RollTables: { registerSheet: (namespace, sheet) => sheets.push([namespace, sheet.name]) },
    CONFIG: { queries },
    CONST: { COMPENDIUM_DOCUMENT_TYPES: ["Actor", "Item", "RollTable", "Scene"] },
    foundry: {
      applications: {
        api: {
          ApplicationV2: class {},
          HandlebarsApplicationMixin: (Base) => class extends Base {},
        },
        sheets: { RollTableSheet: class {} },
        handlebars: { loadTemplates: async (paths) => templates.push(...paths) },
      },
    },
    DocumentSheet: class {},
    FormApplication: class {},
    Dialog: class {},
  };
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { value, configurable: true });
  }
  t.after(() => {
    for (const name of Object.keys(globals)) delete globalThis[name];
  });

  await import("../src/module.js");
  await hooks.get("init")();
  assert.equal(hooks.has("socketlib.ready"), false);
  await hooks.get("setup")();
  assert.equal(record.api, record.public.API);
  assert.equal(game.betterTables, record.api.betterTables);
  assert.deepEqual(
    sheets.map(([namespace]) => namespace),
    [id, id, id, id],
  );
  assert.equal(new Set(sheets.map(([, sheet]) => sheet)).size, 4);
  assert.equal(settings.get("debug"), false);
  assert.equal(record.api.getTags(), true);
  assert.equal(typeof record.api.roll, "function");
  assert.equal(typeof record.api.generateLoot, "function");
  assert.equal(typeof record.api.openTokenRestock, "function");
  const { getTableSubtype, listTableSubtypes, registerTableSubtype } = record.api;
  const table = { flags: { [id]: { "table-subtype": "merchant" } } };
  const row = (value) => ({ flags: { [id]: { "result-subtype": value } } });
  for (const empty of [null, undefined, "", "none"]) {
    assert.equal(getTableSubtype({}, row(empty)), null);
    assert.equal(getTableSubtype(table, row(empty)), "merchant");
  }
  assert.equal(getTableSubtype(table, row("retired-definition")), "retired-definition");
  assert.deepEqual(
    listTableSubtypes("loot").map((entry) => entry.id),
    ["loot", "merchant", "auctioneer"],
  );
  assert.deepEqual(
    listTableSubtypes("harvest").map((entry) => entry.id),
    ["loot", "butcher", "skin", "trophy", "venom", "essence"],
  );
  const def = { id: "enchanter", label: "Enchanting Materials", icon: "fa-wand-magic-sparkles" };
  registerTableSubtype("loot", def);
  registerTableSubtype("loot", def);
  assert.throws(() => registerTableSubtype("loot", { ...def, label: "Other" }));
  assert.throws(() => registerTableSubtype("loot", { ...def, icon: "fa-tag red" }));
  settings.set("table-subtypes", [{ type: "loot", ...def, label: "Local materials" }]);
  assert.equal(listTableSubtypes("loot").find((entry) => entry.id === "enchanter").label, "Local materials");
  assert.equal(typeof record.api.generateHarvest, "function");
  assert.equal(typeof record.api.getStoryResults, "function");
  for (const action of [
    "getStatus",
    "compat-getStatus",
    "drawObserverRow",
    "compat-invokeBetterTableRollArr",
    "compat-invokeGenericChatCardCreateArr",
  ]) {
    assert.equal(typeof queries[`${id}.${action}`], "function");
  }
  await hooks.get("ready")();
  assert.equal(await record.api.whenReady, record.api);
  assert.strictEqual(record.socket, record.api.socket);
  assert.equal(record.socket.active, true);
  assert.equal(record.toJSON().socket, true);
  assert.equal(record.api.getStatus().socketProvider, "foundry");
  assert.deepEqual(templates, [
    `modules/${id}/templates/module-settings.hbs`,
    `modules/${id}/templates/card/result-list.hbs`,
  ]);
  assert.ok(helpers.has("format-currencies"));
  assert.ok(hooks.has("renderChatMessageHTML"));
  assert.ok(hooks.has("getRollTableContextOptions"));
  assert.ok(hooks.has("getFolderContextOptions"));
  assert.ok(hooks.has("renderRollTableSheet"));
  assert.ok(hooks.has("renderRollTableDirectory"));
});
