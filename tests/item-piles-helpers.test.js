import assert from "node:assert/strict";
import test from "node:test";

const MODULE_ID = "better-rolltables";
const ACTOR_LIST_SETTING = "auto-populate-actor-list";
const ITEM_PILE_SETTING = "auto-populate-item-piles";

class ForcedDeletion {}

class Actor {
  constructor(name = "Actor") {
    this.name = name;
    this.flags = {};
    this.updates = [];
  }

  getFlag(scope, key) {
    return this.flags[`${scope}.${key}`];
  }

  async update(data) {
    this.updates.push(data);
    for (const [path, value] of Object.entries(data)) {
      if (path.startsWith("flags.")) {
        const key = path.slice("flags.".length);
        if (value instanceof ForcedDeletion) delete this.flags[key];
        else this.flags[key] = value;
      }
    }
  }
}

class TokenDocument {
  constructor(actor, { actorLink = true } = {}) {
    this.actor = actor;
    this.actorLink = actorLink;
    this.flags = {};
    this.updates = [];
  }

  getFlag(scope, key) {
    return this.flags[`${scope}.${key}`];
  }

  async update(data) {
    this.updates.push(data);
    if ("actorLink" in data) {
      this.actorLink = data.actorLink;
    }
    for (const [path, value] of Object.entries(data)) {
      if (path.startsWith("flags.")) {
        const key = path.slice("flags.".length);
        if (value instanceof ForcedDeletion) delete this.flags[key];
        else this.flags[key] = value;
      }
    }
  }
}

class Token {}

Object.defineProperty(globalThis, "Actor", { value: Actor, configurable: true });
Object.defineProperty(globalThis, "TokenDocument", { value: TokenDocument, configurable: true });
Object.defineProperty(globalThis, "Token", { value: Token, configurable: true });
Object.defineProperty(globalThis, "Dialog", { value: class Dialog {}, configurable: true });
Object.defineProperty(globalThis, "FormApplication", { value: class FormApplication {}, configurable: true });
Object.defineProperty(globalThis, "Application", { value: class Application {}, configurable: true });
Object.defineProperty(globalThis, "Handlebars", { value: { registerHelper() {} }, configurable: true });
Object.defineProperty(globalThis, "Hooks", {
  value: { on() {}, once() {}, callAll() {} },
  configurable: true,
});
Object.defineProperty(globalThis, "CONFIG", { value: { queries: {} }, configurable: true });
Object.defineProperty(globalThis, "foundry", {
  value: { utils: {}, data: { operators: { ForcedDeletion } } },
  configurable: true,
});

const { default: ItemPilesHelpers } = await import("../src/scripts/rolltables/lib/item-piles-helpers.js");

function createGame() {
  const values = new Map([
    ["debug", false],
    [ITEM_PILE_SETTING, false],
    [ACTOR_LIST_SETTING, false],
  ]);
  const api = {};
  return {
    modules: new Map([[MODULE_ID, { api }]]),
    settings: {
      values,
      get(namespace, key) {
        assert.equal(namespace, MODULE_ID);
        return values.get(key);
      },
      register() {},
    },
    itempiles: { API: { isValidItemPile: () => false } },
    user: { isGM: true },
  };
}

function stub(t, object, name, implementation) {
  const original = object[name];
  object[name] = implementation;
  t.after(() => {
    object[name] = original;
  });
}

function flagKey(key) {
  return `${MODULE_ID}.${key}`;
}

test("_shouldAutoPopulate follows the token flag, the world setting and the completed marker", () => {
  const game = createGame();
  globalThis.game = game;
  const target = new Actor();
  const enabled = flagKey(ItemPilesHelpers.AUTO_POPULATE_FLAGS.ENABLED);
  const completed = flagKey(ItemPilesHelpers.AUTO_POPULATE_FLAGS.COMPLETED_AT);

  target.flags[completed] = "2026-01-01T00:00:00.000Z";
  assert.deepEqual(ItemPilesHelpers._shouldAutoPopulate(target, ACTOR_LIST_SETTING), {
    run: false,
    reason: "already-populated",
  });

  delete target.flags[completed];
  target.flags[enabled] = false;
  game.settings.values.set(ACTOR_LIST_SETTING, true);
  assert.deepEqual(ItemPilesHelpers._shouldAutoPopulate(target, ACTOR_LIST_SETTING), {
    run: false,
    reason: "disabled",
  });

  target.flags[enabled] = true;
  game.settings.values.set(ACTOR_LIST_SETTING, false);
  assert.deepEqual(ItemPilesHelpers._shouldAutoPopulate(target, ACTOR_LIST_SETTING), { run: true });

  delete target.flags[enabled];
  assert.deepEqual(ItemPilesHelpers._shouldAutoPopulate(target, ACTOR_LIST_SETTING), {
    run: false,
    reason: "disabled",
  });

  game.settings.values.set(ACTOR_LIST_SETTING, true);
  assert.deepEqual(ItemPilesHelpers._shouldAutoPopulate(target, ACTOR_LIST_SETTING), { run: true });

  target.flags[completed] = "2026-01-01T00:00:00.000Z";
  target.flags[enabled] = false;
  assert.deepEqual(ItemPilesHelpers._shouldAutoPopulate(target, ACTOR_LIST_SETTING, { force: true }), {
    run: true,
  });
});

test("autoPopulateActorList rolls the actor list, adds items and currencies, and marks the token", async (t) => {
  const game = createGame();
  globalThis.game = game;
  game.settings.values.set(ACTOR_LIST_SETTING, true);
  const actor = new Actor("NPC");
  const table = { name: "Loot" };
  const retrieveCalls = [];
  const rollTableCalls = [];
  const addItemsCalls = [];
  const addCurrenciesCalls = [];

  game.modules.get(MODULE_ID).api.retrieveActorList = async (target, options) => {
    retrieveCalls.push([target, options]);
    return {
      rollTableList: [{ rollTable: table, options: { rollsAmount: "2", rollAsTableType: "loot" } }],
      currencies: "5gp",
    };
  };
  stub(t, ItemPilesHelpers, "isValidItemPile", () => false);
  stub(t, ItemPilesHelpers, "rollTable", async (target, options) => {
    rollTableCalls.push([target, options]);
    return [{ item: { name: "Sword" }, quantity: 1 }];
  });
  stub(t, ItemPilesHelpers, "addItems", async (target, items, options) => {
    addItemsCalls.push([target, items, options]);
    return items;
  });
  stub(t, ItemPilesHelpers, "addCurrencies", async (target, currencies) => {
    addCurrenciesCalls.push([target, currencies]);
  });

  const result = await ItemPilesHelpers.autoPopulateActorList(actor, {
    brtTypes: ["none", "better", "loot"],
  });

  assert.equal(result.skipped, false);
  assert.equal(result.items.length, 1);
  assert.equal(retrieveCalls.length, 1);
  assert.equal(retrieveCalls[0][0], actor);
  assert.deepEqual(retrieveCalls[0][1], { brtTypes: ["none", "better", "loot"] });
  assert.equal(rollTableCalls.length, 1);
  assert.equal(rollTableCalls[0][0], table);
  assert.deepEqual(rollTableCalls[0][1], { timesToRoll: "2", rollAsTableType: "loot", resetTable: true });
  assert.equal(addItemsCalls.length, 1);
  assert.equal(addItemsCalls[0][0], actor);
  assert.deepEqual(addItemsCalls[0][1], [{ item: { name: "Sword" }, quantity: 1 }]);
  assert.deepEqual(addItemsCalls[0][2], { removeExistingActorItems: false });
  assert.equal(addCurrenciesCalls.length, 1);
  assert.equal(addCurrenciesCalls[0][0], actor);
  assert.equal(addCurrenciesCalls[0][1], "5gp");
  assert.equal(actor.updates.length, 2);
  assert.equal(actor.updates.at(-1)[`flags.${MODULE_ID}.${ItemPilesHelpers.AUTO_POPULATE_FLAGS.ENABLED}`], true);
  assert.equal(
    typeof actor.updates.at(-1)[`flags.${MODULE_ID}.${ItemPilesHelpers.AUTO_POPULATE_FLAGS.COMPLETED_AT}`],
    "string",
  );
});

test("autoPopulateActorList can skip currencies and passes an undefined brtTypes filter", async (t) => {
  const game = createGame();
  globalThis.game = game;
  game.settings.values.set(ACTOR_LIST_SETTING, true);
  const actor = new Actor("NPC");
  const retrieveCalls = [];
  const addItemsCalls = [];
  const addCurrenciesCalls = [];

  game.modules.get(MODULE_ID).api.retrieveActorList = async (target, options) => {
    retrieveCalls.push([target, options]);
    return { rollTableList: [{ rollTable: { name: "Loot" }, options: {} }], currencies: "5gp" };
  };
  stub(t, ItemPilesHelpers, "isValidItemPile", () => false);
  stub(t, ItemPilesHelpers, "rollTable", async () => []);
  stub(t, ItemPilesHelpers, "addItems", async (target, items, options) => {
    addItemsCalls.push([target, items, options]);
    return items;
  });
  stub(t, ItemPilesHelpers, "addCurrencies", async (target, currencies) => {
    addCurrenciesCalls.push([target, currencies]);
  });

  const result = await ItemPilesHelpers.autoPopulateActorList(actor, { addCurrencies: false });

  assert.equal(result.skipped, false);
  assert.deepEqual(retrieveCalls[0][1], { brtTypes: undefined });
  assert.equal(addItemsCalls.length, 0);
  assert.equal(addCurrenciesCalls.length, 0);
  assert.equal(actor.updates.length, 1);
});

test("autoPopulateActorList skips a list without tables or currencies", async (t) => {
  const game = createGame();
  globalThis.game = game;
  game.settings.values.set(ACTOR_LIST_SETTING, true);
  const actor = new Actor("NPC");

  game.modules.get(MODULE_ID).api.retrieveActorList = async () => ({ rollTableList: [], currencies: "" });
  stub(t, ItemPilesHelpers, "isValidItemPile", () => false);
  stub(t, ItemPilesHelpers, "addItems", async () => {
    throw new Error("addItems must not run for an empty list");
  });
  stub(t, ItemPilesHelpers, "addCurrencies", async () => {
    throw new Error("addCurrencies must not run for an empty list");
  });

  const token = new TokenDocument(actor);
  assert.deepEqual(await ItemPilesHelpers.autoPopulateActorList(token, { unlinkToken: true }), {
    items: [],
    skipped: true,
    reason: "no-tables",
  });
  assert.equal(actor.updates.length, 0);
  assert.equal(token.actorLink, true);
  assert.equal(token.updates.length, 0);
});

test("unresolved pile tables leave the linked token eligible for a later retry", async (t) => {
  globalThis.game = createGame();
  const actor = new Actor("Merchant");
  const token = new TokenDocument(actor);
  actor.flags["item-piles.data"] = { tablesForPopulate: [{ id: "supplies" }] };
  stub(t, ItemPilesHelpers, "isValidItemPile", () => true);
  const { RetrieveHelpers } = await import("../src/scripts/rolltables/lib/retrieve-helpers.js");
  let table;
  stub(t, RetrieveHelpers, "getRollTableAsync", async (uuid) => {
    assert.equal(uuid, "RollTable.supplies");
    return table;
  });
  const options = { force: true, unlinkToken: true };
  const skipped = await ItemPilesHelpers.autoPopulateItemPile(token, options);
  assert.equal(skipped.reason, "no-tables");
  assert.equal(token.actorLink, true);
  assert.equal(token.updates.length, 0);
  table = { name: "Supplies" };
  const goods = [{ name: "Linen" }];
  stub(t, ItemPilesHelpers, "_drawPileStock", async (doc) => {
    assert.equal(doc, table);
    return { items: goods, currencies: {} };
  });
  stub(t, ItemPilesHelpers, "addItems", async (target, items) => {
    assert.equal(target, token);
    assert.deepEqual(items, goods);
  });
  const delivered = await ItemPilesHelpers.autoPopulateItemPile(token, options);
  assert.deepEqual(delivered, { skipped: false, items: goods });
  assert.equal(token.actorLink, false);
});

test("autoPopulateActorList adds currencies when the list has no tables", async (t) => {
  const game = createGame();
  globalThis.game = game;
  game.settings.values.set(ACTOR_LIST_SETTING, true);
  const actor = new Actor("NPC");
  const addCurrenciesCalls = [];

  game.modules.get(MODULE_ID).api.retrieveActorList = async () => ({
    rollTableList: [],
    currencies: "2gp",
  });
  stub(t, ItemPilesHelpers, "isValidItemPile", () => false);
  stub(t, ItemPilesHelpers, "addItems", async () => {
    throw new Error("addItems must not run for a currencies-only list");
  });
  stub(t, ItemPilesHelpers, "addCurrencies", async (target, currencies) => {
    addCurrenciesCalls.push([target, currencies]);
  });

  const result = await ItemPilesHelpers.autoPopulateActorList(actor);

  assert.equal(result.skipped, false);
  assert.equal(addCurrenciesCalls.length, 1);
  assert.equal(addCurrenciesCalls[0][0], actor);
  assert.equal(addCurrenciesCalls[0][1], "2gp");
  assert.equal(actor.getFlag(MODULE_ID, ItemPilesHelpers.AUTO_POPULATE_FLAGS.PENDING_CURRENCY), undefined);
});

test("autoPopulateActorList leaves item piles to the item pile path", async (t) => {
  const game = createGame();
  globalThis.game = game;
  game.settings.values.set(ACTOR_LIST_SETTING, true);
  const actor = new Actor("Pile");

  game.modules.get(MODULE_ID).api.retrieveActorList = async () => {
    throw new Error("retrieveActorList must not run for an item pile");
  };
  stub(t, ItemPilesHelpers, "isValidItemPile", () => true);

  assert.deepEqual(await ItemPilesHelpers.autoPopulateActorList(actor), {
    items: [],
    skipped: true,
    reason: "item-pile",
  });
});

test("autoPopulateActorList unlinks the token and targets it when requested", async (t) => {
  const game = createGame();
  globalThis.game = game;
  game.settings.values.set(ACTOR_LIST_SETTING, true);
  const actor = new Actor("NPC");
  const token = new TokenDocument(actor, { actorLink: true });
  const table = { name: "Loot" };
  const addItemsCalls = [];
  const addCurrenciesCalls = [];

  game.modules.get(MODULE_ID).api.retrieveActorList = async () => ({
    rollTableList: [{ rollTable: table, options: {} }],
    currencies: "1gp",
  });
  stub(t, ItemPilesHelpers, "isValidItemPile", () => false);
  stub(t, ItemPilesHelpers, "rollTable", async () => [{ item: { name: "Sword" }, quantity: 1 }]);
  stub(t, ItemPilesHelpers, "addItems", async (target, items, options) => {
    addItemsCalls.push([target, items, options]);
    return items;
  });
  stub(t, ItemPilesHelpers, "addCurrencies", async (target, currencies) => {
    addCurrenciesCalls.push([target, currencies]);
  });

  const result = await ItemPilesHelpers.autoPopulateActorList(token, {
    unlinkToken: true,
    removeExistingActorItems: true,
  });

  assert.equal(result.skipped, false);
  assert.deepEqual(token.updates[0], { actorLink: false });
  assert.equal(token.actorLink, false);
  assert.equal(addItemsCalls.length, 1);
  assert.equal(addItemsCalls[0][0], token);
  assert.deepEqual(addItemsCalls[0][2], { removeExistingActorItems: true });
  assert.equal(addCurrenciesCalls.length, 1);
  assert.equal(addCurrenciesCalls[0][0], token);
  assert.equal(addCurrenciesCalls[0][1], "1gp");
  assert.equal(token.updates.length, 3);
});

test("autoPopulateToken uses the actor list only when the target is not an item pile", async (t) => {
  const game = createGame();
  globalThis.game = game;
  const actor = new Actor("NPC");
  const itemPileCalls = [];
  const actorListCalls = [];

  stub(t, ItemPilesHelpers, "autoPopulateItemPile", async (target, options) => {
    itemPileCalls.push([target, options]);
    return { items: [], skipped: true, reason: "not-an-item-pile" };
  });
  stub(t, ItemPilesHelpers, "autoPopulateActorList", async (target, options) => {
    actorListCalls.push([target, options]);
    return { items: [], skipped: false };
  });

  const result = await ItemPilesHelpers.autoPopulateToken(actor, { force: true });

  assert.deepEqual(result, { items: [], skipped: false });
  assert.equal(itemPileCalls.length, 1);
  assert.equal(actorListCalls.length, 1);
  assert.equal(actorListCalls[0][0], actor);
  assert.deepEqual(actorListCalls[0][1], { force: true });
});

test("autoPopulateToken stops when the item pile path handles the target", async (t) => {
  const game = createGame();
  globalThis.game = game;
  const actor = new Actor("Pile");

  stub(t, ItemPilesHelpers, "autoPopulateItemPile", async () => ({
    items: [],
    skipped: true,
    reason: "disabled",
  }));
  stub(t, ItemPilesHelpers, "autoPopulateActorList", async () => {
    throw new Error("autoPopulateActorList must not run when the item pile path handles the target");
  });

  assert.deepEqual(await ItemPilesHelpers.autoPopulateToken(actor), {
    items: [],
    skipped: true,
    reason: "disabled",
  });
});

test("autoPopulateItemPile unlinks the token and targets it when requested", async (t) => {
  const game = createGame();
  globalThis.game = game;
  game.settings.values.set(ITEM_PILE_SETTING, true);
  const actor = new Actor("Pile");
  actor.flags["item-piles.data"] = { tablesForPopulate: [{ uuid: "RollTable.1" }] };
  const token = new TokenDocument(actor, { actorLink: true });
  const addItemsCalls = [];

  stub(t, ItemPilesHelpers, "isValidItemPile", () => true);
  stub(t, ItemPilesHelpers, "_rollPopulationTable", async () => ({
    items: [{ item: { name: "Gold" }, quantity: 1 }],
    currencies: {},
  }));
  stub(t, ItemPilesHelpers, "addItems", async (target, items, options) => {
    addItemsCalls.push([target, items, options]);
    return items;
  });

  const result = await ItemPilesHelpers.autoPopulateItemPile(token, { unlinkToken: true });

  assert.equal(result.skipped, false);
  assert.deepEqual(token.updates[0], { actorLink: false });
  assert.equal(token.actorLink, false);
  assert.equal(addItemsCalls.length, 1);
  assert.equal(addItemsCalls[0][0], token);
  assert.deepEqual(addItemsCalls[0][2], { removeExistingActorItems: false });
  assert.equal(token.updates.length, 2);
});

for (const pile of [false, true]) {
  test(`a vetoed unlink stops ${pile ? "pile" : "actor-list"} delivery before changing the shared inventory`, async (t) => {
    const game = (globalThis.game = createGame());
    const actor = new Actor("Shared");
    const token = new TokenDocument(actor);
    actor.flags["item-piles.data"] = { tablesForPopulate: [{ uuid: "RollTable.goods" }] };
    const goods = [{ item: { name: "Rope" }, quantity: 1 }];
    game.modules.get(MODULE_ID).api.retrieveActorList = async () => ({
      rollTableList: [{ rollTable: {} }],
      currencies: "7gp",
    });
    stub(t, ItemPilesHelpers, "isValidItemPile", () => pile);
    stub(t, ItemPilesHelpers, "_rollPopulationTable", async () => ({ items: goods, currencies: { gp: 7 } }));
    stub(t, ItemPilesHelpers, "rollTable", async () => goods);
    const addItems = t.mock.method(ItemPilesHelpers, "addItems", async () => goods);
    const coins = t.mock.method(ItemPilesHelpers, "addCurrencies", async () => true);
    const veto = t.mock.method(token, "update", async () => {});
    const stock = () =>
      ItemPilesHelpers.autoPopulateToken(token, { force: true, unlinkToken: true, removeExistingActorItems: true });

    assert.deepEqual(await stock(), { items: [], skipped: true, reason: "inventory-changed" });
    assert.equal(token.actorLink, true);
    assert.deepEqual(
      veto.mock.calls.map((call) => call.arguments[0]),
      [{ actorLink: false }],
    );
    assert.equal(addItems.mock.callCount(), 0);
    assert.equal(coins.mock.callCount(), 0);
    veto.mock.restore();
    assert.deepEqual(await stock(), { items: goods, skipped: false });
    assert.equal(token.actorLink, false);
    assert.equal(addItems.mock.callCount(), 1);
    assert.equal(coins.mock.callCount(), 1);
  });

  test(`cancelled ${pile ? "merchant" : "actor-list"} item delivery leaves the next stocking attempt eligible`, async (t) => {
    const game = (globalThis.game = createGame());
    const actor = new Actor();
    const token = new TokenDocument(actor, { actorLink: false });
    game.settings.values.set(pile ? ITEM_PILE_SETTING : ACTOR_LIST_SETTING, true);
    actor.flags["item-piles.data"] = { tablesForPopulate: [{ uuid: "RollTable.goods" }] };
    const goods = [{ item: { name: "Rope" }, quantity: 1 }];
    game.modules.get(MODULE_ID).api.retrieveActorList = async () => ({ rollTableList: [{ rollTable: {} }] });
    stub(t, ItemPilesHelpers, "isValidItemPile", () => pile);
    stub(t, ItemPilesHelpers, "_rollPopulationTable", async () => ({ items: goods, currencies: {} }));
    stub(t, ItemPilesHelpers, "rollTable", async () => goods);
    const rejected = await ItemPilesHelpers.autoPopulateToken(actor, { removeExistingActorItems: true, force: true });
    assert.deepEqual(rejected, { items: [], skipped: true, reason: "token-required" });
    assert.deepEqual(actor.updates, []);
    let delivery = false;
    stub(t, ItemPilesHelpers, "addItems", async () => delivery);
    const stock = (options) => ItemPilesHelpers.autoPopulateToken(token, options);
    token.flags[flagKey(ItemPilesHelpers.AUTO_POPULATE_FLAGS.COMPLETED_AT)] = "previous delivery";
    assert.deepEqual(await stock({ force: true }), { items: [], skipped: true, reason: "items-cancelled" });
    assert.equal(token.getFlag(MODULE_ID, ItemPilesHelpers.AUTO_POPULATE_FLAGS.COMPLETED_AT), undefined);
    delivery = [];
    assert.deepEqual(await stock(), { items: [], skipped: true, reason: "items-cancelled" });
    assert.equal(token.getFlag(MODULE_ID, ItemPilesHelpers.AUTO_POPULATE_FLAGS.COMPLETED_AT), undefined);
    delivery = goods;
    assert.deepEqual(await stock(), { items: goods, skipped: false });
    assert.equal((await stock()).reason, "already-populated");
  });
}

test("coin-only pile tables share one evaluated payment across retries", async (t) => {
  const game = (globalThis.game = createGame());
  game.settings.values.set(ITEM_PILE_SETTING, true);
  const target = new TokenDocument(new Actor(), { actorLink: false });
  target.actor.flags["item-piles.data"] = { tablesForPopulate: [{ id: "gold" }, { id: "change" }] };
  stub(t, ItemPilesHelpers, "isValidItemPile", () => true);
  const draw = t.mock.method(ItemPilesHelpers, "_rollPopulationTable", async ({ id }) => ({
    items: [],
    currencies: id === "gold" ? { gp: 3 } : { gp: 1, sp: 4 },
  }));
  t.mock.method(ItemPilesHelpers, "addItems", assert.fail);
  let accept = false;
  const pay = t.mock.method(ItemPilesHelpers, "addCurrencies", async () => accept);
  const stock = (options) => ItemPilesHelpers.autoPopulateToken(target, options);
  assert.equal((await stock()).reason, "currency-cancelled");
  assert.equal((await stock({ addCurrencies: false })).reason, "currency-pending");
  accept = true;
  assert.deepEqual(await stock({ force: true }), { items: [], skipped: false });
  assert.equal((await stock()).reason, "already-populated");
  assert.equal(draw.mock.callCount(), 2);
  assert.deepEqual(
    pay.mock.calls.map((call) => call.arguments[1]),
    ["4gp 4sp", "4gp 4sp"],
  );
  assert.deepEqual(await stock({ force: true, addCurrencies: false }), { items: [], skipped: false });
  assert.equal(pay.mock.callCount(), 2);
});

test("retrying coin delivery after items arrived neither rerolls nor duplicates the items", async (t) => {
  const game = (globalThis.game = createGame());
  game.settings.values.set(ACTOR_LIST_SETTING, true);
  const target = new TokenDocument(new Actor(), { actorLink: false });
  const goods = [{ name: "Rope" }];
  game.modules.get(MODULE_ID).api.retrieveActorList = async () => ({
    rollTableList: [{ rollTable: {} }],
    currencies: "7gp",
  });
  const roll = t.mock.method(ItemPilesHelpers, "rollTable", async () => goods);
  const add = t.mock.method(ItemPilesHelpers, "addItems", async () => goods);
  let cancel = true;
  const coins = t.mock.method(ItemPilesHelpers, "addCurrencies", async () => !cancel);
  assert.deepEqual(await ItemPilesHelpers.autoPopulateActorList(target), {
    items: goods,
    skipped: true,
    reason: "currency-cancelled",
  });
  assert.equal(target.getFlag(MODULE_ID, ItemPilesHelpers.AUTO_POPULATE_FLAGS.COMPLETED_AT), undefined);
  cancel = false;
  assert.deepEqual(await ItemPilesHelpers.autoPopulateActorList(target, { addCurrencies: false }), {
    items: [],
    skipped: true,
    reason: "currency-pending",
  });
  assert.equal(coins.mock.callCount(), 1);
  assert.deepEqual(await ItemPilesHelpers.autoPopulateActorList(target), { items: [], skipped: false });
  assert.equal((await ItemPilesHelpers.autoPopulateActorList(target)).reason, "already-populated");
  assert.equal(target.getFlag(MODULE_ID, ItemPilesHelpers.AUTO_POPULATE_FLAGS.PENDING_CURRENCY), undefined);
  assert.equal(roll.mock.callCount(), 1);
  assert.equal(add.mock.callCount(), 1);
  assert.deepEqual(
    coins.mock.calls.map((call) => call.arguments[1]),
    ["7gp", "7gp"],
  );
});

test("a pending payment follows the local inventory across relinks and actor changes", async (t) => {
  const game = (globalThis.game = createGame());
  game.settings.values.set(ACTOR_LIST_SETTING, true);
  const base = new Actor("World");
  const local = new Actor("Local");
  const token = new TokenDocument(base);
  token.actorId = "original";
  Object.defineProperty(token, "actor", { get: () => (token.actorLink ? base : local) });
  game.modules.get(MODULE_ID).api.retrieveActorList = async () => ({
    rollTableList: [{ rollTable: {} }],
    currencies: "7gp",
  });
  t.mock.method(ItemPilesHelpers, "rollTable", async () => [{ name: "Rope" }]);
  const items = t.mock.method(ItemPilesHelpers, "addItems", async () => true);
  const recipients = [];
  t.mock.method(ItemPilesHelpers, "addCurrencies", async (target) => {
    recipients.push(target.actor ?? target);
    return recipients.length > 1;
  });
  const stock = (options) => ItemPilesHelpers.runAutoPopulation("actorList", token, options);
  assert.equal((await stock({ unlinkToken: true })).reason, "currency-cancelled");
  const pending = () => token.getFlag(MODULE_ID, ItemPilesHelpers.AUTO_POPULATE_FLAGS.PENDING_CURRENCY);
  assert.deepEqual(pending(), { actorId: "original", actorLink: false, currency: "7gp" });
  await token.update({ actorLink: true });
  assert.equal((await stock()).reason, "inventory-changed");
  token.actorId = "other";
  assert.equal((await stock({ unlinkToken: true })).reason, "inventory-changed");
  assert.equal(token.actorLink, true);
  token.actorId = "original";
  assert.equal((await stock({ unlinkToken: true })).skipped, false);
  assert.equal(token.actorLink, false);
  assert.deepEqual(recipients, [local, local]);
  assert.equal(items.mock.callCount(), 1);
  assert.equal(pending(), undefined);
});

test("old pending payments on linked tokens require an explicit choice of inventory", async (t) => {
  const game = (globalThis.game = createGame());
  game.settings.values.set(ACTOR_LIST_SETTING, true);
  const target = new TokenDocument(new Actor());
  target.flags[flagKey(ItemPilesHelpers.AUTO_POPULATE_FLAGS.PENDING_CURRENCY)] = "7gp";
  const coins = t.mock.method(ItemPilesHelpers, "addCurrencies", async () => true);
  const stock = (options) => ItemPilesHelpers.runAutoPopulation("actorList", target, options);
  assert.equal((await stock()).reason, "inventory-changed");
  assert.equal(coins.mock.callCount(), 0);
  assert.equal((await stock({ unlinkToken: false })).skipped, false);
  assert.deepEqual(coins.mock.calls[0].arguments, [target.actor, "7gp"]);
  assert.equal(target.actorLink, true);
});

test("placement and macros share a target lock and release it after errors", async (t) => {
  const game = (globalThis.game = createGame());
  const token = new TokenDocument(new Actor());
  const other = new TokenDocument(new Actor());
  const gate = Promise.withResolvers();
  const stock = (mode, doc) => ItemPilesHelpers.runAutoPopulation(mode, doc);
  t.mock.method(ItemPilesHelpers, "autoPopulateToken", async () => gate.promise);
  t.mock.method(ItemPilesHelpers, "autoPopulateActorList", async () => ({ items: [], skipped: false }));
  const first = stock("token", token);
  assert.equal((await stock("actorList", token)).reason, "in-progress");
  assert.equal((await stock("actorList", other)).skipped, false);
  gate.reject(new Error("delivery interrupted"));
  await assert.rejects(first, /delivery interrupted/);
  assert.equal((await stock("actorList", token)).skipped, false);
  game.user.isGM = false;
  assert.equal((await stock("actorList", token)).reason, "not-gm");
});

test("an assistant forwards population to the active GM with the token UUID and defined options", async (t) => {
  const { moduleSocket } = await import("../src/scripts/socket/module-socket.js");
  const game = (globalThis.game = createGame());
  game.user.id = "assistant";
  game.users = { activeGM: { id: "gm" } };
  const doc = new TokenDocument(new Actor());
  doc.uuid = "Scene.scene.Token.token";
  const answer = { skipped: false, items: [{ name: "Rope" }] };
  const send = t.mock.method(moduleSocket, "executeAsUser", async () => answer);
  assert.deepEqual(
    await ItemPilesHelpers.runAutoPopulation("token", doc, { unlinkToken: false, brtTypes: undefined }),
    answer,
  );
  assert.deepEqual(send.mock.calls[0].arguments, [
    "populateInventory",
    "gm",
    { mode: "token", uuid: doc.uuid, options: { unlinkToken: false } },
  ]);
});
