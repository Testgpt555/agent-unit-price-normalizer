(function () {
  "use strict";

  var L = window.QuoteLogic;
  var input = document.getElementById("input");
  var baseUnit = document.getElementById("baseUnit");
  var rateEl = document.getElementById("rate");
  var currencyLabelEl = document.getElementById("currencyLabel");
  var statusEl = document.getElementById("status");
  var tbody = document.querySelector("#results tbody");
  var dropzone = document.getElementById("dropzone");
  var exportBtn = document.getElementById("exportCsv");
  var lastResult = null;

  var SAMPLE = [
    "product,pack size,unit,price",
    "Flour,25,kg,18.40",
    "Flour,1000,g,0.95",
    "Flour,50,lb,30.00",
    "Olive oil,5,L,42.00",
    "Olive oil,750,ml,6.10",
    "Olive oil,1,gal,33.00",
    "Copy paper,500,sheets,3.20",
    "Copy paper,2500,sheets,14.50",
    "Copy paper,1,pack,0.90"
  ].join("\n");

  function readRate() {
    var raw = rateEl.value.trim();
    if (raw === "") return null;
    var n = Number(raw);
    return isFinite(n) && n > 0 ? n : null;
  }

  function setStatus(msg, kind) {
    statusEl.textContent = msg || "";
    statusEl.className = "status" + (kind ? " " + kind : "");
  }

  function render() {
    var parsed = L.parseTable(input.value);
    var rate = readRate();
    var label = currencyLabelEl.value.trim();
    var result = L.compare(parsed.rows, baseUnit.value, rate);
    lastResult = { result: result, label: label };

    tbody.innerHTML = "";
    var totalRows = 0;
    for (var g = 0; g < result.groups.length; g++) {
      var group = result.groups[g];
      for (var i = 0; i < group.items.length; i++) {
        var it = group.items[i];
        totalRows++;
        var tr = document.createElement("tr");
        if (it.cheapest) tr.className = "cheapest";
        tr.appendChild(cell(it.product));
        tr.appendChild(cell(it.packSize + " " + it.unit));
        tr.appendChild(cell(L.formatMoney(it.perBase, label) + " " + result.baseLabel, "num"));
        tr.appendChild(cell(String(it.rank), "num"));
        tr.appendChild(cell(it.cheapest ? "cheapest" : "", "flag"));
        tbody.appendChild(tr);
      }
    }

    var msgs = [];
    if (totalRows === 0) {
      msgs.push("No comparable rows. Check units match the base unit.");
    } else {
      msgs.push(totalRows + " quote(s) ranked across " + result.groups.length + " product(s).");
    }
    if (result.skipped.length) {
      msgs.push(result.skipped.length + " row(s) skipped (unit does not match base unit).");
    }
    if (parsed.errors.length) {
      msgs.push(parsed.errors.length + " parse issue(s): " + parsed.errors.slice(0, 3).join("; "));
    }
    setStatus(msgs.join(" "), parsed.errors.length ? "error" : (totalRows ? "ok" : ""));
    exportBtn.disabled = totalRows === 0;
  }

  function cell(text, cls) {
    var td = document.createElement("td");
    td.textContent = text;
    if (cls) td.className = cls;
    return td;
  }

  function downloadCsv() {
    if (!lastResult) return;
    var csv = L.toCsv(lastResult.result, lastResult.label);
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "quote-comparison.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function loadFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      input.value = String(reader.result || "");
      render();
    };
    reader.onerror = function () { setStatus("Could not read file.", "error"); };
    reader.readAsText(file);
  }

  input.addEventListener("input", render);
  baseUnit.addEventListener("change", render);
  rateEl.addEventListener("input", render);
  currencyLabelEl.addEventListener("input", render);
  exportBtn.addEventListener("click", downloadCsv);

  document.getElementById("loadSample").addEventListener("click", function () {
    input.value = SAMPLE;
    render();
  });
  document.getElementById("clear").addEventListener("click", function () {
    input.value = "";
    render();
  });

  dropzone.addEventListener("dragover", function (e) {
    e.preventDefault();
    dropzone.classList.add("over");
  });
  dropzone.addEventListener("dragleave", function () {
    dropzone.classList.remove("over");
  });
  dropzone.addEventListener("drop", function (e) {
    e.preventDefault();
    dropzone.classList.remove("over");
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      loadFile(e.dataTransfer.files[0]);
    }
  });

  render();
})();
