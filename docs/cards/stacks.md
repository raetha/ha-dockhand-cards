# Dockhand Stacks Card

[All cards](../../README.md#cards)

```yaml
type: custom:dockhand-stacks-card
environments_order: [] # environment display order; all environments are included by default
exclude_device_ids: [] # environments to leave out
name: null # optional — Composed or Custom, same as every other card's Name field
show_settings_link: true # link to view stacks in Dockhand
layout: rows # rows | chips (a small pill each, as many to a line as fit)
show_chip_icons: true # chips only: each chip's status icon
visible_badges: [container_count, updates, type, tags] # per-row details; add `cpu` and `memory` for CPU and memory in use, `environment` for an environment pill, `controls` for the Stack card's buttons
group_by: environment # none | environment | status | type
sort_by: name # name | status | containers | cpu | memory (most first)
filters: {} # which rows show — see lists.md
show_filtered_count: true # a "Hidden by filters" line under a filtered list
```

Every stack in one environment, several, or all of them, one compact row each: status, type, container count, and pending updates; CPU and memory in use can be added (when stack stats are enabled), memory as an amount in whole units, as Dockhand's stacks list shows it. Each of those details can be turned off under **Row details** in the editor. Choosing environments works the same way on every multi-environment card — see [Choosing environments](lists.md#choosing-environments).

**Controls**, under **Row details**, adds the Stack card's buttons to each row: deploy, start while stopped, and restart and stop while running, asking before anything but Start. It's off by default so a stray tap on a list can't stop anything. System stacks get none, as on the Stack card.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="../images/stacks-list-light.png">
  <img src="../images/stacks-list.png" alt="Stacks card" width="420">
</picture>

## Chips

**Layout: Chips** shows each stack as a small pill instead of a row, as many to a line as the card's width allows, so a wide card takes a line or two and a narrow one more. Each chip is tinted in its status color, the same colors and icons the rows use. The status icon is there by default so a state isn't told by color alone; **Show status icons on chips** turns it off. Tap a chip to open it, as you would a row; on a computer, hovering shows the details a row would (status, container count, updates, CPU and memory, and the environment when the card spans several). Press and hold a chip (or right-click it, or press the menu key or Shift+F10) to show its row, with the default row details, under the chips; Escape, a tap elsewhere or holding it again closes it. Chips have no **Row details** setting, so the editor swaps it for the icons setting. Grouping, sorting, filters and **Always show problems** work the same, and the [Containers card](containers.md#chips) does it too. The Overview card takes it as `stacks_layout` and `stacks_show_chip_icons`.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="../images/stacks-chips-light.png">
  <img src="../images/stacks-chips.png" alt="Stacks card as chips" width="420">
</picture>
