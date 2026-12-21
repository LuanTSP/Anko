// Grafo interativo (force-graph). Setas: pai -> filho. Cores: ilhas.
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    var el = document.getElementById("grafo");
    if (!el || !window.ForceGraph) return;
    var tagSel = document.getElementById("grafo-tag");
    var orfas = document.getElementById("grafo-orfas");
    var busca = document.getElementById("grafo-busca");
    var info = document.getElementById("grafo-info");
    var styles = getComputedStyle(document.documentElement);
    var textColor = styles.getPropertyValue("--texto").trim() || "#222";
    var linkColor = styles.getPropertyValue("--linha").trim() || "#999";
    var highlight = new Set();
    var fitPending = true;

    var graph = window.ForceGraph()(el)
      .backgroundColor("rgba(0,0,0,0)")
      .nodeId("id")
      .nodeLabel(function (n) { return n.title + (n.tags.length ? "  #" + n.tags.join(" #") : ""); })
      .nodeAutoColorBy("group")
      .nodeVal(function (n) { return 1 + (n.deg || 0); })
      .linkColor(function () { return linkColor; })
      .linkDirectionalArrowLength(4)
      .linkDirectionalArrowRelPos(1)
      .onNodeClick(function (n) { window.location.href = "/nota/" + encodeURIComponent(n.slug); })
      .cooldownTime(4000)
      .onEngineStop(function () {
        if (fitPending && !highlight.size) graph.zoomToFit(400, 60);
        fitPending = false;
      })
      .nodeCanvasObjectMode(function () { return "after"; })
      .nodeCanvasObject(function (n, ctx, scale) {
        var hit = highlight.has(n.id);
        if (hit) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, 4 + Math.sqrt(1 + (n.deg || 0)) * 4, 0, 2 * Math.PI);
          ctx.strokeStyle = "#e5484d";
          ctx.lineWidth = 2 / scale;
          ctx.stroke();
        }
        if (scale < 1.6 && !hit) return;
        var size = 12 / scale;
        ctx.font = size + "px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = textColor;
        ctx.fillText(n.title, n.x, n.y + 4 + Math.sqrt(1 + (n.deg || 0)) * 2);
      });

    function resize() {
      graph.width(el.clientWidth).height(el.clientHeight);
    }
    window.addEventListener("resize", resize);

    function load() {
      var params = new URLSearchParams();
      if (tagSel.value) params.set("tag", tagSel.value);
      params.set("orfas", orfas.checked ? "1" : "0");
      fetch("/api/grafo?" + params.toString(), { credentials: "same-origin" })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          var deg = {};
          data.links.forEach(function (l) {
            deg[l.source] = (deg[l.source] || 0) + 1;
            deg[l.target] = (deg[l.target] || 0) + 1;
          });
          data.nodes.forEach(function (n) { n.deg = deg[n.id] || 0; });
          var groups = new Set(data.nodes.map(function (n) { return n.group; }));
          info.textContent = data.nodes.length + " notas · " + data.links.length + " links · " + groups.size + " ilhas";
          fitPending = true;
          graph.graphData(data);
          resize();
          applySearch();
          setTimeout(function () { if (fitPending && !highlight.size) graph.zoomToFit(400, 60); }, 1200);
        });
    }

    function applySearch() {
      var q = (busca.value || "").trim().toLowerCase();
      highlight.clear();
      if (!q) return;
      var first = null;
      graph.graphData().nodes.forEach(function (n) {
        if (n.title.toLowerCase().indexOf(q) !== -1) {
          highlight.add(n.id);
          if (!first) first = n;
        }
      });
      if (first && first.x !== undefined) {
        graph.centerAt(first.x, first.y, 600);
        graph.zoom(3, 600);
      }
    }

    tagSel.addEventListener("change", function () {
      var url = new URL(window.location.href);
      if (tagSel.value) url.searchParams.set("tag", tagSel.value); else url.searchParams.delete("tag");
      window.history.replaceState(null, "", url);
      load();
    });
    orfas.addEventListener("change", load);
    busca.addEventListener("input", applySearch);
    load();
  });
})();
