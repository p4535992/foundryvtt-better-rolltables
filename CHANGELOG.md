# Changelog

## [Unreleased]

## [14.0.5] - 2026-12-29

### Added

- Fabricate recipes can award Item rows from world or compendium BRT tables using a successful stage’s check total. The GM links the recipe and stage in the table summary.
- BRT sheets support table subtypes and optional overrides on individual results. GMs can extend the catalog in world settings. Modules can register additional English identifiers and read effective subtypes through the BRT API.

### Changed

- The RollTable footer explains Draw Result, Roll+ and Restock Tokens on hover. The restock button appears for GMs and assistant GMs when they select a token they own with an actor inventory.

- GMs can link a recipe directly from a searchable list with a module filter or drop it onto a table’s summary. The sheet shows the linked recipe, its source, Change and Unlink actions, named stages and row quantities. Table-side links support Fabricate, Mastercrafted and Beaver’s Crafting on D&D 5e, including Beaver 5.6 checks that report a margin.
- Replacing a linked crafting recipe preserves a disabled reward check. The table summary marks unsaved recipe or check changes until the GM saves or restores the saved values.
- BRT chat cards reserve a fixed thumbnail column so item names and quantities stay legible in a narrow chat sidebar.

- Roll cards wrap long names, align quantities and show the same type or subtype icon as the directory. Loot and Harvest cards show evaluated currency once and retain narrative row labels.
- GMs can cycle through missing links on a table and use fuzzy name and tag search in the token restock chooser. World tables appear before compendium matches.
- The GM's optional chat reroll action asks for confirmation before drawing and updates the existing card's dice, heading and results together.
- Optional crafting integrations now use a shared provider registry. The recipe check field appears in the table summary once a provider has connected to its crafting module.

## [14.0.4] - 2026-12-21

### Fixed

- Placing a merchant or pile with BRT auto-population enabled credits the currencies awarded by its configured tables and selected rows, including draws that yield only coins. Items and currency come from the same draw. [Item Piles #768](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/issues/768)

## [14.0.3] - 2026-12-21

### Added

- GMs and Assistant GMs can drop a world or compendium RollTable onto an Item Piles inventory, merchant or vault window. The restock dialog targets the token that opened the window, or the world actor if opened directly. Loot tables preselect currency delivery, including currencies from the table and the drawn row. [Item Piles #768](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/issues/768)

### Fixed

- Changing a result’s linked document updates the UUID and original name used for future repairs while preserving custom labels. Converting a document result to text clears its old link. The link column also shows and repairs explicit BRT links on legacy text rows while preserving their text.
- Auto-population checks the destination before rolling. If Foundry cancels a token unlink, the shared actor keeps its inventory and coins. A cancelled or empty item delivery skips its currency payment and remains eligible for a retry.
- The restock chooser includes untyped world and compendium tables that yield actor portraits or scene maps when the Item Piles system adapter supports them.
- Story definitions respect conditional branches, accept styled paragraphs and can draw again from an exhausted table without replacement. Comparisons use the visible result text, falling back to the result name, and treat line breaks as spaces while preserving them in chat. Link labels such as `What If (Weather)` work in definitions.
- Release preparation preserves existing artifacts when the requested version has no valid changelog entry.

## [14.0.2] - 2026-12-19

### Fixed

- Package only runtime files from `src/` and compiled packs. Keep the wiki, tests and repository documents out of the module ZIP.

## [14.0.1] - 2026-12-17

### Added

- GM macros and other modules can open **Restock tokens** with `api.openTokenRestock()`, optionally specifying scene tokens and a world or compendium RollTable UUID.
- The module manifest lists Tagger, libWrapper and system-specific Item Piles adapters as recommendations. Each adapter identifies the game system it supports.
- Restocking suggests RollTables that share Tagger tags with the selected token, actor or prototype token and shows the matching tags. GMs can filter the chooser by name, tag, type or collection, and optionally assign different tables to groups of tokens in one delivery.
- **Restock tokens** shows each target’s inventory tables from Item Piles alongside alternatives. Name suggestions list world tables first, followed by compendium matches. Other eligible tables are available under their pack names and roll directly from the compendium. Opening the dialog from a sheet or dropping a table preselects it. Choosing a different table applies only to that delivery and preserves the saved Item Piles links and roll settings.
- GMs can right-click a scene token and choose **Restock from token**. BRT suggests readable world and compendium tables by token or actor name and lists a matching table's direct child tables. GMs can draw the parent with its normal nested rolls or pick one child. Recent choices last for the GM's session. Existing Item Piles merchants offer **Generate new stock** and **Replenish assortment**, both based on a fresh roll.
- GMs can drag a world or compendium RollTable onto a scene token to open **Restock tokens** for that token. The same confirmation is available for selected tokens from a BRT sheet, the table directory and Item Piles windows. Confirm to draw and deliver items, optionally credit rolled currencies, or top up existing stock to the rolled quantity.
- Restocking groups selected tokens by their linked actor. Keep **Unlink** checked for independent draws and per-token Item Piles conversion controls. Clear it to roll once for the shared inventory and choose one conversion type for the group. Conversion defaults to off.
- Table results can award currency formulas per row. The D&D 5e Loot compendium includes **Individual Treasure By CR** and four challenge-rating tiers.
- The RollTable sidebar shows the BRT type and flags broken document links. GMs can repair links for one table or folder and review ambiguous matches from column **L**. The restock, row-currency and relink controls are available in all eight supported languages.
- Use **Configure item filters** on the Summary tab of Better, Loot, Harvest and Story sheets to limit inventory by row flags and item properties. Pick a path from the table's own data, set a comparison and enable or invert each rule. The dialog previews the combined rule and flags conflicting conditions. Restock chat shows the goods delivered. Ordinary Roll+ draws keep their usual results.
- The inventory macros `retrieveItemsDataFromRollTableResult` and `retrieveItemsDataFromRollTableResultSpecialHarvester` accept an `itemFilters` override. Filters support typed values, array entries, set membership and explicit item or result scope. An ordinary filtered draw can retry up to 20 times to fill missing slots. A merchant in `addAll` mode skips excluded entries.
- Enable **Auto-populate item piles on placement** to stock new tokens from the tables saved in Item Piles, including `timesToRoll` and `addAll`. Macros can call `api.autoPopulateItemPile` directly.
- Enable **Auto-populate actor lists on placement** to stock ordinary tokens from their BRT actor lists, including currencies. Macros can call `api.autoPopulateActorList` or let `api.autoPopulateToken` select the source. Both placement settings default to off. A token flag can override the world setting and a completion marker prevents repeat deliveries.
- The module includes an Italian (`it`) locale, declared in the manifest, with the main settings and sheet labels translated.

### Changed

- Three bundled compendiums have new IDs. `brt-loot` is now `brt-loot-dnd5e`, `brt-gen` is now `brt-better-gen`, and `brt-harvest-harvester` is now `brt-harvest-monsters-dnd5e`. Use **Relink results** on world tables that still refer to the old compendium UUIDs.
- The release workflow checks the dated changelog entry before installing dependencies and explains how to fix invalid or missing notes in the run summary.

### Fixed

- A pending currency payment follows the inventory that received the items. Overlapping placement and macro requests for the same token are handled once by the active GM.
- Repeated visits to a world table during one recursive draw preserve its drawn rows. Currency-only children pay out through their parents, and Loot and Harvest cards show currency-only rewards.
- Item Piles merchants in `addAll` mode respect the table's inventory filters.
- A zero draw count preserves drawn rows and awards no currency. Exhausted tables also skip their table-wide currency. A positive draw from a currency-only table still pays out.
- Filtered inventory draws request only the missing slots and track compendium rows across retries. A world table keeps unused stock available, and a compendium row drawn without replacement contributes only once.
- Automatic stocking leaves cancelled Item Piles deliveries eligible for retry. If the items arrived and the currency was cancelled, the next attempt finishes the currency payment.
- Story Roll+ from the sidebar and API publishes both the public passage and the GM whisper from the same draw. Actor-list item macros return one flat list in table order.
- A single active GM handles automatic token placement rewards, including when an assistant GM is the only GM online. Tokens stay linked when there is nothing to deliver. Item Piles population supports legacy world table IDs and skips unresolved tables.
- Story paragraphs retain hashtags and HTML colors. Only a standalone section heading switches between definitions, public text and GM text.
- A numeric roll count of zero draws no results. Both actor-list macro methods accept an omitted options argument.
- A valid native result UUID keeps pointing to the same item after a rename, including when another item takes its previous name.
- Token restocks use the recipient's challenge rating inside nested treasure tables. The Dire Wolf in the encounter example links to the D&D 5e monster compendium.
- Distinct percentage draws consume only the chosen row. Macros can override both distinct-result settings for a draw.
- **Restock tokens** draws inventory directly from selected and nested Harvest tables. Character skill checks apply when using **Roll+** on the Harvest sheet.
- Nested draws use each table's percentage ranges unless a macro explicitly overrides the roll mode. During one draw, a compendium table without replacement can award each row only once.
- Private Loot and Harvest cards show the currency totals from the original draw, including nested tables and currency rolled on individual rows.
- A dynamic Harvest check lets the player choose the skill used for the check. When the table has no skill list, the choices come from the thresholds on its rows.
- **Restock tokens** uses the selected table’s item filters for inventory and chat. Replacement draws fill rejected slots up to the existing retry limit.
- Drawing a nested RollTable includes its table-wide currency and the currency on its selected rows. Filtered restocks count currency from accepted branches and apply the root bonus once.
- Commercial variants of one linked item keep separate stock counts and chat rows. Replenishing a variant targets its own inventory stack.
- Token restocking validates the draw and planned delivery before unlinking. Shared inventories show one conversion control with the number of selected tokens.
- A failed compendium index now leaves other candidates available in column **L**. The picker identifies partial searches and automatic relinking skips matches whose uniqueness could not be verified.
- The compendium predicate examples use the current dnd5e property paths (`system.rarity` and `system.type.value`), so copying them no longer produces an empty table.

## [14.0.0] - 2026-12-03

### Added

- The Better, Loot, Harvest and Story sheets include a keyboard-accessible result selector in view and edit mode. The illustrated guide shows how to use all four sheets, set percentage ranges, resolve harvest checks and configure crafting rewards.
- Beaver’s Crafting (D&D 5e) and Mastercrafted can use a recipe check total to select item rewards. Each integration has its own world setting and starts off. Enable the integration and select the check number in the table’s Summary tab. Existing table check numbers are preserved (#19). Tested with D&D 5e 6.1.2, Beaver’s Crafting 4.20.0 and Mastercrafted 7.0.4.
- The **Use Roll+ for table draws** world setting lets macros and other modules use Roll+ for single and multiple draws. Silent draws return results to the caller. The setting defaults to on when Hexplorer or Monk’s Active Tile Triggers is active, and respects the GM’s saved choice. Tested with Hexplorer 3.0.5 and Monk’s Active Tile Triggers 14.01.
- Module settings include a direct link to the Better Roll Tables issue tracker.

### Changed

- Better Roll Tables now requires Foundry VTT 14. It uses native Foundry user queries for GM actions and retains the positional adapter for existing macros. Item Piles remains a required dependency.
- The development tools generate TypeScript declarations and an HTML reference from the JavaScript gameplay API. The build validates the source, compiles the compendiums and verifies the installable package.
- The manifest lists p4535992 as the current maintainer.

### Fixed

- Players with Observer permission can use Roll+ from the sheet or table directory. On world tables without replacement, a connected GM or table owner can record the draw. When neither is connected, players can preview a result without consuming it (#32).
- Editing a table preserves its window height and keeps the current results in view. Scrolling past either end of the results list continues scrolling the sheet (#36).
- Percentage draws preserve the d1000 even when no interval matches, including during multiple draws. The sheet accepts percentage bounds in steps of 0.1% and keeps Roll+ available after a draw (#45).
- Roll+ chat cards identify their source table and include the evaluated dice for nested draws and item quantities, so Dice So Nice! can animate the dice that produced the result (#31). Verified on the canvas with Dice So Nice! 6.4.5.
- Replacing a linked compendium item updates its document ID and chat link. Editing the display name keeps the same item. Dropping a journal page from the world or a compendium preserves the selected page in the sheet and in chat. Verified on Foundry 14.371 with Forbidden Lands 14.0.4.
- Roll+ handles repeated clicks and sends hidden draws to the GM. Nested table quantities, harvest thresholds, inline rolls and D&D currency formulas apply to the drawn results. The bundled Story examples use journal text pages.

## Previous releases

TODO

- Add confirm dialog on reset button ???
- Add flags for cost/price like already done for the quantity is possible now with item piles support

### 12.0.1

- Some bug fix on the BRT Table List Feature

### 12.0.0 (BETA)

- Update everything for v12 compatibility

### 2.1.19-20

- Update api actor list

### 2.1.18

- Add new feature "Actor List" connect with some uuid a actor to N rolltable useful for integrate this with other module

### 2.1.17

- Add new api parameters 'rollAsTableType' and 'rollAsTableTypeAllTheTables'so you can roll the same roll table as "Loot" or "Harvest" or "Better" or "Story"

### 2.1.16

- Add some api method and little fix here and there

### 2.1.15

- Add module settings patch... forceNormalizeIfNoResultAreDrawn

### 2.1.12-2.1.13-2.1.14

- Some bug fixing here and there
- Bug fix: https://github.com/p4535992/foundryvtt-better-rolltables/issues/35

### 2.1.10-11

- Bug fix: https://github.com/p4535992/foundryvtt-better-rolltables/issues/34

### 2.1.9

- Little fix on the multiple tokens loop

### 2.1.8

- Bug fix: https://github.com/p4535992/foundryvtt-better-rolltables/issues/32
- Bug fix: https://github.com/p4535992/foundryvtt-better-rolltables/issues/33
- Add new feature multiple skill denomination on harvest tables

### 2.1.7

- Add Dynamic DC feature with OR conditions

### 2.1.6

- Add options `stackResultsWithBRTLogic` to stack table results if you want like item piles do under the hood

### 2.1.5

- Rewrite everything on the chat card code
- Add helper for stack results
- Bug fix: https://github.com/p4535992/foundryvtt-better-rolltables/issues/30
- Add check on result.drawn as disabled if uuid is broken

### 2.1.4

- Little fix on method isUuid on retrieve helpers

### 2.1.3

- Add class compendium helpers
- Fix retrieve uuid doc sometime fails
- Fix customize image on rolltable
- Fix customize name on rolltable

### 2.1.2

- Big clean up
- Remove the multisystem we leverage everything with item piles
- Add inline roll for all brt types
- Add inline roll for additional currency on loot table
- Convert "Better Result" to a valid "TableResult" for use the toObject and getChatText methods
- Rename old better table reslt uuid tu uuidDoc
- Start a new documentation

### 2.1.1

- Little fix on check for dc with negative numbers

### 2.1.0 [BREAKING CHANGES]

[BREAKING CHANGES] New major release, don't update the module just before a session, take time to do some testing. I rewrote a lot of code, but the most important thing is that I now rely on the item piles module for more complex operations.

- Try to Bug fix: https://github.com/p4535992/foundryvtt-better-rolltables/issues/28
- Try to bug fix: https://github.com/p4535992/foundryvtt-better-rolltables/issues/26
- Add item-piles module as dependency and integrate in the core code of the module
- Add feature: https://github.com/p4535992/foundryvtt-better-rolltables/issues/11
- Can't replicate https://github.com/p4535992/foundryvtt-better-rolltables/issues/21
- Can't replicate: https://github.com/p4535992/foundryvtt-better-rolltables/issues/25
- Can't replicate: https://github.com/p4535992/foundryvtt-better-rolltables/issues/27

### 2.0.34

- Try to Bug fix again https://github.com/p4535992/foundryvtt-better-rolltables/issues/16

### 2.0.33

- Try to Bug fix https://github.com/p4535992/foundryvtt-better-rolltables/issues/22

### 2.0.32

- Bug fix https://github.com/p4535992/foundryvtt-better-rolltables/issues/16
- Bug fix https://github.com/p4535992/foundryvtt-better-rolltables/issues/25
- BUg fix https://github.com/p4535992/foundryvtt-better-rolltables/issues/23 ty to @DemianWright
- Add some comment on the sheet about the red background

### 2.0.31

- Little fix on \_createItem function

### 2.0.30

- Clean up the code remove old and deprecated config class in favor of the constants class
-

### 2.0.29

- allow (again) quantity formula to accept text (like 1d10) ty to @Pantus

### 2.0.27-28

- Add Feature: https://github.com/p4535992/foundryvtt-better-rolltables/issues/12

### 2.0.26

- Some clean up
- Removed the Spell Caching Feature for good, every system will manage this stuff

### 2.0.25

- Little fix on html template e removed the css background color for not override the one chosen from the system

### 2.0.24 [BREAKING CHANGES]

- Some bug fix on the updateOptions function
- NEW Feature: Add the options displayChat
- NEW Feature: Use Percentage instead range and weight !!! https://github.com/p4535992/foundryvtt-better-rolltables/issues/8
- Convert the input for Quantity and DC to number on the sheet
- Downgrade old method for roll , the one used from itemPiles for retrocompatibility here https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/f4aa02d179c8fee8ba74322db6f4989b23949ff8/src/helpers/pile-utilities.js#L1602

### 2.0.23

- Try to fix again: https://github.com/p4535992/foundryvtt-better-rolltables/issues/3 with socket trick

### 2.0.22

- Bug fix: https://github.com/p4535992/foundryvtt-better-rolltables/issues/9

### 2.0.21

- add check for rolltable not undefined on API methods
- remove old css for avoid to override standard css
- add a force rendition for the uuid reference on the table results to avoid to have all the rows colored red qhen change betwenn the old standard sheet and the new ones
- try to bug fix: https://github.com/p4535992/foundryvtt-better-rolltables/issues/7

### 2.0.20

- Bug fix API addLootToSelectedToken

### 2.0.19

- Bug fix on prepareCardData method on better-tables.js line 312

### 2.0.18

- Some little fix

### 2.0.17

- Big update a bunch of bug fixing and better management for inner hidden table result
- Bug fix: https://github.com/p4535992/foundryvtt-better-rolltables/issues/3
- New feature add 'Distinct Result' and 'Distinct Result keep Rolling' feature to the sheet

### 2.0.14-15-16

- Many bug fixing

### 2.0.13

- Many bug fix and big clean up of the code
-

### 2.0.9-10-11-12

- Bug fix https://github.com/p4535992/foundryvtt-better-rolltables/issues/2

### 2.0.8

- Little css fix

### 2.0.5-6-7

- Bug fix
- Add weight property to multisystem behaviour
- Add a better results to items data method with uuid on teh returned result

### 2.0.4

- Update pack and add flag result custom name

### 2.0.3

- Emergency bug fixing replace getDocuments() with contents on compendium

### 2.0.2

- Update chat card templates

### 2.0.1

- Some bug fix
- Regenerate packs
- Add flag for uuid
- Add code for automatic generate uuid referecne fom table result

### 2.0.0 [BREAKING CHANGES]

- [BREAKING CHANGES] Do not update just before a sessione take you time to mak some test
- Better API integration with many new options
- Better multisystem integration
- New feature: Add api method to convert compendium to rooltable with or without filter
- Every BRT Type Table has is own sheet
- Removed old Tag feature (i will look to a integration with the taggere module later)
- Removed old panel html behaviour
- New Feature: New HARVEST Table Type with filter for the result base on dc and skill string
- New Feature: Import table results on actor and or token
- Removed old integration with lootshet, just use whatever you like Item Piles, Dfred Pocket Change ecc. (Item Piles integration not excluded in the future)
- New Feature: Edit table result type Document/Compendium (render sheet) or type Text with Prose Mirror (ty to koboldworks for the inspiration)
- New Feature: Drag & drop and re-ordering table element (ty to koboldworks for the inspiration).
- New Feature: Generates appropriate weight value to results based on range, as opposed to doing the inverse with base sheet (ty to koboldworks for the inspiration).
- New Feature: Allows editing a text result in ProseMirror (ty to koboldworks for the inspiration).
- Add module settings for re-enable the old 1.9.X behaviour if you really want...
- Integration with the module [Better Harvesting & Looting](https://github.com/OhhLoz/Harvester), checkout the big compendium
- Documentation for api and use cases on demand...

### 1.9.4

- Adds an option to change the table roll to GM only. Add the hidden table checkbox feature on the roll drawn from rolltable (liKe the ol kandashi module)

### 1.9.3

- upgrade for fvtt11

### 1.9.2

- Fixed a retrocomaptibility error on flags for formula text

### v1.9.1 the [p4535992](https://github.com/p4535992) refactoring

- Maintance mode for fvtt10
- refactor the code with best practices

### v1.9.0.1 the [sasquach45932](https://github.com/sasquach45932) bug fixing

- Additional fixes for Foundry v10

### v1.9.0.0 the [elizeuangelo](https://github.com/elizeuangelo) rework

- Now fully compatible with Foundry v10

### v1.8.9.5 > v1.8.92/3/4

- added support for actor and scene conversion to map and portrait loot item
- Fixed several Spell scroll related issues
- Added general <a href="https://foundryvtt.com/packages/pf1">Pathfinder 1e</a> support. Thanks to <a href="https://github.com/mkahvi">Mana</a> for the quick help.
- Fixed the <a href="https://github.com/p4535992/foundryvtt- better- rolltables/blob/master/scripts/API.js">API</a>

### v1.8.9

- Several Updates by JackPrince [ <a href="https://discordapp.com/users/JackPrince#0494" title="JackPrince"><i class="fab fa- discord"></i></a> <a href="https://github.com/DanielBoettner"><i class="fab fa- github"></i></a> ]
- Interface updates
- simple tags one tables
- added an <a href="https://github.com/p4535992/foundryvtt- better- rolltables/blob/master/scripts/API.js">API</a>
- allow a betterRoll with options, this allows for example to roll with BetterRolltables from a Lootsheet(using the formulas from the lootsheet)

### v1.8.6

- Fixed a bug in <em>createTableFromCompendium()</em>

### v1.8.4

- various fixes
- Added a method that allows populating tokens (e.g. via macro)

### v1.8.3

- add option to disable message when generating loot to actor (disabled by default)
- fix null JournalEntry error when rolling story table

### v1.8.2

- Various bug fixes

### v1.8.1

- Various bug fixes

### v1.8.0

- Another update from Daimakaicho for this update
- add new currency sharing feature (to be activated in the options)
- remove all .mjs extension to help with reverse proxy
- fix images not loaded in compendiums when better- rolltables is enabled
- fix text results handled as items when using new tables mode
- fix broken result icon when result is a macro

### v1.7.0

- Thanks to Daimakaicho for this entire update! see <a href="https://github.com/p4535992/foundryvtt- better- rolltables/releases/tag/v1.7.0">patch notes</a> for full description
- Various QOL improvements (see the module option to enable them and patch notes for screenshots)
- A new option has been added to stick the header of rolltable to top
- A button is now append to linked rolltables in journal entries to roll table in one click!
- A "roll table" action has been add to rolltables context menu to allow rolling table without opening it
- A "Roll compendium" has been added on compendiums context menu to allow rolling on compendium without creating a specific rolltable

### v1.6.14

- Thanks to Daimakaicho for this entire update!
- Fixed create table from compendium
- improved roll table performance on big tables with multiple draws.
- random spell scroll generation improvements

### v1.6.13

- Thank to JackPrince and Daimakaicho for the update
- French Translation
- Story text is now selectable
- Various Bugfixes

### v1.6.12

- Another update from JackPrince#0494 (<a href="https://github.com/DanielBoettner">github.com/DanielBoettner</a>) fixing generation of spellscrolls.
- Add link and description of spell to the spell scrolls
- Updated the method to generate tables from a compendium
- Added an entry to the contextmenu of a compendium to start generation
- Fixes inline rolls like Lorem ipsum got [[3d6]] of dolor sit amet
- Adds German translation

### v1.6.11

- Thanks to JackPrince#0494 (<a href="https://github.com/DanielBoettner">github.com/DanielBoettner</a>) for this update, he fixed the broken tables loosing the table type after clicking update. <b>Note:</b> this fix requires foundry 0.8.8 to work
- code cleaning and api updates in preparation for foundry 0.9

### v1.6.10

- Fixed Item not stacking correctly when rolling a loot table on an actor
- Fixed Currency not working correctly when rolling a loot table on an actor
- Known issue: after clicking update the table type resets to default. As a workaround please modify the table, click update and after reset the type to the wanted one
- Please report bugs on github with screenshots showing the table and the related issue

### v1.6.9

- Fixed Story Tables not working in foundry 0.8.x
- Known issue: after clicking update the table type resets to default. As a workaround please modify the table, click update and after reset the type to the wanted one
- Please report bugs on github with screenshots showing the table and the related issue

### v1.6.8

- Fixed Formula field for each table result not showing
- Known issue: after clicking update the table type resets to default. As a workaround please modify the table, click update and after reset the type to the wanted one
- Please report bugs on github with screenshots showing the table and the related issue

### v1.6.7

- Fixed inner roll tables rolls broken in 0.8
- Updated module to work with foundry 0.8.x
- Merged pull request from Fotamecus to better support systems like PF1E

### v1.6.4

- Exposed API to get story reults via macro 'game.betterTables.getStoryResults(table)' (thanks jsabol)
- Added macro only function to add generated loot to selected token with 'game.betterTables.addLootToSelectedToken(table)' (Thanks VaderDojo for the code)

### v1.6.3

- Module updated for foundry 0.7.5
- fixed paypal link (that's why i was getting no tip right!?

### v1.5.1

- Faster performance when parsing loot tables with a lot of text entries
- Fixed a bug where text items where not created correctly

### v1.5.0

- Loot tables now also have the formula field for every result similar to (not for text result)
- Updated Loot table examples (5e) showcasing simpler table configuration
- New documentation page for <a href="https://github.com/p4535992/foundryvtt- better- rolltables/wiki/Loot- Tables">loot tables</a>
- Spanish translation (thanks to HonzoNebro)
