# Brand images

`logo.svg` is Dockhand's own logo, copied unchanged from [Finsys/dockhand](https://github.com/Finsys/dockhand) (`static/logo.svg`), for the README. The Dockhand name and logo are trademarks of Finsys and aren't covered by this repository's licence. When Dockhand changes its logo, copy the new file here.

`icon.svg` redraws Dockhand's mark (`static/dockhand-mark.svg` there) in one color with fewer, bolder shapes, so it still reads at the 18 to 24 pixels Home Assistant shows icons at; `icon-24.svg` is its tracing onto Material Design's 24 by 24 grid, the path the cards register as the `dockhand:logo` icon (`src/common/custom-icons.ts`). To redo it after changing `icon.svg`: render it black on white (`rsvg-convert -w 976 -b white icon.svg -o icon.png`), trace that with potrace into a single path, and scale the path to fit 22 units centred in 24. Both carry the same trademark as the logo.
