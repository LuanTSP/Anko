// Grafo interativo (force-graph) no centro da página única.
// Setas: pai -> filho. Cores: as 3 maiores ilhas têm cor própria; as demais, cinza ("outras").
// Os controles ficam no painel direito (#direita). API: window.AnkoGrafo.init() / .destroy().
(function () {
  "use strict";

  // Paleta categórica da paleta GNOME, validada (validate_palette.js da skill dataviz) sobre
  // --view-bg claro (#fff) e escuro (#1d1d20). Sem laranja nem vermelho: são destaque e erro.
  var PALETA = {
    claro: ["#1c71d8", "#26a269", "#9141ac"],   // blue_4, green_5, purple_3
    escuro: ["#62a0ea", "#26a269", "#c061cb"],  // blue_2, green_5, purple_2
  };
  var OUTRAS = { claro: "#9a9996", escuro: "#77767b" };  // light_5 / dark_1
  var MAX_CORES = 3;

  var graph = null;
  var elAtual = null;
  var observer = null;
  var highlight = new Set();
  var fitPending = true;

  function tema() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
  }

  function corIlha(group) {
    var t = tema();
    return group < MAX_CORES ? PALETA[t][group] : OUTRAS[t];
  }

  function destroy() {
    if (observer) { observer.disconnect(); observer = null; }
    if (graph) {
      try { graph.pauseAnimation(); if (graph._destructor) graph._destructor(); } catch (e) { /* ignora */ }
    }
    graph = null;
    elAtual = null;
    highlight.clear();
  }

  function init() {
    var el = document.getElementById("grafo");
    if (!el || !window.ForceGraph) return;
    if (graph && elAtual === el) return;
    destroy();
    elAtual = el;

    var orfas = document.getElementById("grafo-orfas");
    var busca = document.getElementById("grafo-busca");
    var info = document.getElementById("grafo-info");
    var lista = document.getElementById("grafo-ilhas");
    var styles = getComputedStyle(document.documentElement);
    var textColor = styles.getPropertyValue("--grafo-texto").trim() || "#333";
    var linkColor = styles.getPropertyValue("--grafo-link").trim() || "#999";
    var accent = styles.getPropertyValue("--accent-bg").trim() || "#e95420";
    var fonte = styles.getPropertyValue("--fonte").trim() || "system-ui, sans-serif";
    fitPending = true;

    graph = window.ForceGraph()(el)
      .backgroundColor("rgba(0,0,0,0)")
      .nodeId("id")
      .nodeLabel(function (n) { return n.title + (n.tags.length ? "  #" + n.tags.join(" #") : ""); })
      .nodeColor(function (n) { return corIlha(n.group); })
      .nodeVal(function (n) { return 1 + (n.deg || 0); })
      .linkColor(function () { return linkColor; })
      .linkDirectionalArrowLength(4)
      .linkDirectionalArrowRelPos(1)
      .cooldownTime(4000)
      .onNodeClick(function (n) {
        var url = "/nota/" + encodeURIComponent(n.slug);
        if (window.AnkoAbas) window.AnkoAbas.abrir(url, n.title, "nota");  // o grafo fica na aba dele
        else window.htmx.ajax("GET", url, { target: "#centro", swap: "innerHTML scroll:#centro:top" });
      })
      .onEngineStop(function () {
        if (fitPending && !highlight.size) graph.zoomToFit(400, 60);
        fitPending = false;
      })
      .nodeCanvasObjectMode(function () { return "after"; })
      .nodeCanvasObject(function (n, ctx, scale) {
        var hit = highlight.has(n.id);
        var r = Math.sqrt(1 + (n.deg || 0)) * 4;
        if (hit) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + 4, 0, 2 * Math.PI);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 2 / scale;
          ctx.stroke();
        }
        if (scale < 1.6 && !hit) return;
        ctx.font = 12 / scale + "px " + fonte;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = textColor;
        ctx.fillText(n.title, n.x, n.y + r / 2 + 4);
      });

    function resize() {
      if (graph && el.clientWidth) graph.width(el.clientWidth).height(el.clientHeight);
    }
    if (window.ResizeObserver) {
      observer = new ResizeObserver(resize);
      observer.observe(el);
    }

    function legenda(nodes) {
      if (!lista) return;
      var grupos = new Map();
      nodes.forEach(function (n) {
        var g = grupos.get(n.group) || { group: n.group, total: 0, exemplo: n };
        g.total += 1;
        if ((n.deg || 0) > (g.exemplo.deg || 0)) g.exemplo = n;
        grupos.set(n.group, g);
      });
      var ordenados = Array.from(grupos.values()).sort(function (a, b) { return a.group - b.group; });
      var principais = ordenados.filter(function (g) { return g.group < MAX_CORES; });
      var outras = ordenados.filter(function (g) { return g.group >= MAX_CORES; });
      lista.innerHTML = "";
      function item(cor, texto, sub, alvo) {
        var li = document.createElement("li");
        var b = document.createElement("button");
        b.type = "button";
        b.className = "ilha";
        var dot = document.createElement("span");
        dot.className = "ilha-cor";
        dot.style.background = cor;
        var t = document.createElement("span");
        t.className = "ilha-texto";
        t.textContent = texto;
        var s = document.createElement("small");
        s.textContent = sub;
        b.append(dot, t, s);
        b.addEventListener("click", function () {
          if (graph) graph.zoomToFit(500, 60, alvo);
        });
        li.appendChild(b);
        lista.appendChild(li);
      }
      principais.forEach(function (g) {
        item(corIlha(g.group), g.exemplo.title, g.total + (g.total === 1 ? " nota" : " notas"),
          function (n) { return n.group === g.group; });
      });
      if (outras.length) {
        var total = outras.reduce(function (s, g) { return s + g.total; }, 0);
        item(OUTRAS[tema()], "Outras ilhas", outras.length + " ilhas · " + total + " notas",
          function (n) { return n.group >= MAX_CORES; });
      }
    }

    function load() {
      var params = new URLSearchParams();
      if (filtro) params.set("q", filtro);
      params.set("orfas", !orfas || orfas.checked ? "1" : "0");
      fetch("/api/grafo?" + params.toString(), { credentials: "same-origin" })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (!graph || elAtual !== el) return;
          var deg = {};
          data.links.forEach(function (l) {
            deg[l.source] = (deg[l.source] || 0) + 1;
            deg[l.target] = (deg[l.target] || 0) + 1;
          });
          data.nodes.forEach(function (n) { n.deg = deg[n.id] || 0; });
          var grupos = new Set(data.nodes.map(function (n) { return n.group; }));
          if (info) info.textContent = data.nodes.length + " notas · " + data.links.length + " links · " + grupos.size + " ilhas";
          fitPending = true;
          graph.graphData(data);
          resize();
          legenda(data.nodes);
          applySearch();
          setTimeout(function () { if (graph && fitPending && !highlight.size) graph.zoomToFit(400, 60); }, 1200);
        });
    }

    // A busca usa a sintaxe do app: #tag e @categoria vão ao servidor (filtram), o texto destaca.
    function partes() {
      var f = [], t = [];
      ((busca && busca.value) || "").split(/\s+/).forEach(function (w) {
        if (!w) return;
        if ((w.charAt(0) === "#" || w.charAt(0) === "@") && w.length > 1) f.push(w); else t.push(w);
      });
      return { filtro: f.join(" "), texto: t.join(" ") };
    }
    var filtro = partes().filtro;
    var espera = null;

    function applySearch() {
      var q = partes().texto.trim().toLowerCase();
      highlight.clear();
      if (!q || !graph) return;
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

    if (orfas) orfas.addEventListener("change", load);
    if (busca) busca.addEventListener("input", function () {
      var novo = partes().filtro;
      if (novo === filtro) { applySearch(); return; }
      clearTimeout(espera);
      espera = setTimeout(function () {
        filtro = novo;
        var url = new URL(window.location.href);
        url.searchParams.delete("tag");
        if (busca.value.trim()) url.searchParams.set("q", busca.value.trim()); else url.searchParams.delete("q");
        window.history.replaceState(window.history.state, "", url);
        load();
      }, 300);
    });
    var form = document.getElementById("grafo-filtros");
    if (form) form.addEventListener("submit", function (e) { e.preventDefault(); });
    load();
  }

  window.AnkoGrafo = { init: init, destroy: destroy };
})();
