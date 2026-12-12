# Quote Unit Comparator

An offline, single-page tool that turns a pasted supplier quote table into a ranked
price comparison. Every quote is normalised to one base unit you choose (per kg,
per liter, or per 100 sheets), an optional manual currency rate is applied, and the
cheapest option per product is flagged. Results export to CSV. Nothing leaves the
browser.

## What it does

- Accepts a pasted table or a dropped `.csv` / `.txt` file. Columns are
  `product, pack size, unit, price`, separated by tab, comma, semicolon or pipe.
  A header row is detected and skipped.
- Converts mass units (`mg, g, kg, lb, oz`), volume units (`ml, cl, dl, l, gal, qt, pt, floz`)
  and count units (`sheet(s), pack(s), unit(s)`) into the chosen base unit.
- Applies an optional currency rate (a multiplier you type in) to every price before
  ranking, and lets you label the currency.
- Ranks quotes within each product, flags the cheapest, and reports rows that were
  skipped because their unit does not match the base unit's dimension.
- Exports the ranked table to CSV via a local download.

## How to run

Open `index.html` directly in a browser from the file system. No server, build step,
or network access is required. Click **Load sample** to see it working.

## How to test

```
node tests/logic.test.js
```

The test file uses only Node's built-in `assert`, prints `ok - N checks passed` on
success, and exits non-zero on failure. It requires `../assets/logic.js`.

## Limits

- Only the units listed above are recognised; anything else is reported as an
  unknown unit and skipped.
- A quote can only be compared against a base unit of the same dimension. Mixing
  mass and volume quotes in one comparison is not supported; mismatched rows are
  skipped and counted.
- The currency rate is a single manual multiplier. There is no live exchange-rate
  lookup and no per-row currency handling.
- Count units (`pack`, `unit`) are treated as equivalent to sheets for the
  per-100-sheets base; the tool does not know what a pack actually contains.
- Parsing is line-based and does not handle quoted fields containing the delimiter
  on input (CSV output does escape commas and quotes).
- No persistence: reloading the page clears the input.
