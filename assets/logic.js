(function (root) {
  "use strict";

  // Unit definitions: factor = how many base units of that dimension one of this unit is.
  // Dimension groups: mass (kg), volume (l), count (sheets).
  var UNITS = {
    kg: { dim: "mass", factor: 1 },
    g: { dim: "mass", factor: 0.001 },
    lb: { dim: "mass", factor: 0.45359237 },
    oz: { dim: "mass", factor: 0.028349523125 },
    l: { dim: "volume", factor: 1 },
    ml: { dim: "volume", factor: 0.001 },
    gal: { dim: "volume", factor: 3.785411784 },
    sheet: { dim: "count", factor: 1 },
    sheets: { dim: "count", factor: 1 },
    pack: { dim: "count", factor: 1 },
    each: { dim: "count", factor: 1 }
  };

  // Base unit targets: how many of the underlying base unit one "base unit" represents.
  var BASE_TARGETS = {
    kg: { dim: "mass", size: 1 },
    l: { dim: "volume", size: 1 },
    "100sheets": { dim: "count", size: 100 }
  };

  function normalizeUnit(u) {
    return String(u == null ? "" : u).trim().toLowerCase();
  }

  function parseNumber(raw) {
    if (typeof raw === "number") return isFinite(raw) ? raw : NaN;
    var s = String(raw == null ? "" : raw).trim();
    if (!s) return NaN;
    // strip currency symbols and spaces, keep digits, dot, comma, minus
    s = s.replace(/[^0-9.,\-]/g, "");
    if (!s) return NaN;
    // If both comma and dot present, treat comma as thousands separator.
    if (s.indexOf(",") !== -1 && s.indexOf(".") !== -1) {
      s = s.replace(/,/g, "");
    } else if (s.indexOf(",") !== -1) {
      // comma as decimal separator
      s = s.replace(/,/g, ".");
    }
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function splitLine(line) {
    if (line.indexOf("\t") !== -1) return line.split("\t");
    if (line.indexOf(";") !== -1) return line.split(";");
    return line.split(",");
  }

  function looksLikeHeader(cells) {
    var joined = cells.join(" ").toLowerCase();
    var hasWord = /product|item|name|pack|size|unit|price|cost/.test(joined);
    var numericCells = cells.filter(function (c) {
      return !isNaN(parseNumber(c)) && String(c).trim() !== "";
    }).length;
    return hasWord && numericCells < 2;
  }

  // Parse raw text into rows. Returns { rows: [...], errors: [...] }.
  function parseQuoteText(text) {
    var rows = [];
    var errors = [];
    var lines = String(text == null ? "" : text).split(/\r?\n/);
    var first = true;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) continue;
      var cells = splitLine(line).map(function (c) { return c.trim(); });
      if (first) {
        first = false;
        if (looksLikeHeader(cells)) continue;
      }
      if (cells.length < 4) {
        errors.push({ line: i + 1, message: "expected 4 columns (product, pack size, unit, price)" });
        continue;
      }
      var product = cells[0];
      var packSize = parseNumber(cells[1]);
      var unit = normalizeUnit(cells[2]);
      var price = parseNumber(cells[3]);
      if (!product) {
        errors.push({ line: i + 1, message: "missing product name" });
        continue;
      }
      if (!isFinite(packSize) || packSize <= 0) {
        errors.push({ line: i + 1, message: "pack size must be a positive number" });
        continue;
      }
      if (!UNITS[unit]) {
        errors.push({ line: i + 1, message: "unknown unit \"" + cells[2] + "\"" });
        continue;
      }
      if (!isFinite(price) || price < 0) {
        errors.push({ line: i + 1, message: "price must be a non-negative number" });
        continue;
      }
      rows.push({ line: i + 1, product: product, packSize: packSize, unit: unit, price: price });
    }
    return { rows: rows, errors: errors };
  }

  // Convert one row to a normalized price per base unit.
  // Returns { ok: true, value } or { ok: false, reason }.
  function normalizeRow(row, baseUnit, rate) {
    var target = BASE_TARGETS[baseUnit];
    if (!target) return { ok: false, reason: "unknown base unit" };
    var u = UNITS[row.unit];
    if (!u) return { ok: false, reason: "unknown unit" };
    if (u.dim !== target.dim) {
      return { ok: false, reason: "unit dimension mismatch (" + u.dim + " vs " + target.dim + ")" };
    }
    var r = isFinite(rate) && rate > 0 ? rate : 1;
    var totalBase = row.packSize * u.factor; // in underlying base unit (kg, l, or count)
    if (totalBase <= 0) return { ok: false, reason: "zero quantity" };
    var perTarget = (row.price * r) / totalBase * target.size;
    return { ok: true, value: perTarget };
  }

  // Build ranked comparison. Returns { groups: [...], skipped: [...], baseUnit }.
  function buildComparison(rows, baseUnit, rate) {
    var byProduct = {};
    var order = [];
    var skipped = [];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var res = normalizeRow(row, baseUnit, rate);
      if (!res.ok) {
        skipped.push({ row: row, reason: res.reason });
        continue;
      }
      var key = row.product.toLowerCase();
      if (!byProduct[key]) {
        byProduct[key] = { product: row.product, items: [] };
        order.push(key);
      }
      byProduct[key].items.push({
        product: row.product,
        packSize: row.packSize,
        unit: row.unit,
        price: row.price,
        normalized: res.value
      });
    }
    var groups = order.map(function (key) {
      var g = byProduct[key];
      g.items.sort(function (a, b) { return a.normalized - b.normalized; });
      var min = g.items.length ? g.items[0].normalized : NaN;
      g.items.forEach(function (it, idx) {
        it.rank = idx + 1;
        it.cheapest = idx === 0;
        it.savingsVsCheapest = idx === 0 ? 0 : it.normalized - min;
      });
      return g;
    });
    return { groups: groups, skipped: skipped, baseUnit: baseUnit };
  }

  function formatNumber(n, digits) {
    if (!isFinite(n)) return "—";
    var d = typeof digits === "number" ? digits : 4;
    return n.toFixed(d);
  }

  function baseUnitLabel(baseUnit) {
    if (baseUnit === "kg") return "per kg";
    if (baseUnit === "l") return "per liter";
    if (baseUnit === "100sheets") return "per 100 sheets";
    return "per unit";
  }

  function csvEscape(v) {
    var s = String(v == null ? "" : v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  // Build CSV text from a comparison result.
  function toCSV(comparison, currency) {
    var cur = currency ? String(currency) : "";
    var label = baseUnitLabel(comparison.baseUnit);
    var lines = [];
    lines.push(["Product", "Pack size", "Unit", "Price", "Normalized (" + label + (cur ? ", " + cur : "") + ")", "Rank", "Cheapest"].map(csvEscape).join(","));
    comparison.groups.forEach(function (g) {
      g.items.forEach(function (it) {
        lines.push([
          it.product,
          it.packSize,
          it.unit,
          it.price,
          formatNumber(it.normalized, 4),
          it.rank,
          it.cheapest ? "yes" : "no"
        ].map(csvEscape).join(","));
      });
    });
    return lines.join("\n");
  }

  var api = {
    UNITS: UNITS,
    BASE_TARGETS: BASE_TARGETS,
    parseNumber: parseNumber,
    parseQuoteText: parseQuoteText,
    normalizeRow: normalizeRow,
    buildComparison: buildComparison,
    formatNumber: formatNumber,
    baseUnitLabel: baseUnitLabel,
    toCSV: toCSV
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.QuoteLogic = api;
  }
})(typeof window !== "undefined" ? window : null);
