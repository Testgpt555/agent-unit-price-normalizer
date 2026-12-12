(function () {
  "use strict";

  var L = window.QuoteLogic;
  var $ = function (id) { return document.getElementById(id); };

  var input = $("input");
  var baseUnit = $("baseUnit");
  var rate = $("rate");
  var currency = $("currency");
  var status = $("status");
  var tbody = $("tbody");
  var exportBtn = $("export");
  var copyBtn = $("copy");
  var dropzone = $("dropzone");
  var fileInput = $("file");

  var lastComparison = null;
  var lastCSV = "";

  var SAMPLE = [
    "Product,Pack size,Unit,Price",
    "Flour,25,kg,18.40",
    "Flour,1000,g,0.95",
    "Flour,10,lb,7.20",
    "Sugar,1000,g,1.95",
    "Sugar,5,kg,9.10",
    "Olive oil,5,l,42.00",
    "Olive oil,750,ml,7.10",
    "Olive oil,1,gal,38.50",
    "Copy paper,500,sheets,4.20",
    "Copy paper,2500,sheets,19.90",
    "Copy paper,1,pack,3.10"
  ].join("\n");

  function setStatus(msg, kind) {
    status.textContent = msg || "";
    status.className = "status" + (kind ? " " + kind : "");
  }

  function render() {
    var parsed = L.parseQuoteText(input.value);
    var rateVal = L.parseNumber(rate.value);
    if (!isFinite(rateVal) || rateVal <= 0) rateVal = 1;
    var comparison = L.buildComparison(parsed.rows, baseUnit.value, rateVal);
    lastComparison = comparison;

    tbody.innerHTML = "";
    var label = L.baseUnitLabel(comparison.baseUnit);
    var cur = currency.value.trim();

    comparison.groups.forEach(function (g) {
      g.items.forEach(function (it) {
        var tr = document.createElement("tr");
        if (it.cheapest) tr.className = "cheapest";

        var tdProduct = document.createElement("td");
        tdProduct.textContent = it.product;
        tr.appendChild(tdProduct);

        var tdOrig = document.createElement("td");
        tdOrig.className = "num";
        tdOrig.textContent = it.packSize + " " + it.unit + " @ " + it.price + (cur ? " " + cur : "");
        tr.appendChild(tdOrig);

        var tdNorm = document.createElement("td");
        tdNorm.className = "num";
        tdNorm.textContent = L.formatNumber(it.normalized, 4) + " " + label + (cur ? " (" + cur + ")" : "");
        tr.appendChild(tdNorm);

        var tdRank = document.createElement("td");
        tdRank.className = "num";
        tdRank.textContent = String(it.rank);
        tr.appendChild(tdRank);

        var tdFlag = document.createElement("td");
        tdFlag.className = "flag" + (it.cheapest ? "" : " none");
        tdFlag.textContent = it.cheapest ? "cheapest" : "+" + L.formatNumber(it.savingsVsCheapest, 4);
        tr.appendChild(tdFlag);

        tbody.appendChild(tr);
      });
    });

    var hasRows = comparison.groups.length > 0;
    exportBtn.disabled = !hasRows;
    copyBtn.disabled = !hasRows;
    lastCSV = hasRows ? L.toCSV(comparison, cur) : "";

    var parts = [];
    if (hasRows) {
      var total = comparison.groups.reduce(function (n, g) { return n + g.items.length; }, 0);
      parts.push(total + " row(s) across " + comparison.groups.length + " product(s).");
    } else {
      parts.push("No valid rows yet.");
    }
    if (parsed.errors.length) parts.push(parsed.errors.length + " parse error(s).");
    if (comparison.skipped.length) parts.push(comparison.skipped.length + " row(s) skipped (unit mismatch).");
    setStatus(parts.join(" "), parsed.errors.length || comparison.skipped.length ? "err" : (hasRows ? "ok" : ""));
  }

  function downloadCSV() {
    if (!lastCSV) return;
    var blob = new Blob([lastCSV], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "quote-comparison.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function copyCSV() {
    if (!lastCSV) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(lastCSV).then(function () {
        setStatus("CSV copied to clipboard.", "ok");
      }, function () {
        setStatus("Clipboard blocked by browser.", "err");
      });
    } else {
      setStatus("Clipboard not available in this browser.", "err");
    }
  }

  function readFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      input.value = String(reader.result || "");
      render();
    };
    reader.onerror = function () { setStatus("Could not read file.", "err"); };
    reader.readAsText(file);
  }

  input.addEventListener("input", render);
  baseUnit.addEventListener("change", render);
  rate.addEventListener("input", render);
  currency.addEventListener("input", render);
  exportBtn.addEventListener("click", downloadCSV);
  copyBtn.addEventListener("click", copyCSV);

  $("sample").addEventListener("click", function () {
    input.value = SAMPLE;
    render();
  });
  $("clear").addEventListener("click", function () {
    input.value = "";
    render();
  });

  dropzone.addEventListener("click", function () { fileInput.click(); });
  fileInput.addEventListener("change", function () {
    readFile(fileInput.files && fileInput.files[0]);
    fileInput.value = "";
  });

  ["dragenter", "dragover"].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) {
      e.preventDefault();
      dropzone.classList.add("over");
    });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) {
      e.preventDefault();
      dropzone.classList.remove("over");
    });
  });
  dropzone.addEventListener("drop", function (e) {
    var dt = e.dataTransfer;
    if (dt && dt.files && dt.files.length) readFile(dt.files[0]);
  });

  render();
})();
