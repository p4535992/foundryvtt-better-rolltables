# Story tables from journal pages

The Story sheet draws a journal page and turns its text into a narrative for chat. Definitions evaluate dice and variables, and a separate passage can be reserved for the GM.

1. Create a journal entry with a text page named **Dawn crossing**. In the page editor, enter each of the following lines as its own paragraph. Under `#definition`, the die supplies a value for `{lanterns}`. Under `#story`, the sentence uses that value.

```text
#definition
[[1d4]] as {lanterns}
#story
At dawn, {lanterns} lanterns shine through the river mist.
```

2. Choose **BRT - Story Rolltable**. In **Edit → Results**, drag the journal **page** onto the table. For the two-row example below, add a second page named **Evening crossing**, give the two pages ranges of **1** and **2**, and set the table formula to `1d2`. Save.
3. Click **Roll+**. BRT draws a page, evaluates its definitions and sends the story to chat. One draw of **Dawn crossing** produced “At dawn, 3 lanterns shine through the river mist.” Add a `#storyGM` paragraph heading if you also want a separate passage for the GM.

![News at the Ferry with links to the Dawn crossing and Evening crossing journal pages](../img/foundry-14/story-table.png)

To try a finished generator, import **Random NPC** from **BRT - Story Tables**. Keep **BRT - Story Generators** and **BRT - Story Tables** accessible, select the Story sheet on the imported table and click **Roll+**.

To choose a definition based on an earlier roll, put the conditional line before the fallback. The first matching definition supplies the value.

```text
#definition
[[1d4]] AS {lanterns}
IF (lanterns == "1") [[2]] AS {guards}
[[4]] AS {guards}
#story
There are {guards} guards at the crossing.
```

Use `==` or `!=` with a quoted value. Conditions can combine comparisons with `AND` and `OR`. A missing definition fails its comparison. For a table draw, comparisons use the text of the result description, or its name when the description is empty. Inline formatting is preserved in the generated story.

## Related

- [Bundled compendiums](compendiums.md)
- [Roll+ workflow](roll-plus.md)
- [Item filters](item-filters.md)

## Demonstrations

### GM view

![Roll+ draws a journal page, evaluates its definition and posts the story](../images/gm/story-tables.gif)

[Download the GM WebM](../videos/gm/story-tables.webm)

### Player view

![The generated story text in the player chat log](../images/player/story-tables.gif)

[Download the Player WebM](../videos/player/story-tables.webm)
