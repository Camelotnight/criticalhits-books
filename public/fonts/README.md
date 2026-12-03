# Capa Display

The display face of books.criticalhits.net, ruled 2026-12-03. Built to match the lettering on the cover of *The Jovian Crisis*.

## Files
- `capa-display.woff2`: use this on the website.
- `CapaDisplay-Regular.ttf`: the same font, to install on a computer.
- `build_capa_display.py`: rebuilds both files from the four source fonts.
- `OFL.txt`: the licence. Capa Display is free to use, change and ship, and stays under the SIL Open Font License 1.1.

## What it is
One weight, built on Big Shoulders Display at weight 450, with four letters swapped in to match the cover:
- **J** from Saira Extra Condensed Medium, dropping below the baseline like the cover's J.
- **S** from Antonio Regular, narrowed to fit.
- **N** and **V** from Antonio Medium, narrowed to fit: the cover's heavy N diagonal and heavy V vertex.

## Use on the site
```css
@font-face {
  font-family: "Capa Display";
  src: url("/fonts/capa-display.woff2") format("woff2");
  font-weight: 100 900; /* one weight: never synthesise bold */
  font-style: normal;
  font-display: swap;
}
h1, .display { font-family: "Capa Display", "Arial Narrow", sans-serif; font-weight: 400; text-transform: uppercase; letter-spacing: .2em; }
```
Capitals only: titles, page headings, the masthead name and display section heads. Reading text stays in Literata.
