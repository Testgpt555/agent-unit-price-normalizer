# Quote Normalizer

An offline, client-side tool that turns a pasted or dropped supplier quote table into a ranked unit-price comparison. Each row is converted to a single chosen base unit (per kg, per liter, or per 100 sheets), an optional manual currency rate is applied, and the cheapest option per product is flagged. Results can be exported to CSV or copied to the clipboard. Nothing leaves the browser.

## What it does

- Accepts rows as `product, pack size, unit, price`, separated by tab, comma, or semicolon. A header row is detected and skipped.
- Understands mass units (kg, g, lb, oz), volume units (l, ml, gal), and count units (sheet, sheets, pack, each).
- Converts every row to the selected base unit: **per kg**, **per liter**, or **per 100 sheets**.
- Applies an optional currency rate you type in manually (a multiplier applied to every price before ranking). No network calls are made.
- Groups rows by product, sorts each group by normalized price, and flags the cheapest option per product.
- Shows the extra cost of each non-cheapest option versus the cheapest in the same product group.
- Exports the full comparison to CSV (download or clipboard).
- Reports parse errors and rows skipped because their unit dimension does not match the chosen base unit.

## How to run

No build step and no server required.

1. Open `index.html` directly in a modern browser (double-click it, or use `File > Open`).
2. Paste quote rows into the text area, or drop a `.csv` / `.txt` file onto the drop zone.
3. Choose a base unit, optionally enter a currency rate and label, and read the ranked table.
4. Use **Export CSV** or **Copy CSV** to take the result elsewhere.

Click **Load sample** to see a worked example.

## How to test

The logic lives in `assets/logic.js` as pure functions and is tested with Node's built-in `assert` module.

```
node tests/logic.test.js
```

On success it prints `ok - N checks passed` and exits 0. On failure it prints a `FAIL` line and exits non-zero.

## Limits

- Unit conversion uses fixed factors (e.g. 1 lb = 0.45359237 kg, 1 gal = 3.785411784 l). It does not handle density, so mass and volume are never converted into each other.
- Count units (`sheet`, `sheets`, `pack`, `each`) are treated as interchangeable counts; the tool does not know how many sheets are in a pack unless you enter the pack size in sheets.
- The currency rate is a single manual multiplier. There is no live exchange-rate lookup and no per-row currency.
- Product grouping is by exact case-insensitive name. `Flour` and `Flour (white)` are different products.
- Prices are parsed leniently (currency symbols and thousands separators are stripped), but ambiguous formats such as `1.234` are read as a decimal, not as thousands.
- CSV export is a plain comma-separated file with quoted fields; it is not tuned for any specific spreadsheet locale.
- Designed for modest tables (hundreds of rows). Very large pastes may feel slow because the table re-renders on every keystroke.
