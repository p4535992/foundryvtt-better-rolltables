# Percentage ranges for Roll+

Percentage ranges replace the single-number ranges with a minimum and a maximum percentage. They are useful when the results must cover a precise chance, including a possible miss.

1. Switch to **Edit → Results** and enable **Use percentages for Roll+**. Each row now has a minimum and a maximum percentage.
2. For four equally likely results, enter **0.1–25**, **25.1–50**, **50.1–75** and **75.1–100**. Both ends of each interval count.
3. Click **Update Roll Table**, then **Roll+**. BRT uses a d1000 so each step is 0.1%. Leave a gap if you want a possible miss. A roll in that gap produces an empty result in chat.

![The Results editor with percentage draws enabled and four adjacent intervals covering the full roll](../img/foundry-14/better-percentages.png)

The sheet accepts bounds in steps of 0.1% and keeps Roll+ available after a draw. Percentage draws preserve the d1000 even when no interval matches, including during multiple draws.

## Related

- [Better tables](better-tables.md)
- [Roll+ workflow](roll-plus.md)

## Demonstrations

### GM view

![Enabling percentages and entering the four intervals in the Results editor](../images/gm/percentage-ranges.gif)

[Download the GM WebM](../videos/gm/percentage-ranges.webm)

### Player view

![The result drawn with the percentage intervals appears in chat](../images/player/percentage-ranges.gif)

[Download the Player WebM](../videos/player/percentage-ranges.webm)
