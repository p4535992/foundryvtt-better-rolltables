# Better Roll Tables macro API

Access the module through `game.modules.get("better-rolltables").api`. A macro can await `api.whenReady` before calling its gameplay methods. Existing macros can also use `game.betterTables` or `game.modules.get("better-rolltables").public.API`.

For GM actions, the module exposes Foundry’s native user queries through `api.socket`. See the [JavaScript API](../../src/scripts/rolltables/api.js) and the [build guide](../../build/README.md#javascript-api-declarations-and-reference) for the current signatures and generated TypeScript declarations.

### Table and result subtypes

In a BRT sheet’s edit mode, select **Subtype** in the summary or the tag button beside an individual result. A result inherits the table subtype until the GM selects an override. The sidebar icon shows the table subtype in its parent type’s color. To add or rename a world definition, open **Configure Settings → Better Roll Tables → Table subtypes**. Keep the ID stable when renaming a display label. Removing a definition preserves its saved ID on tables and results.

BRT includes `loot` (Search the Body) for Loot and Harvest, `merchant` and `auctioneer` for Loot, and `butcher`, `skin`, `trophy`, `venom` and `essence` for Harvest. The subtype describes content. Rolling, currency delivery and conversion use the existing BRT and Item Piles controls.

Optional modules can register additional definitions on each client. For example, an integration for crafting and enchanting stations could register:

```js
Hooks.once("better-rolltables.ready", (api) => {
  api.registerTableSubtype("loot", { id: "workbench", label: "Workbench Supplies", icon: "fa-hammer" });
  api.registerTableSubtype("loot", { id: "enchanter", label: "Enchanting Materials", icon: "fa-wand-magic-sparkles" });
});
```

Use `api.listTableSubtypes("loot")` for the effective catalog and `api.getTableSubtype(table, result)` for the effective ID. Omit the result to read just the table. Both world documents and compendium documents work. When querying a pack index, request `flags.better-rolltables.table-subtype`. A row override uses `flags.better-rolltables.result-subtype`. Missing, null, empty and legacy `"none"` values mean no explicit selection. World definitions override module labels and icons for the same type and ID.

### Open the token restock dialog

Only Game Masters and Assistant Game Masters can call `openTokenRestock` to open **Restock tokens** for the tokens they control when the macro starts.

```js
await game.modules.get("better-rolltables").api.openTokenRestock();
```

To restock the GM's targeted tokens instead, pass them explicitly. This example preselects **Individual Treasure By CR** from the bundled D&D 5e loot compendium.

```js
await game.modules.get("better-rolltables").api.openTokenRestock({
  tokens: Array.from(game.user.targets),
  tableUuid: "Compendium.better-rolltables.brt-loot-dnd5e.RollTable.cUqBVBL0fqttuVwn",
});
```

Both options are optional. `tokens` accepts a single canvas Token or TokenDocument, or an array of either, from the viewed scene. An empty array prompts the GM to select tokens. `tableUuid` accepts a readable world or compendium RollTable UUID. The GM can change the table in the dialog. Confirmation rolls the table and applies the chosen inventory options. Closing the dialog cancels the operation. The method returns a `Promise<void>`.

### Import the name search from another module

Copy the entire `src/scripts/rolltables/libs/name-search/` folder beside the importing script in your own module. It contains the `NameSearch` class, the ES module sources for Fuse.js 6.6.2 and fuzzysort 4.0.2, and their licenses. The same folder is shipped under `scripts/rolltables/libs/` in a BRT installation.

```js
import NameSearch from "./name-search/name-search.js";

const index = new NameSearch([
  { title: "Moonstone", tags: ["gem"] },
  { title: "Healing Potion", tags: ["consumable"] },
], {
  getName: entry => entry.title,
  getTags: entry => entry.tags,
});

index.search("Moonstone");                     // Exact name
index.search("Moonsxone", { suggestions: true }); // Typo
index.search("gem", { suggestions: true });       // Tag
```

The class returns the original entries and also accepts strings or objects with a `name` field directly. Tags are optional and only contribute suggestions. Rebuild the index when the source data changes.

To search Tagger flags on Foundry documents or compendium index entries, pass `{ getTags: NameSearch.getTaggerTags }` to the constructor. This also reads Actor prototype token tags. For a compendium, request `flags.tagger.tags` from its index and include `prototypeToken.flags.tagger.tags` for Actors.

### Roll a table (OLD METHOD)

`game.modules.get("better-rolltables").api.rollOld(tableEntity)` ⇒ `Promise<{flavor: *, sound: string, user: *, content: *}>`

Roll a table as a Better table in chat

**Returns**: `Promise<object<{flavor: *, sound: string, user: *, content: *}>>` - Details of the chatcard message created

| Param                    | Type                    | Default | Description                                            |
|--------------------------|-------------------------|---------|--------------------------------------------------------|
| tableEntity              | `RollTable`             |         | tableEntity rolltable to generate content from         |

**Example**:

```js
const tableEntity  = game.tables.getName("Loot Table");
game.modules.get('better-rolltables').api.rollOld(tableEntity)

```

### Roll a table with options (Just for Item Piles Retrocompatibility https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/f4aa02d179c8fee8ba74322db6f4989b23949ff8/src/helpers/pile-utilities.js#L1602)

`game.modules.get("better-rolltables").api.roll(tableEntity,options)` ⇒ `Promise<object<{itemsData: TableResult[]}>>`

Roll a table as a Better table with options and get

**Returns**: `Promise<object<{itemsData: TableResult[]}>>` - Details of the chatcard message created

| Param                    | Type                    | Default | Description                                            |
|--------------------------|-------------------------|---------|--------------------------------------------------------|
| tableEntity              | `RollTable`             |         | tableEntity rolltable to generate content from         |
| options                  | `object`                |         | OPTIONAL: Options to pass to the function                        |
| [options.roll]           | `Roll or string`        |  null   | An optional pre-configured Roll instance which defines the dice roll to use |
| [options.recursive]      | `boolean`               |  true   | Allow drawing recursively from inner RollTable results |
| [options.displayChat]    | `boolean`               |  true   | Whether to automatically display the results in chat |
| [options.rollMode]       | `string`                |  null   | Type of rollMode for the chat card: `'blindroll','gmroll','selfroll'` |
| [options.rollsAmount]    | `string or number`      |   1     | The rolls amount value  |
| [options.dc]             | `string or number`      |  null   | The dc value (only for Harvest type rolltable) |
| [options.skill]          | `string`                |  null   | The skill denomination (only for Harvest type rolltable). If there is a "," in the skill string. , it will be treated as an array of skills for example "nat,arc" implies that the roll result will be compared as both a nat (nat) and arcane (arc) roll |
| [options.distinct]       | `boolean`               |  false  | if checked the same result is not selected more than once indifferently from the number of 'Amount Roll' |
| [options.distinctKeepRolling]  | `boolean`         |  false  | if 'Distinct result' is checked and 'Amount Rolls' > of the numbers of the result, keep rolling as a normal 'Roll +' behavior |
| [options.usePercentage]    | `boolean`             |  false   | Use the % mechanism instead of the default formula+range behavior |
| [options.stackResultsWithBRTLogic] | `boolean`     |  false   | if enabled the table results are stacked with the BRT logic like the module item-piles a new 'quantity' property is been added to the table result data to check how much the single result is been stacked |
| [options.rollAsTableType] | `string`              | null     | Accepted value are `'none','better','loot','harvest','story'`. Roll the RollRable as a specific BRT Roll Table type. Very useful for not duplicate the same rolltable for different usage. If not set the current BRT Roll Table types is used as usual. |
| [options.rollAsTableTypeAllTheTables] | `boolean`             |  false   | This setting make sense only when you use the parameter 'rollAsTableType'. If true it will treat all the inner tables (or child tables if you prefer) with the same type used on 'rollAsTableType'. Bu default is false. |

**Example**:

```js
const tableEntity  = game.tables.getName("Loot Table");
game.modules.get('better-rolltables').api.roll(tableEntity, { rollMode: 'blindroll'});


let tableHarvester = game.tables.get("KyItttMdWxH4hGNf");
game.modules.get("better-rolltables").api.roll(tableHarvester, {
   rollMode: "gmroll",
   dc: 10,
   skill: "med"
});
```

---

### Roll a table with options

`game.modules.get("better-rolltables").api.betterTableRoll(tableEntity,options)` ⇒ `Promise<TableResult[]>`

Roll a table as a Better table in chat with options

**Returns**: `Promise<TableResult[]>` - Details of the chatcard message created

| Param                    | Type                    | Default | Description                                            |
|--------------------------|-------------------------|---------|--------------------------------------------------------|
| tableEntity              | `RollTable`             |         | tableEntity rolltable to generate content from         |
| options                  | `object`                |         | OPTIONAL: Options to pass to the function                        |
| [options.roll]           | `Roll or string`        |  null   | An optional pre-configured Roll instance which defines the dice roll to use |
| [options.recursive]      | `boolean`               |  true   | Allow drawing recursively from inner RollTable results |
| [options.displayChat]    | `boolean`               |  true   | Whether to automatically display the results in chat |
| [options.rollMode]       | `string`                |  null   | Type of rollMode for the chat card: `'blindroll','gmroll','selfroll'` |
| [options.rollsAmount]    | `string or number`      |   1     | The rolls amount value  |
| [options.dc]             | `string or number`      |  null   | The dc value (only for Harvest type rolltable) |
| [options.skill]          | `string`                |  null   | The skill denomination (only for Harvest type rolltable). If there is a "," in the skill string. , it will be treated as an array of skills for example "nat,arc" implies that the roll result will be compared as both a nat (nat) and arcane (arc) roll |
| [options.distinct]       | `boolean`               |  false  | if checked the same result is not selected more than once indifferently from the number of 'Amount Roll' |
| [options.distinctKeepRolling]  | `boolean`         |  false  | if 'Distinct result' is checked and 'Amount Rolls' > of the numbers of the result, keep rolling as a normal 'Roll +' behavior |
| [options.usePercentage]    | `boolean`             |  false   | Use the % mechanism instead of the default formula+range behavior |
| [options.stackResultsWithBRTLogic] | `boolean`     |  false   |  if enabled the table results are stacked with the BRT logic like the module item-piles a new 'quantity' property is been added to the table result data to check how much the single result is been stacked |
| [options.rollAsTableType] | `string`              | null     | Accepted value are `'none','better','loot','harvest','story'`. Roll the RollRable as a specific BRT Roll Table type. Very useful for not duplicate the same rolltable for different usage. If not set the current BRT Roll Table types is used as usual. |
| [options.rollAsTableTypeAllTheTables] | `boolean`             |  false   | This setting make sense only when you use the parameter 'rollAsTableType'. If true it will treat all the inner tables (or child tables if you prefer) with the same type used on 'rollAsTableType'. Bu default is false. |

**Example**:

```js
const tableEntity  = game.tables.getName("Loot Table");
game.modules.get('better-rolltables').api.betterTableRoll(tableEntity, { rollMode: 'blindroll'});


let tableHarvester = game.tables.get("KyItttMdWxH4hGNf");
game.modules.get("better-rolltables").api.betterTableRoll(tableHarvester, {
   rollMode: "gmroll",
   dc: 10,
   skill: "med"
});
```

---

### Roll a table with options versione 2

`game.modules.get("better-rolltables").api.betterTableRollV2(tableEntity,options)` ⇒ `Promise<{results:TableResult[].currenciesData:Record<string,number>}>`

Roll a table as a Better table in chat with options

**Returns**: `Promise<{results:TableResult[].currenciesData:Record<string,number>}>` - Details of the chatcard message created

| Param                    | Type                    | Default | Description                                            |
|--------------------------|-------------------------|---------|--------------------------------------------------------|
| tableEntity              | `RollTable`             |         | tableEntity rolltable to generate content from         |
| options                  | `object`                |         | OPTIONAL: Options to pass to the function                        |
| [options.roll]           | `Roll or string`        |  null   | An optional pre-configured Roll instance which defines the dice roll to use |
| [options.recursive]      | `boolean`               |  true   | Allow drawing recursively from inner RollTable results |
| [options.displayChat]    | `boolean`               |  true   | Whether to automatically display the results in chat |
| [options.rollMode]       | `string`                |  null   | Type of rollMode for the chat card: `'blindroll','gmroll','selfroll'` |
| [options.rollsAmount]    | `string or number`      |   1     | The rolls amount value  |
| [options.dc]             | `string or number`      |  null   | The dc value (only for Harvest type rolltable) |
| [options.skill]          | `string`                |  null   | The skill denomination (only for Harvest type rolltable). If there is a "," in the skill string. , it will be treated as an array of skills for example "nat,arc" implies that the roll result will be compared as both a nat (nat) and arcane (arc) roll |
| [options.distinct]       | `boolean`               |  false  | if checked the same result is not selected more than once indifferently from the number of 'Amount Roll' |
| [options.distinctKeepRolling]  | `boolean`         |  false  | if 'Distinct result' is checked and 'Amount Rolls' > of the numbers of the result, keep rolling as a normal 'Roll +' behavior |
| [options.usePercentage]    | `boolean`             |  false   | Use the % mechanism instead of the default formula+range behavior |
| [options.stackResultsWithBRTLogic] | `boolean`     |  false   |  if enabled the table results are stacked with the BRT logic like the module item-piles a new 'quantity' property is been added to the table result data to check how much the single result is been stacked |
| [options.rollAsTableType] | `string`              | null     | Accepted value are `'none','better','loot','harvest','story'`. Roll the RollRable as a specific BRT Roll Table type. Very useful for not duplicate the same rolltable for different usage. If not set the current BRT Roll Table types is used as usual. |
| [options.rollAsTableTypeAllTheTables] | `boolean`             |  false   | This setting make sense only when you use the parameter 'rollAsTableType'. If true it will treat all the inner tables (or child tables if you prefer) with the same type used on 'rollAsTableType'. Bu default is false. |

**Example**:

```js
const tableEntity  = game.tables.getName("Loot Table");
game.modules.get('better-rolltables').api.betterTableRollV2(tableEntity, { rollMode: 'blindroll'});


let tableHarvester = game.tables.get("KyItttMdWxH4hGNf");
game.modules.get("better-rolltables").api.betterTableRollV2(tableHarvester, {
   rollMode: "gmroll",
   dc: 10,
   skill: "med"
});
```

---

### Generate Chat Story

`game.modules.get("better-rolltables").api.generateChatStory(tableEntity,options)` ⇒ `Promise<void>`

Generate a story

**Returns**: `Promise<void>` - Details of the chatcard message created

| Param                    | Type                    | Default | Description                                            |
|--------------------------|-------------------------|---------|--------------------------------------------------------|
| tableEntity              | `RollTable`             |         | tableEntity rolltable to generate content from         |

**Example**:

```js
const tableEntity  = game.tables.getName("Loot Table");
game.modules.get('better-rolltables').api.generateChatStory(tableEntity);

```

---


### Create a Table from a compendium

`game.modules.get("better-rolltables").api.createTableFromCompendium(compendiumName, tableName, { weightPredicate })` ⇒ `Promise<Document>`

Create a new RollTable by extracting entries from a compendium.

**Returns**: `Promise<Document>` - Details of the chatcard message created

| Param                    | Type                    | Default | Description                                            |
|--------------------------|-------------------------|---------|--------------------------------------------------------|
| compendiumName           | `string`                |         | the name of the compendium to use for the table generation  |
|  tableName               | `string`                |         | OPTIONAL: the name of the table entity that will be created |
|  weightPredicate         | `function(Document)`    |         | OPTIONAL: a function that returns a weight (number) that will be used for the tableResult weight for that given entity. returning 0 will exclude the entity from appearing in the table |

**Example**:

Using `createTableFromCompendium()` and omitting the optional weightPredicate in a macro or a module.
The following example will take the content of the compendium **dnd5e.items** and create a new rollable table named **My table name**.

```js
game.modules.get("better-rolltables").api.createTableFromCompendium("My table name", "dnd5e.items");
```

You can also filter the entries taken from the the referenced compendium or customize
the weights of each tableResult providing an optional predicate argument when calling `createTableFromCompendium()`.

The optional argument is expected to be an object like this `{weightPredicate: fooFunction}`.

`fooFunction` will be called on every entry/tableResult during table generation.
Entries/tableResults with a weight of `0` will be removed.

#### Filtering the entries

```js
game.modules.get("better-rolltables").api.createTableFromCompendium(
 "001 TABLE",
 "dnd5e.items",
 { weightPredicate: predicate }
);

/*
* this function **has to return the weight** as an integer to use in the table. (0 will not include the item)
*/
function predicate(entity) {
    if (entity.type !== "consumable") return 0;
    // dnd5e 5.x: the consumable kind is system.type.value ("potion", "scroll", ...).
    // Older dnd5e releases used system.consumableType.
    const consumableType = entity.system?.type?.value ?? entity.system?.consumableType;
    if (consumableType !== "potion") return 0;
    return 1;
}
```
The above predicate function will only select potions from the dnd5e.items compendium.

#### Adding weight

When not (just) using the predicate function to filter unwanted entries it can be used to
to change the weights.

```js
game.modules.get("better-rolltables").api.createTableFromCompendium("RarityWeightedTable",
    "dnd5e.items",
    { weightPredicate: rarityFilter }
);

// dnd5e 5.x: the rarity is a single string in system.rarity ("common", "uncommon", ...).
const RARITY_WEIGHTS = { common: 16, uncommon: 8, rare: 4, veryRare: 2, legendary: 1 };

function rarityFilter(entity) {
    if (entity.type !== "loot") return 0;
    return RARITY_WEIGHTS[entity.system?.rarity] ?? 0;
}
```



---

### Generate Loot

`game.modules.get("better-rolltables").api.generateLoot(tableEntity,options)` ⇒ `Promise<{flavor: *, sound: string, user: *, content: *}>`

Generate a loot

**Returns**: `Promise<object<{flavor: *, sound: string, user: *, content: *}>>` - Details of the chatcard message created

| Param                    | Type                    | Default | Description                                            |
|--------------------------|-------------------------|---------|--------------------------------------------------------|
| tableEntity              | `RollTable`             |         | tableEntity rolltable to generate content from         |
| options                  | `object`                |         | OPTIONAL: Options to pass to the function                        |
| [options.roll]           | `Roll or string`        |  null   | An optional pre-configured Roll instance which defines the dice roll to use |
| [options.recursive]      | `boolean`               |  true   | Allow drawing recursively from inner RollTable results |
| [options.displayChat]    | `boolean`               |  true   | Whether to automatically display the results in chat |
| [options.rollMode]       | `string`                |  null   | Type of rollMode for the chat card: `'blindroll','gmroll','selfroll'` |
| [options.rollsAmount]    | `string or number`      |   1     | The rolls amount value  |
| [options.dc]             | `string or number`      |  null   | The dc value (only for Harvest type rolltable) |
| [options.skill]          | `string`                |  null   | The skill denomination (only for Harvest type rolltable). If there is a "," in the skill string. , it will be treated as an array of skills for example "nat,arc" implies that the roll result will be compared as both a nat (nat) and arcane (arc) roll |
| [options.distinct]       | `boolean`               |  false  | if checked the same result is not selected more than once indifferently from the number of 'Amount Roll' |
| [options.distinctKeepRolling]  | `boolean`         |  false  | if 'Distinct result' is checked and 'Amount Rolls' > of the numbers of the result, keep rolling as a normal 'Roll +' behavior |
| [options.usePercentage]    | `boolean`             |  false   | Use the % mechanism instead of the default formula+range behavior |
| [options.stackResultsWithBRTLogic] | `boolean`     |  false   |  if enabled the table results are stacked with the BRT logic like the module item-piles a new 'quantity' property is been added to the table result data to check how much the single result is been stacked |
| [options.rollAsTableType] | `string`              | null     | Accepted value are `'none','better','loot','harvest','story'`. Roll the RollRable as a specific BRT Roll Table type. Very useful for not duplicate the same rolltable for different usage. If not set the current BRT Roll Table types is used as usual. |
| [options.rollAsTableTypeAllTheTables] | `boolean`             |  false   | This setting make sense only when you use the parameter 'rollAsTableType'. If true it will treat all the inner tables (or child tables if you prefer) with the same type used on 'rollAsTableType'. Bu default is false. |

**Example**:

```js
const tableEntity  = game.tables.getName("Loot Table");
game.modules.get('better-rolltables').api.generateLoot(tableEntity, options: { rollMode: 'blindroll'});

```

---


### Generate Chat Loot

`game.modules.get("better-rolltables").api.generateChatLoot(tableEntity,options)` ⇒ `Promise<{flavor: *, sound: string, user: *, content: *}>`

Generate a chat loot

**Returns**: `Promise<object<{flavor: *, sound: string, user: *, content: *}>>` - Details of the chatcard message created

| Param                    | Type                    | Default | Description                                            |
|--------------------------|-------------------------|---------|--------------------------------------------------------|
| tableEntity              | `RollTable`             |         | tableEntity rolltable to generate content from         |
| options                  | `object`                |         | OPTIONAL: Options to pass to the function                        |
| [options.roll]           | `Roll or string`        |  null   | An optional pre-configured Roll instance which defines the dice roll to use |
| [options.recursive]      | `boolean`               |  true   | Allow drawing recursively from inner RollTable results |
| [options.displayChat]    | `boolean`               |  true   | Whether to automatically display the results in chat |
| [options.rollMode]       | `string`                |  null   | Type of rollMode for the chat card: `'blindroll','gmroll','selfroll'` |
| [options.rollsAmount]    | `string or number`      |   1     | The rolls amount value  |
| [options.dc]             | `string or number`      |  null   | The dc value (only for Harvest type rolltable) |
| [options.skill]          | `string`                |  null   | The skill denomination (only for Harvest type rolltable). If there is a "," in the skill string. , it will be treated as an array of skills for example "nat,arc" implies that the roll result will be compared as both a nat (nat) and arcane (arc) roll |
| [options.distinct]       | `boolean`               |  false  | if checked the same result is not selected more than once indifferently from the number of 'Amount Roll' |
| [options.distinctKeepRolling]  | `boolean`         |  false  | if 'Distinct result' is checked and 'Amount Rolls' > of the numbers of the result, keep rolling as a normal 'Roll +' behavior |
| [options.usePercentage]    | `boolean`             |  false   | Use the % mechanism instead of the default formula+range behavior |
| [options.stackResultsWithBRTLogic] | `boolean`     |  false   |  if enabled the table results are stacked with the BRT logic like the module item-piles a new 'quantity' property is been added to the table result data to check how much the single result is been stacked |
| [options.rollAsTableType] | `string`              | null     | Accepted value are `'none','better','loot','harvest','story'`. Roll the RollRable as a specific BRT Roll Table type. Very useful for not duplicate the same rolltable for different usage. If not set the current BRT Roll Table types is used as usual. |
| [options.rollAsTableTypeAllTheTables] | `boolean`             |  false   | This setting make sense only when you use the parameter 'rollAsTableType'. If true it will treat all the inner tables (or child tables if you prefer) with the same type used on 'rollAsTableType'. Bu default is false. |

**Example**:

```js
const tableEntity  = game.tables.getName("Loot Table");
game.modules.get('better-rolltables').api.generateChatLoot(tableEntity, options: { rollMode: 'blindroll'});

```

---

### Add Loot to selected token

`game.modules.get("better-rolltables").api.addLootToSelectedToken(tableEntity, token, options)` ⇒ `Promise<void>`

Add loot to selcted token ( or the one passed as a argument)

**Returns**: `Promise<void>` - Details of the chatcard message created

| Param                    | Type                    | Default | Description                                            |
|--------------------------|-------------------------|---------|--------------------------------------------------------|
| tableEntity              | `RollTable`             |         | tableEntity rolltable to generate content from         |
| token                    | `TokenDocument`         |         | OPTIONAL: is either a token or an array of tokens (like `canvas.tokens.controlled`).  |
| options                  | `object`                |         | OPTIONAL: Options to pass to the function              |
| [options.roll]           | `Roll or string`        |  null   | An optional pre-configured Roll instance which defines the dice roll to use |
| [options.recursive]      | `boolean`               |  true   | Allow drawing recursively from inner RollTable results |
| [options.displayChat]    | `boolean`               |  true   | Whether to automatically display the results in chat |
| [options.rollMode]       | `string`                |  null   | Type of rollMode for the chat card: `'blindroll','gmroll','selfroll'` |
| [options.rollsAmount]    | `string or number`      |   1     | The rolls amount value  |
| [options.dc]             | `string or number`      |  null   | The dc value (only for Harvest type rolltable) |
| [options.skill]          | `string`                |  null   | The skill denomination (only for Harvest type rolltable). If there is a "," in the skill string. , it will be treated as an array of skills for example "nat,arc" implies that the roll result will be compared as both a nat (nat) and arcane (arc) roll |
| [options.distinct]       | `boolean`               |  false  | if checked the same result is not selected more than once indifferently from the number of 'Amount Roll' |
| [options.distinctKeepRolling]  | `boolean`         |  false  | if 'Distinct result' is checked and 'Amount Rolls' > of the numbers of the result, keep rolling as a normal 'Roll +' behavior |
| [options.usePercentage]    | `boolean`             |  false   | Use the % mechanism instead of the default formula+range behavior |
| [options.stackResultsWithBRTLogic] | `boolean`     |  false   |  if enabled the table results are stacked with the BRT logic like the module item-piles a new 'quantity' property is been added to the table result data to check how much the single result is been stacked |
| [options.rollAsTableType] | `string`              | null     | Accepted value are `'none','better','loot','harvest','story'`. Roll the RollRable as a specific BRT Roll Table type. Very useful for not duplicate the same rolltable for different usage. If not set the current BRT Roll Table types is used as usual. |
| [options.rollAsTableTypeAllTheTables] | `boolean`             |  false   | This setting make sense only when you use the parameter 'rollAsTableType'. If true it will treat all the inner tables (or child tables if you prefer) with the same type used on 'rollAsTableType'. Bu default is false. |

**Example**:

```js
const tableEntity  = game.tables.getName("Loot Table");
game.modules.get('better-rolltables').api.generateChatLoot(tableEntity, options: { rollMode: 'blindroll'});
```

```js
// Draw from a table that contains items and add the items to a selected token's actor.

const table  = game.tables.getName("Monster Test");
const token = canvas.tokens.controlled[0];
const receiver = token?.actor;
if (!table || !receiver) {
  ui.notifications.warn("Missing table or selected token.");
  return null;
}

game.betterTables.addLootToSelectedToken(table, receiver, {displayChat:true});
```

---


### Roll compendium as rolltable

`game.modules.get("better-rolltables").api.rollCompendiumAsRolltable(compendium)` ⇒ `Promise<void>`

Roll compendium as rolltable

**Returns**: `Promise<void>` - Details of the chatcard message created

| Param                    | Type                    | Default | Description                                            |
|--------------------------|-------------------------|---------|--------------------------------------------------------|
| compendium               | `Compendium`            |         | compendium to generate content from         |

**Example**:

```js
(async () => {
const compendiumContent = await game.packs.get("name.of.the.compendium").getContent();
const table = compendiumContent .find(i => i.name === `Treasure Hoard: Challenge 11-16`);
game.modules.get("better-rolltables").api.generateLoot(table);
})()

```

---

### Populate an Item Piles merchant from a table, filtered by item property

`game.modules.get("better-rolltables").api.retrieveItemsDataFromRollTableResult({ table, options })` ⇒ `Promise<ItemData[]>`

Resolve a table into item data and keep only the results matching the merchant rules. The filter is
declarative and system agnostic: `path` is any property path of the drawn result or of the resolved
item data, so the same option works for a result flag, rarity (Fallout 2d20, dnd5e), level, price,
item type or a custom flag. A rejected draw is drawn again, so the table still returns the requested
number of results: rolling five results with a filter returns five matching results, not a filtered
subset of five.

| Param                    | Type                                                        | Default    | Description                                                                              |
|--------------------------|-------------------------------------------------------------|------------|------------------------------------------------------------------------------------------|
| table                    | `RollTable/string`                                          |            | The table to draw from                                                                   |
| [options]                | `RollOptions`                                               |            | Draw options, including `itemFilters`                                                    |
| [options.itemFilters]    | `Array<{path, operator, value, enabled, negate, scope}>`    | table flag | Filters combined with AND. A result is kept only when it satisfies every filter          |

Operators: `eq` (default), `neq`, `lt`, `lte`, `gt`, `gte`, `in`, `nin`, `includes`, `exists`.
Values are compared by type: `true`/`false` are booleans, numeric text is a number and everything
else is text compared without case, so a value typed in a text field (`"3"`, `"true"`, `"Rare"`)
matches the property it describes. The ordering operators need two numbers: a property that is not
numeric does not satisfy them and the item is hidden. An unknown operator keeps the item, so a typo
never empties the table. A row without a property or without a value is ignored, and a condition on
a property the item does not have hides the item, because the condition is not satisfied.

Each row has two toggles:

| Field     | Default | Description                                                                   |
|-----------|---------|-------------------------------------------------------------------------------|
| `enabled` | `true`  | When `false` the row stays on the table but does not filter                   |
| `negate`  | `false` | When `true` the row hides the items that satisfy the condition                |

Rows combine with AND and `negate` applies to its own row, so a positive row and a negated row
read `A AND NOT B`; use `in`/`nin` when a single row must accept several values. The value of `in`,
`nin` and `includes` is a comma separated list: every entry is trimmed, so `common, rare` is two
values and not one literal. The dialog shows the resulting rule under the rows and warns when two
active rows exclude each other (same property, operator and value, one negated and one not), because
no item can satisfy both.

A path is read on the drawn result first and, when the result does not have it, on the item resolved
from that result. A result flag such as `flags.better-rolltables.brt-skill-value` is therefore read
on the result, while `system.rarities` is read on the item. Set `scope` to `"result"` or `"item"` to
skip the fallback when the same path exists in both places.

An array entry is written in bracket notation, because the path is a plain string:
`system.rarities[0].type` and `system["rarities"][0]["type"]` read the first rarity, and the dot form
`system.rarities.0.type` is accepted too. On an array property `includes` matches when the array
contains any of the listed entries (`system.rarities` contains `common, rare`), while on a text
property it matches when the text contains any of them.

The exact path depends on the system: dnd5e 6.x stores the rarity as an array in `system.rarities`,
while older versions use the `system.rarity` string. The picker lists the paths of the installed
system, so choose the row from there instead of typing it from memory.

The filter runs before the conversion: the rejected draws are drawn again (up to 20 extra draws), so
the caller receives the requested number of matching results. When the table cannot satisfy the
request, the matching results found so far are returned.
`retrieveItemsDataFromRollTableResultSpecialHarvester` accepts the same option.

**From the table sheet**: open the table with a BRT sheet (Better, Loot, Harvest or Story) and use
**Configure item filters** in the Summary tab. The dialog saves the rows on the table, so every
macro and module that populates an Item Piles pile from that table uses them without extra options.
The **On** column applies the row and the **Not** column inverts it. A row can read a result flag
(`flags.better-rolltables.brt-skill-value`) or an item property (`system.rarities`); the results that
do not match are drawn again, so the table still returns the requested number of results. The list
button next to the property path opens a picker with the paths of the saved results (`text`, `img`,
`flags.*`) and of the first item they resolve to (`system.*`), each with a sample value; an array also
lists its first entry with the index (`system.rarities[0]`, `system.rarities[0].type`). The table is
not rolled. The rows are stored in the `brt-item-filters` flag:

```js
table.getFlag("better-rolltables", "brt-item-filters");
// [{ path: "system.rarities[0].type", operator: "eq", value: "rare", enabled: true, negate: false }]
```

`options.itemFilters` wins over the flag when both are present, and a row saved by the dialog can
be switched off instead of deleted. Saving an empty dialog removes the flag. The filters apply to
the Item Piles population, not to the Roll+ chat card.

**Example**: merchant inventory with a maximum rarity.

```js
const api = game.modules.get("better-rolltables").api;
const merchant = game.actors.getName("Merchant | Weapons");
const maxRarity = 3; // value rolled by the player

const items = await api.retrieveItemsDataFromRollTableResult({
    table: game.tables.getName("Shop | Weapons"),
    options: {
        rollMode: "gmroll",
        itemFilters: [{ path: "system.rarity", operator: "lte", value: maxRarity }],
    },
});

await game.itempiles.API.addItems(merchant, items, { removeExistingActorItems: true });
```

When the property is an array, use `includes`:

```js
itemFilters: [{ path: "system.properties", operator: "includes", value: "mgc" }]
```

**Filter on a result flag**: a BRT harvest row stores the skill value in
`flags.better-rolltables.brt-skill-value`, so this table keeps only the results rolled with a skill
value of 15 or less - and still returns the requested number of results, because the rejected draws
are drawn again.

```js
itemFilters: [{ path: "flags.better-rolltables.brt-skill-value", operator: "lte", value: 15 }]
```

**Hide what matches**: `negate` inverts a row, so this table keeps every item that is not a
consumable.

```js
itemFilters: [{ path: "system.type.value", value: "consumable", negate: true }]
```

**Keep a row without using it**: `enabled: false` stores the condition on the table but skips it,
so a merchant can switch a rule off without retyping it.

```js
itemFilters: [{ path: "system.rarity", operator: "lte", value: 3, enabled: false }]
```

**Example**: the same result without the `itemFilters` option, filtering in the macro.

```js
const items = await api.retrieveItemsDataFromRollTableResult({
    table: game.tables.getName("Shop | Weapons"),
    options: { rollMode: "gmroll" },
});
const allowed = items.filter((item) => Number(item.system?.rarity ?? 0) <= maxRarity);
await game.itempiles.API.addItems(merchant, allowed, { removeExistingActorItems: true });
```

Item Piles also has its own per-item **Hidden** and **Not for sale** flags and a merchant
**Hide New Items** setting. Use `itemFilters` to decide which items the table produces, and the
Item Piles flags when the item must stay in the pile but not be visible to the players.

---

# NEW API

WHEN I WILL FIND THE TIME...

# TODO

```
let tableHarvester = game.tables.getName("Better Harvester | Aarakocra RollTable");
game.modules.get("better-rolltables").api.retrieveItemsDataFromRollTableResultSpecialHarvester({
   table: tableHarvester,
   options: {
      rollMode: "gmroll",
      dc: 10,
      skill: "med"
   }
});


const returnArr = await game.modules.get("better-rolltables").api.retrieveItemsDataFromRollTableResultSpecialHarvester({
    table: tableHarvester,
    options: {
    rollMode: "gmroll",
    dc: dcValue,
    skill: skillDenom
    }
});

const itemsData = await game.modules.get("better-rolltables").api.retrieveItemsDataFromRollTableResult({
    table: tableHarvester,
    options: {
        rollMode: "gmroll",
        dc: dcValue,
        skill: skillDenom
    }
});


 game.modules.get("better-rolltables").api.convertTokensToItemPiles();

 game.modules.get("better-rolltables").api.convertTokensToSingleItemPile();

 game.modules.get("better-rolltables").api.resultToItemData(tableResult);

 game.modules.get('better-rolltables').api.retrieveMinDCOnTable(actor, table);

 game.modules.get('better-rolltables').api.addRollTablesToActorList(actor, data, options = {});

game.modules.get('better-rolltables').api.retrieveActorList(actor, brtType) ;

game.modules.get('better-rolltables').api.retrieveItemsDataFromRollTableResultActorList(actor, brtType) {
```
