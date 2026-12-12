"use strict";

var assert = require("assert");
var L = require("../assets/logic.js");

var checks = 0;
function ok(cond, msg) {
  checks++;
  assert.ok(cond, msg);
}
function eq(actual, expected, msg) {
  checks++;
  assert.strictEqual(actual, expected, msg);
}
function close(actual, expected, tol, msg) {
  checks++;
  assert.ok(Math.abs(actual - expected) <= tol, msg + " (got " + actual + ", expected ~" + expected + ")");
}

try {
  // parseNumber
  eq(L.parseNumber("18.40"), 18.4, "parseNumber plain decimal");
  eq(L.parseNumber("$1,234.50"), 1234.5, "parseNumber currency + thousands");
  eq(L.parseNumber("1,5"), 1.5, "parseNumber comma decimal");
  ok(isNaN(L.parseNumber("abc")), "parseNumber rejects text");
  ok(isNaN(L.parseNumber("")), "parseNumber rejects empty");

  // parseQuoteText: header skip + valid rows
  var text = [
    "Product,Pack size,Unit,Price",
    "Flour,25,kg,18.40",
    "Sugar,1000,g,1.95",
    "Bad row only three,kg,1"
  ].join("\n");
  var parsed = L.parseQuoteText(text);
  eq(parsed.rows.length, 2, "parseQuoteText keeps 2 valid rows");
  eq(parsed.errors.length, 1, "parseQuoteText reports 1 error");
  eq(parsed.rows[0].product, "Flour", "first product parsed");
  eq(parsed.rows[0].unit, "kg", "unit normalized to lowercase");
  close(parsed.rows[1].packSize, 1000, 1e-9, "pack size parsed");

  // tab-separated input
  var tabbed = L.parseQuoteText("Paper\t500\tsheets\t4.20");
  eq(tabbed.rows.length, 1, "tab-separated row parsed");
  eq(tabbed.rows[0].unit, "sheets", "tab-separated unit parsed");

  // normalizeRow: mass to per kg
  var r1 = L.normalizeRow({ product: "Flour", packSize: 1000, unit: "g", price: 2 }, "kg", 1);
  ok(r1.ok, "normalizeRow g->kg ok");
  close(r1.value, 2, 1e-9, "1000 g for 2 => 2 per kg");

  var r2 = L.normalizeRow({ product: "Flour", packSize: 25, unit: "kg", price: 18.4 }, "kg", 1);
  close(r2.value, 0.736, 1e-9, "25 kg for 18.40 => 0.736 per kg");

  // rate multiplier
  var r3 = L.normalizeRow({ product: "Flour", packSize: 25, unit: "kg", price: 18.4 }, "kg", 2);
  close(r3.value, 1.472, 1e-9, "rate doubles normalized price");

  // volume to per liter
  var r4 = L.normalizeRow({ product: "Oil", packSize: 750, unit: "ml", price: 7.1 }, "l", 1);
  close(r4.value, 7.1 / 0.75, 1e-9, "750 ml for 7.10 => per liter");

  // count to per 100 sheets
  var r5 = L.normalizeRow({ product: "Paper", packSize: 500, unit: "sheets", price: 4.2 }, "100sheets", 1);
  close(r5.value, 0.84, 1e-9, "500 sheets for 4.20 => 0.84 per 100 sheets");

  // dimension mismatch
  var r6 = L.normalizeRow({ product: "Flour", packSize: 1, unit: "l", price: 1 }, "kg", 1);
  ok(!r6.ok, "volume unit rejected for mass base");

  // buildComparison ranking + cheapest flag
  var rows = [
    { product: "Flour", packSize: 25, unit: "kg", price: 18.4 },
    { product: "Flour", packSize: 1000, unit: "g", price: 0.95 },
    { product: "Sugar", packSize: 5, unit: "kg", price: 9.1 },
    { product: "Sugar", packSize: 1000, unit: "g", price: 1.95 }
  ];
  var comp = L.buildComparison(rows, "kg", 1);
  eq(comp.groups.length, 2, "two product groups");
  var flour = comp.groups[0];
  eq(flour.items.length, 2, "flour has two items");
  ok(flour.items[0].cheapest, "first flour item flagged cheapest");
  ok(!flour.items[1].cheapest, "second flour item not cheapest");
  eq(flour.items[0].rank, 1, "cheapest rank is 1");
  eq(flour.items[1].rank, 2, "second rank is 2");
  ok(flour.items[0].normalized <= flour.items[1].normalized, "items sorted ascending");
  close(flour.items[1].savingsVsCheapest, flour.items[1].normalized - flour.items[0].normalized, 1e-12, "savings computed");

  // skipped rows recorded
  var mixed = L.buildComparison([
    { product: "Flour", packSize: 1, unit: "kg", price: 1 },
    { product: "Flour", packSize: 1, unit: "l", price: 1 }
  ], "kg", 1);
  eq(mixed.skipped.length, 1, "mismatched row skipped");
  eq(mixed.groups[0].items.length, 1, "only valid row kept");

  // toCSV
  var csv = L.toCSV(comp, "EUR");
  ok(csv.indexOf("Product") === 0, "CSV starts with header");
  ok(csv.indexOf("cheapest") === -1, "CSV uses yes/no not word cheapest");
  ok(csv.indexOf("yes") !== -1, "CSV marks cheapest with yes");
  var csvLines = csv.split("\n");
  eq(csvLines.length, 5, "CSV has header + 4 rows");

  // formatNumber
  eq(L.formatNumber(1.23456, 2), "1.23", "formatNumber rounds");
  eq(L.formatNumber(NaN), "—", "formatNumber handles NaN");

  // baseUnitLabel
  eq(L.baseUnitLabel("kg"), "per kg", "label kg");
  eq(L.baseUnitLabel("100sheets"), "per 100 sheets", "label 100sheets");

  console.log("ok - " + checks + " checks passed");
} catch (err) {
  console.error("FAIL - " + (err && err.message ? err.message : err));
  process.exit(1);
}
