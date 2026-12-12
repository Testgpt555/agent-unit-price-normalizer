(function (root) {
  "use strict";

  // Unit conversion factors to a canonical base per dimension.
  // Mass canonical: grams. Volume canonical: milliliters. Count canonical: sheets.
  var MASS = { g: 1, kg: 1000, mg: 0.001, lb: 453.59237, oz: 28.349523125 };
  var VOLUME = { ml: 1, l: 1000, cl: 10, dl: 100, gal: 3785.411784, qt: 946.352946, pt: 473.176473, floz: 29.5735295625 };
  var COUNT = { sheet: 1, sheets: 1, pack: 1, packs: 1, unit: 1, units: 1 };

  function normUnit(u) {
    return String(u == null ? "" : u).trim().toLowerCase();
  }

  function dimensionOf(unit) {
    var u = normUnit(unit);
    if (Object.prototype.hasOwnProperty.call(MASS, u)) return "mass";
    if (Object.prototype.hasOwnProperty.call(VOLUME, u)) return "volume";
    if (Object.prototype.hasOwnProperty.call(COUNT, u)) return "count";
    return null;
  }

  // Convert a quantity expressed in `unit` into the canonical unit of its dimension.
  function toCanonical(qty, unit) {
    var u = normUnit(unit);
    if (Object.prototype.hasOwnProperty.call(MASS, u)) return qty * MASS[u];
    if (Object.prototype.hasOwnProperty.call(VOLUME, u)) return qty * VOLUME[u];
    if (Object.prototype.hasOwnProperty.call(COUNT, u)) return qty * COUNT[u];
    return null;
  }

  // Base unit -> {dimension, canonicalPerBase}
  function baseSpec(baseUnit) {
    var b = normUnit(baseUnit);
    if (b === "kg") return { dimension: "mass", perBase: 1000, label: "per kg" };
    if (b === "l") return { dimension: "volume", perBase: 1000, label: "per liter" };
    if (b === "100sheets") return { dimension: "count", perBase: 100, label: "per 100 sheets" };
    return null;
  }

  // Parse a raw text table into rows of {product, packSize, unit, price}.
  // Returns {rows, errors}. Never throws.
  function parseTable(text) {
    var rows = [];
    var errors = [];
    if (typeof text !== "string") return { rows: rows, errors: ["No input"] };
    var lines = text.split(/\r?\n/);
    var seenData = false;
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      if (!raw || !raw.trim()) continue;
      var cells = splitCells(raw);
      if (cells.length < 4) {
        errors.push("Line " + (i + 1) + ": expected 4 columns, got " + cells.length);
        continue;
      }
      var product = cells[0].trim();
      var packSize = parseNumber(cells[1]);
      var unit = cells[2].trim();
      var price = parseNumber(cells[3]);
      // Skip a header row on first data line.
      if (!seenData && isHeader(product, cells[1], cells[2], cells[3])) {
        seenData = true;
        continue;
      }
      seenData = true;
      if (!product) { errors.push("Line " + (i + 1) + ": empty product"); continue; }
      if (packSize === null || packSize <= 0) { errors.push("Line " + (i + 1) + ": bad pack size"); continue; }
      if (price === null || price < 0) { errors.push("Line " + (i + 1) + ": bad price"); continue; }
      if (!dimensionOf(unit)) { errors.push("Line " + (i + 1) + ": unknown unit \"" + unit + "\""); continue; }
      rows.push({ product: product, packSize: packSize, unit: unit, price: price, line: i + 1 });
    }
    return { rows: rows, errors: errors };
  }

  function splitCells(line) {
    if (line.indexOf("\t") !== -1) return line.split("\t");
    if (line.indexOf("|") !== -1) return line.split("|");
    if (line.indexOf(";") !== -1) return line.split(";");
    return line.split(",");
  }

  function parseNumber(s) {
    if (s == null) return null;
    var cleaned = String(s).replace(/[^0-9.\-]/g, "");
    if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
    var n = Number(cleaned);
    return isFinite(n) ? n : null;
  }

  function isHeader(a, b, c, d) {
    var joined = (a + " " + b + " " + c + " " + d).toLowerCase();
    return /product/.test(joined) && /(price|cost)/.test(joined);
  }

  // Normalise a single row to price per base unit. Returns null if dimension mismatch.
  function normaliseRow(row, baseUnit, rate) {
    var spec = baseSpec(baseUnit);
    if (!spec) return null;
    if (dimensionOf(row.unit) !== spec.dimension) return null;
    var canonicalQty = toCanonical(row.packSize, row.unit);
    if (canonicalQty === null || canonicalQty <= 0) return null;
    var effectivePrice = row.price;
    if (typeof rate === "number" && isFinite(rate) && rate > 0) {
      effectivePrice = row.price * rate;
    }
    var perBase = (effectivePrice / canonicalQty) * spec.perBase;
    return {
      product: row.product,
      packSize: row.packSize,
      unit: row.unit,
      price: row.price,
      effectivePrice: effectivePrice,
      perBase: perBase,
      line: row.line
    };
  }

  // Build ranked comparison. Returns {groups, skipped, baseLabel}.
  // groups: [{product, items:[{...rank, cheapest}]}]
  function compare(rows, baseUnit, rate) {
    var spec = baseSpec(baseUnit);
    var groups = {};
    var order = [];
    var skipped = [];
    for (var i = 0; i < rows.length; i++) {
      var n = normaliseRow(rows[i], baseUnit, rate);
      if (!n) { skipped.push(rows[i]); continue; }
      if (!Object.prototype.hasOwnProperty.call(groups, n.product)) {
        groups[n.product] = [];
        order.push(n.product);
      }
      groups[n.product].push(n);
    }
    var out = [];
    for (var g = 0; g < order.length; g++) {
      var name = order[g];
      var items = groups[name].slice().sort(function (a, b) { return a.perBase - b.perBase; });
      for (var k = 0; k < items.length; k++) {
        items[k].rank = k + 1;
        items[k].cheapest = k === 0;
      }
      out.push({ product: name, items: items });
    }
    return { groups: out, skipped: skipped, baseLabel: spec ? spec.label : "" };
  }

  function formatMoney(n, currencyLabel) {
    var v = Number(n);
    if (!isFinite(v)) return "-";
    var s = v.toFixed(4);
    return currencyLabel ? s + " " + currencyLabel : s;
  }

  // Build CSV text from a compare() result.
  function toCsv(result, currencyLabel) {
    var lines = ["product,pack_size,unit,price,effective_price,per_base,rank,cheapest"];
    for (var g = 0; g < result.groups.length; g++) {
      var items = result.groups[g].items;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        lines.push([
          csvCell(it.product),
          it.packSize,
          csvCell(it.unit),
          it.price,
          round4(it.effectivePrice),
          round4(it.perBase),
          it.rank,
          it.cheapest ? "yes" : "no"
        ].join(","));
      }
    }
    return lines.join("\n");
  }

  function round4(n) {
    return Math.round(Number(n) * 10000) / 10000;
  }

  function csvCell(s) {
    var str = String(s == null ? "" : s);
    if (/[",\n]/.test(str)) return '"' + str.replace(/"/g, '""') + '"';
    return str;
  }

  var api = {
    parseTable: parseTable,
    normaliseRow: normaliseRow,
    compare: compare,
    toCsv: toCsv,
    baseSpec: baseSpec,
    dimensionOf: dimensionOf,
    toCanonical: toCanonical,
    formatMoney: formatMoney
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.QuoteLogic = api;
  }
})(typeof window !== "undefined" ? window : null);
