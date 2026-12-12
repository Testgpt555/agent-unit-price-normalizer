"use strict";

var assert = require("assert");
var L = require("../assets/logic.js");

var checks = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  checks++;
}
function eq(a, b, msg) {
  assert.strictEqual(a, b, msg);
  checks++;
}
function close(a, b, msg) {
  assert.ok(Math.abs(a - b) < 1e-6, msg + " (got " + a + ", want " + b + ")");
  checks++;
}

try {
  // parseTable basics
  var parsed = L.parseTable("product,pack size,unit,price\nFlour,25,kg,18.40\nFlour,1000,g,0.95");
  eq(parsed.rows.length, 2, "parses two data rows");
  eq(parsed.errors.length, 0, "no parse errors");
  eq(parsed.rows[0].product, "Flour", "product parsed");
  close(parsed.rows[0].packSize, 25, "pack size parsed");
  close(parsed.rows[0].price, 18.4, "price parsed");

  // header skipped
  var withHeader = L.parseTable("Product, Pack Size, Unit, Price\nRice,10,kg,12");
  eq(withHeader.rows.length, 1, "header row skipped");

  // bad rows reported
  var bad = L.parseTable("Flour,0,kg,5\nFlour,1,kg,abc\nFlour,1,zzz,5");
  eq(bad.rows.length, 0, "bad rows rejected");
  eq(bad.errors.length, 3, "three errors reported");

  // dimension detection
  eq(L.dimensionOf("kg"), "mass", "kg is mass");
  eq(L.dimensionOf("L"), "volume", "L is volume");
  eq(L.dimensionOf("sheets"), "count", "sheets is count");
  eq(L.dimensionOf("banana"), null, "unknown unit is null");

  // normaliseRow: 25 kg for 18.40 -> per kg 0.736
  var n = L.normaliseRow({ product: "Flour", packSize: 25, unit: "kg", price: 18.4, line: 1 }, "kg", null);
  close(n.perBase, 0.736, "25kg/18.40 -> 0.736 per kg");

  // 1000 g for 0.95 -> per kg 0.95
  var n2 = L.normaliseRow({ product: "Flour", packSize: 1000, unit: "g", price: 0.95, line: 2 }, "kg", null);
  close(n2.perBase, 0.95, "1000g/0.95 -> 0.95 per kg");

  // rate applied
  var n3 = L.normaliseRow({ product: "Flour", packSize: 25, unit: "kg", price: 18.4, line: 1 }, "kg", 2);
  close(n3.perBase, 1.472, "rate doubles per-kg price");

  // dimension mismatch -> null
  var n4 = L.normaliseRow({ product: "Oil", packSize: 5, unit: "L", price: 42, line: 1 }, "kg", null);
  eq(n4, null, "volume row skipped for kg base");

  // per 100 sheets
  var n5 = L.normaliseRow({ product: "Paper", packSize: 500, unit: "sheets", price: 3.2, line: 1 }, "100sheets", null);
  close(n5.perBase, 0.64, "500 sheets/3.20 -> 0.64 per 100 sheets");

  // compare ranks and flags cheapest
  var rows = [
    { product: "Flour", packSize: 25, unit: "kg", price: 18.4, line: 1 },
    { product: "Flour", packSize: 1000, unit: "g", price: 0.95, line: 2 },
    { product: "Flour", packSize: 50, unit: "lb", price: 30, line: 3 }
  ];
  var cmp = L.compare(rows, "kg", null);
  eq(cmp.groups.length, 1, "one product group");
  eq(cmp.groups[0].items.length, 3, "three items");
  eq(cmp.groups[0].items[0].cheapest, true, "first is cheapest");
  eq(cmp.groups[0].items[0].rank, 1, "first rank is 1");
  eq(cmp.groups[0].items[2].cheapest, false, "last not cheapest");
  ok(cmp.groups[0].items[0].perBase <= cmp.groups[0].items[1].perBase, "sorted ascending");

  // skipped rows counted
  var mixed = [
    { product: "Flour", packSize: 25, unit: "kg", price: 18.4, line: 1 },
    { product: "Oil", packSize: 5, unit: "L", price: 42, line: 2 }
  ];
  var cmp2 = L.compare(mixed, "kg", null);
  eq(cmp2.skipped.length, 1, "one skipped row");
  eq(cmp2.groups.length, 1, "one group after skip");

  // CSV output
  var csv = L.toCsv(cmp, "EUR");
  var csvLines = csv.split("\n");
  eq(csvLines[0], "product,pack_size,unit,price,effective_price,per_base,rank,cheapest", "csv header");
  eq(csvLines.length, 4, "csv header + 3 rows");
  ok(csvLines[1].indexOf("yes") !== -1, "cheapest marked yes in csv");

  // CSV escaping
  var esc = L.toCsv({ groups: [{ product: "A,B", items: [{ product: "A,B", packSize: 1, unit: "kg", price: 1, effectivePrice: 1, perBase: 1, rank: 1, cheapest: true }] }] }, "");
  ok(esc.indexOf('"A,B"') !== -1, "csv escapes commas");

  // baseSpec
  eq(L.baseSpec("kg").dimension, "mass", "kg base dimension");
  eq(L.baseSpec("100sheets").perBase, 100, "100sheets perBase");
  eq(L.baseSpec("nope"), null, "unknown base null");

  console.log("ok - " + checks + " checks passed");
} catch (err) {
  console.error("not ok - " + (err && err.message ? err.message : err));
  process.exit(1);
}
