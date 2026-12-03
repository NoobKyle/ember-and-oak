# Ember & Oak color palette

A warm coffee-house palette: off-white surfaces, deep brown ink, a copper accent and a charcoal sidebar.

- **Source of truth:** `client/src/styles/index.css` (the Tailwind v4 `@theme` block).
- **Chart colors:** repeated in `client/src/components/charts/chartTheme.ts`.
- **Usage:** each token becomes a Tailwind utility, for example `bg-accent`, `text-ink-muted` or `border-line`.

## Brand / accent

| Token | Hex | Use |
|---|---|---|
| `accent` | `#a8652f` | Copper: primary buttons, links, highlights |
| `accent-strong` | `#8a4f22` | Hover and pressed states, link text |
| `accent-soft` | `#f4e9df` | Accent backgrounds and selected rows |
| `brown` | `#5c4636` | Secondary brand brown |
| `espresso-800` | `#3b2418` | Logo circle, sign-in splash background |
| `oak-500` | `#a67c52` | Logo leaf, splash subtitle |

## Surfaces & lines

| Token | Hex | Use |
|---|---|---|
| `canvas` | `#f6f3ee` | Page background (warm off-white) |
| `surface` | `#ffffff` | Cards, dialogs |
| `surface-muted` | `#faf8f5` | Table headers, subtle fills |
| `line` | `#e7e1d8` | Hairline borders |
| `line-strong` | `#d6cec2` | Input borders |

## Text

| Token | Hex | Use |
|---|---|---|
| `ink` | `#24201d` | Primary text |
| `ink-muted` | `#6b6158` | Secondary text |
| `ink-subtle` | `#9a9087` | Hints, placeholders |

## Sidebar (dark charcoal)

| Token | Hex | Use |
|---|---|---|
| `sidebar` | `#1e1d1b` | Background |
| `sidebar-raised` | `#2a2826` | Active or hovered item |
| `sidebar-line` | `#34312e` | Dividers |
| `sidebar-ink` | `#e4ded6` | Text |
| `sidebar-muted` | `#8f877e` | Secondary text |

## Status

These colors are reserved for status. They are never used as chart series, and they always appear with an icon or a text label so meaning never depends on color alone.

| Status | Strong (`good`, …) | Soft background (`good-soft`, …) |
|---|---|---|
| Good | `#2f7a3a` | `#e8f2e8` |
| Warning | `#a66a00` | `#fbf1dc` |
| Serious | `#b9551f` | `#fbe9de` |
| Critical | `#b3342f` | `#f9e3e1` |
| Info | `#2b5f93` | `#e5eef7` |

## Chart series

Series always take colors in this fixed order; they are never cycled. A color follows its entity, not its rank.

| # | Token | Name | Hex |
|---|---|---|---|
| 1 | `series-1` | Copper | `#b5652a` |
| 2 | `series-2` | Blue | `#2b6cb0` |
| 3 | `series-3` | Ochre | `#c28f1c` |
| 4 | `series-4` | Plum | `#94498d` |
| 5 | `series-5` | Green | `#3f8f4f` |

Chart surface: `#ffffff`. Gridlines: `#ece7df`.

## Notes

- The app has no dark mode; every token is light-theme only.
- Change a color in `index.css`, then update `chartTheme.ts` to match for chart colors.
