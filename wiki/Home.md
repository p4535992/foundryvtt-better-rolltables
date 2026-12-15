# Better Roll Tables user guide

Choose a sheet based on what you want the players to receive. The examples below use Foundry VTT 14.371 with D&D 5e 6.1.2 and Item Piles.

| Sheet | Example |
| --- | --- |
| [Better](#better-tables) | Pick an encounter on a road, using a die or percentage ranges. |
| [Loot](#loot-tables) | Draw an item from a surveyor’s satchel. |
| [Harvest](#harvest-tables) | Compare a Nature check to a DC and draw a material. |
| [Story](#story-tables) | Draw a journal page and turn its dice and variables into a scene for chat. |

For one page per feature, with screenshots and the optional module behaviour, see the [feature index](./features/README.md).

## Choose a sheet

1. As GM, enable **Better Roll Tables**, **Item Piles** and its required dependencies in the world’s **Manage Modules** window.
2. Open **Rollable Tables** in the sidebar. Create a table or open one you own. Open the sheet’s header menu and choose **Configure Sheet**.
3. Under **Document → This Sheet**, choose **BRT - Better Rolltable**, **BRT - Loot Rolltable**, **BRT - Harvest Rolltable** or **BRT - Story Rolltable**. Click **Save Sheet Configuration**. The **Defaults** section controls the world-wide choice for other tables.

![Sheet Configuration with BRT - Better Rolltable selected under This Sheet](./img/foundry-14/choose-sheet.png)

Use **Edit** in the sheet header to change the table. **Summary** holds the roll formula and draw options. **Results** holds the rows and their ranges. Click **Update Roll Table** to save. Switch to **View** to see the sheet as a player would use it.

## Better tables

1. Choose **BRT - Better Rolltable**. In **Edit → Summary**, give the table a name and a **Roll Formula**. The road encounter example uses `1d4`. Enable **Draw with Replacement** if the same encounter can happen again.
2. Under **Results**, use **Add New Result** to create four text rows. Give each a name, a description and a single-number range from 1 through 4. Save the table and switch to **View**.
3. Open **Jump to result** and choose **The orchard**. Focus moves to the third row so you can read it. You can also use Tab to reach the selector, the arrow keys to choose a row, and Enter to confirm. Browsing the rows leaves them all available.
4. Click **Roll+** to draw. The die determines which encounter appears in chat, independently of the row in focus.

![Encounters on the North Road with the third row, The orchard, in focus and Roll+ in the footer](./img/foundry-14/better-draw.png)

A text result can evaluate dice. For example, enter `/roll (1d4)+5` to generate a number from 6 to 9 at draw time. A result can also link to another roll table. A nested result with a BRT quantity of `4d4` draws from the child table that many times.

### Set percentage ranges

1. Switch to **Edit → Results** and enable **Use percentages for Roll+**. Each row now has a minimum and a maximum percentage.
2. For four equally likely results, enter **0.1–25**, **25.1–50**, **50.1–75** and **75.1–100**, as shown below. Both ends of each interval count.
3. Click **Update Roll Table**, then **Roll+**. BRT uses a d1000 so each step is 0.1%. Leave a gap if you want a possible miss. A roll in that gap produces an empty result in chat.

![The Results editor with percentage draws enabled and four adjacent intervals covering the full roll](./img/foundry-14/better-percentages.png)

## Loot tables

1. Choose **BRT - Loot Rolltable**. In **Edit → Results**, drag Item documents from the Items directory or a compendium onto the table. The linked items in the example are a brass compass, a waxed map case and a copper trade token.
2. Give the rows ranges of **1**, **2** and **3**, set the **Roll Formula** to `1d3` in **Summary**, and save. This makes each item equally likely.
3. Switch to **View** and click **Roll+**. The loot card names the drawn item. For a currency result, add a text row such as `/currency 32gp 1d2sp`, extend the formula and ranges to include it, and draw again. Use currency abbreviations supported by Item Piles in your system.

![The Surveyor’s Satchel with three linked Item results, each assigned one face of a d3](./img/foundry-14/loot-table.png)

## Harvest tables

1. Choose **BRT - Harvest Rolltable**. Add the materials as Item results and set their ranges. **Glasswing Harvest** uses three materials, a `1d3` formula and a table DC of **12**.
2. To reproduce the threshold on a new world table, name it **Glasswing Harvest** and run the following once as GM in a script macro. The table description in the screenshot tells players which check to make.

```js
const table = game.tables.getName("Glasswing Harvest");
await table.setFlag("better-rolltables", "brt-dc-value", "12");
```

![Glasswing Harvest with a DC 12 Nature check in the description and three possible material results](./img/foundry-14/harvest-table.png)

3. Roll the character’s Nature check. On the table, click **Roll+**. When **Harvest check** opens, enter the final total, including modifiers, and confirm with the checkmark.
4. In this example **14** clears DC 12 and qualifies for a material. A **12** also succeeds. A lower total yields no material.

![Harvest check dialog with a final total of 14 entered](./img/foundry-14/harvest-check.png)

## Story tables

1. Create a journal entry with a text page named **Dawn crossing**. In the page editor, enter each of the following lines as its own paragraph. Under `#definition`, the die supplies a value for `{lanterns}`. Under `#story`, the sentence uses that value.

```text
#definition
[[1d4]] as {lanterns}
#story
At dawn, {lanterns} lanterns shine through the river mist.
```

2. Choose **BRT - Story Rolltable**. In **Edit → Results**, drag the journal **page** onto the table. For the two-row example below, add a second page named **Evening crossing**, give the two pages ranges of **1** and **2**, and set the table formula to `1d2`. Save.
3. Click **Roll+**. BRT draws a page, evaluates its definitions and sends the story to chat. One draw of **Dawn crossing** produced “At dawn, 3 lanterns shine through the river mist.” Add a `#storyGM` paragraph heading if you also want a separate passage for the GM.

![News at the Ferry with links to the Dawn crossing and Evening crossing journal pages](./img/foundry-14/story-table.png)

To try a finished generator, import **Random NPC** from **BRT - Story Tables**. Keep **BRT - Story Generators** and **BRT - Story Tables** accessible, select the Story sheet on the imported table and click **Roll+**.

## Crafting rewards

1. As GM, activate the crafting module you use. Open **Configure Settings → Better Roll Tables**. Search for `integration` to find the two world settings shown below. **Enable Beaver’s Crafting integration (D&D 5e)** and **Enable Mastercrafted integration** both start off.
2. Check the integration you want, save the settings and reload the world. You can enable either one individually.

![Better Roll Tables world settings filtered to show the unchecked Beaver’s Crafting and Mastercrafted integrations](./img/foundry-14/crafting-settings.png)

3. Open a BRT table in **Edit → Summary**. Set **Crafting check for item rewards** to the check’s position in the recipe. Use **1** for the first check, **2** for the second, or **0** to disable the feature for this table.
4. Under **Results**, give direct Item links inclusive ranges. For example, use **1–14** for a common potion and **15–25** for a greater potion. Save the table.
5. In **Beaver’s Crafting** on D&D 5e, add the table as a recipe output. In **Mastercrafted**, edit the recipe book and drag the table into a product slot. Complete a successful recipe. A selected check total of **15** awards the greater potion. The lookup uses that check’s final total and leaves the rows available for the next craft.

## Player draws and chat

Players with **Observer** permission can use **Roll+**. With **Draw with Replacement** enabled, a player can draw while alone. On a world table without replacement, a connected GM or table owner can record the draw for everyone. If neither is online, the player receives a preview and the result stays available. A GM can use **Reset Results** to make previously drawn rows available again.

With **Dice So Nice!**, enable **Enable 3D dice on Roll Tables** in that module and **Display Roll Formula to Chat** on the table. For Hexplorer, Monk’s Active Tile Triggers and the other supported modules, see the [integration table](../README.md#module-integrations). For scripted draws, see the [macro API](./api/api.md).
