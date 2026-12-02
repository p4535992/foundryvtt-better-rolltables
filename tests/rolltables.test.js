/**
 * Exercise the shipped Better Roll Tables lifecycle with the Foundry 12 globals it consumes.
 * @module
 */

import assert from "node:assert/strict";
import test from "node:test";

test("Foundry 12 registers the four sheets, one debug setting, macro aliases and socketlib handlers", async (t) => {
  const id = "better-rolltables";
  const source = { socket: true, version: "12.0.1" };
  const record = { ...source, active: true, toObject: () => ({ ...source }), toJSON: () => ({ ...source }) };
  const hooks = new Map();
  const sheets = [];
  const settings = new Map();
  const handlers = new Map();
  const templates = [];
  const helpers = new Map();
  const socket = {
    executeAsGM: (name, ...args) => handlers.get(name)(...args),
    register(name, handler) {
      assert.equal(handlers.has(name), false);
      handlers.set(name, handler);
    },
  };
  const game = {
    modules: new Map([
      [id, record],
      ["socketlib", { active: true }],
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
    socketlib: {
      registerModule(namespace) {
        assert.equal(namespace, id);
        return socket;
      },
    },
    loadTemplates: async (paths) => templates.push(...paths),
    RollTableConfig: class {},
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

  const { registerRolltablesHooks } = await import(new URL("../src/rolltables/lifecycle.js", import.meta.url).href);
  registerRolltablesHooks();
  await hooks.get("init")();
  hooks.get("socketlib.ready")();
  await hooks.get("setup")();
  assert.equal(record.api, record.public.API);
  assert.equal(game.betterTables, record.api.betterTables);
  assert.deepEqual(sheets.map(([namespace]) => namespace), [id, id, id, id]);
  assert.equal(new Set(sheets.map(([, sheet]) => sheet)).size, 4);
  assert.equal(settings.get("debug"), false);
  assert.equal(record.api.getTags(), true);
  assert.equal(typeof record.api.roll, "function");
  assert.equal(typeof record.api.generateLoot, "function");
  assert.equal(typeof record.api.generateHarvest, "function");
  assert.equal(typeof record.api.getStoryResults, "function");
  assert.deepEqual([...handlers.keys()].sort(), ["invokeBetterTableRollArr", "invokeGenericChatCardCreateArr"]);
  await hooks.get("ready")();
  assert.equal(await record.api.whenReady, record.api);
  assert.equal(record.socket, socket);
  assert.equal(record.api.socket, socket);
  assert.equal(record.toJSON().socket, true);
  assert.equal(record.api.getStatus().socketProvider, "socketlib");
  assert.deepEqual(templates, [`modules/${id}/templates/module-settings.hbs`]);
  assert.ok(helpers.has("format-currencies"));
  assert.ok(hooks.has("renderChatMessage"));
});
