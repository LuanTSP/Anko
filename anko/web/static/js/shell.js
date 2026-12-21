// Página única estilo VS Code: barra de atividades, painéis redimensionáveis/recolhíveis,
// explorador sincronizado com a nota aberta, tópicos com destaque da seção atual e
// gavetas no celular. Depende de htmx (navegação) e de window.AnkoGrafo (grafo.js).
(function () {
  "use strict";

  var MOBILE = window.matchMedia("(max-width: 899px)");
  var shell = null;
  var pendingHash = "";
  var spyLinks = null;
  var spyHeads = [];
  var spyFrame = 0;

  // ------------------------------------------------------------------ estado
  function get(key, dflt) {
    try { var v = window.localStorage.getItem("anko:" + key); return v === null ? dflt : v; } catch (e) { return dflt; }
  }
  function set(key, value) {
    try { window.localStorage.setItem("anko:" + key, value); } catch (e) { /* sem armazenamento */ }
  }

  function applyLayout() {
    shell.style.setProperty("--w-esq", get("w-esq", "260") + "px");
    shell.style.setProperty("--w-dir", get("w-dir", "240") + "px");
    document.body.classList.toggle("sem-esq", get("esq-oculto", "0") === "1");
    document.body.classList.toggle("sem-dir", get("dir-oculto", "0") === "1");
  }

  function toggleRecolher(lado) {
    set(lado + "-oculto", get(lado + "-oculto", "0") === "1" ? "0" : "1");
    applyLayout();
  }

  function toggleGaveta(lado) {
    var cls = "gaveta-" + lado;
    var abrir = !document.body.classList.contains(cls);
    fecharGavetas();
    if (abrir) document.body.classList.add(cls);
  }

  function fecharGavetas() {
    document.body.classList.remove("gaveta-esq", "gaveta-dir");
  }

  function conteudo() {
    return document.querySelector("#centro .centro-conteudo");
  }

  function modoAtual() {
    var c = conteudo();
    return c ? c.dataset.modo : "inicio";
  }

  // ------------------------------------------------------------------ navegação
  function navegar(url) {
    window.htmx.ajax("GET", url, { target: "#centro", swap: "innerHTML scroll:#centro:top" });
  }

  function filtrarTag(tag) {
    var input = document.getElementById("filtro");
    if (!input) return;
    input.value = "#" + tag;
    if (MOBILE.matches) toggleGaveta("esq");
    else if (document.body.classList.contains("sem-esq")) toggleRecolher("esq");
    window.htmx.trigger(input, "search");
    input.focus();
  }

  // ------------------------------------------------------------------ sincronização
  function syncExplorador() {
    var c = conteudo();
    var path = c && c.dataset.path;
    var ativo = null;
    document.querySelectorAll("#arvore .arvore-item").forEach(function (a) {
      var on = !!path && a.dataset.path === path;
      a.classList.toggle("ativo", on);
      if (on && !ativo) ativo = a;
    });
    restaurarPastas();
    if (ativo) {
      var d = ativo.closest("details");
      while (d) { d.open = true; d = d.parentElement && d.parentElement.closest("details"); }
      ativo.scrollIntoView({ block: "nearest" });
    }
  }

  function sync() {
    var modo = modoAtual();
    var atividade = modo === "grafo" ? "grafo" : "nota";
    document.querySelectorAll(".atividade[data-atividade]").forEach(function (b) {
      b.classList.toggle("ativo", b.dataset.atividade === atividade);
      b.setAttribute("aria-pressed", b.dataset.atividade === atividade ? "true" : "false");
    });
    var c = conteudo();
    if (c && c.dataset.path) set("ultima", window.location.pathname);
    syncExplorador();
    if (MOBILE.matches) fecharGavetas();
    if (pendingHash) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search + pendingHash);
      pendingHash = "";
    }
    prepararTopicos();
    irParaHash();
    if (modo === "grafo" && window.AnkoGrafo) window.AnkoGrafo.init();
  }

  function irParaHash() {
    if (!window.location.hash) return;
    var id = decodeURIComponent(window.location.hash.slice(1));
    var alvo = document.getElementById(id);
    if (alvo && document.getElementById("centro").contains(alvo)) alvo.scrollIntoView();
  }

  // ------------------------------------------------------------------ pastas do explorador
  function pastasFechadas() {
    try { return JSON.parse(get("pastas-fechadas", "[]")); } catch (e) { return []; }
  }

  function restaurarPastas() {
    var fechadas = pastasFechadas();
    document.querySelectorAll("#arvore details[data-pasta]").forEach(function (d) {
      if (fechadas.indexOf(d.dataset.pasta) !== -1 && !d.querySelector(".arvore-item.ativo")) d.open = false;
    });
  }

  document.addEventListener("toggle", function (evt) {
    var d = evt.target;
    if (!d.matches || !d.matches("#arvore details[data-pasta]")) return;
    var fechadas = pastasFechadas().filter(function (p) { return p !== d.dataset.pasta; });
    if (!d.open) fechadas.push(d.dataset.pasta);
    set("pastas-fechadas", JSON.stringify(fechadas));
  }, true);

  // ------------------------------------------------------------------ tópicos (scroll-spy)
  function prepararTopicos() {
    spyLinks = {};
    document.querySelectorAll("#direita .topicos a[data-alvo]").forEach(function (a) { spyLinks[a.dataset.alvo] = a; });
    spyHeads = Array.prototype.slice.call(
      document.querySelectorAll("#centro .markdown :is(h1,h2,h3,h4,h5,h6)[id]")
    ).filter(function (h) { return spyLinks[h.id]; });
    atualizarTopico();
  }

  function atualizarTopico() {
    spyFrame = 0;
    if (!spyHeads.length) return;
    var centro = document.getElementById("centro");
    var limite = centro.getBoundingClientRect().top + 96;
    var atual = spyHeads[0];
    for (var i = 0; i < spyHeads.length; i++) {
      if (spyHeads[i].getBoundingClientRect().top <= limite) atual = spyHeads[i]; else break;
    }
    Object.keys(spyLinks).forEach(function (id) {
      var on = id === atual.id;
      if (spyLinks[id].classList.contains("ativo") !== on) {
        spyLinks[id].classList.toggle("ativo", on);
        if (on) spyLinks[id].scrollIntoView({ block: "nearest" });
      }
    });
  }

  // ------------------------------------------------------------------ redimensionar
  function iniciarDivisorias() {
    document.querySelectorAll(".divisoria[data-lado]").forEach(function (div) {
      div.addEventListener("pointerdown", function (evt) {
        if (MOBILE.matches) return;
        evt.preventDefault();
        var lado = div.dataset.lado;
        var barra = document.querySelector(".atividades").getBoundingClientRect().width;
        div.setPointerCapture(evt.pointerId);
        document.body.classList.add("redimensionando");
        function mover(e) {
          var w = lado === "esq" ? e.clientX - barra : window.innerWidth - e.clientX;
          w = Math.max(160, Math.min(640, Math.round(w)));
          shell.style.setProperty("--w-" + lado, w + "px");
          set("w-" + lado, String(w));
        }
        function soltar() {
          div.removeEventListener("pointermove", mover);
          div.removeEventListener("pointerup", soltar);
          document.body.classList.remove("redimensionando");
        }
        div.addEventListener("pointermove", mover);
        div.addEventListener("pointerup", soltar);
      });
      div.addEventListener("dblclick", function () { toggleRecolher(div.dataset.lado); });
    });
  }

  // ------------------------------------------------------------------ eventos
  document.addEventListener("click", function (evt) {
    var atv = evt.target.closest(".atividade[data-atividade]");
    if (atv) {
      evt.preventDefault();
      var alvo = atv.dataset.atividade;
      var atual = modoAtual() === "grafo" ? "grafo" : "nota";
      if (alvo === atual) {
        if (MOBILE.matches) toggleGaveta("esq"); else toggleRecolher("esq");
        return;
      }
      navegar(alvo === "grafo" ? "/grafo" : get("ultima", "/"));
      return;
    }
    var gav = evt.target.closest("[data-gaveta]");
    if (gav) {
      if (MOBILE.matches) toggleGaveta(gav.dataset.gaveta); else toggleRecolher(gav.dataset.gaveta);
      return;
    }
    var rec = evt.target.closest("[data-recolher]");
    if (rec) {
      if (MOBILE.matches) fecharGavetas(); else toggleRecolher(rec.dataset.recolher);
      return;
    }
    if (evt.target.closest("[data-fechar-gavetas]")) { fecharGavetas(); return; }
    var tag = evt.target.closest("a.tag[data-tag]");
    if (tag && document.getElementById("filtro") && !evt.ctrlKey && !evt.metaKey) {
      evt.preventDefault();
      filtrarTag(tag.dataset.tag);
      return;
    }
    var topico = evt.target.closest("#direita .topicos a[data-alvo]");
    if (topico && MOBILE.matches) fecharGavetas();
  }, true);

  document.addEventListener("submit", function (evt) {
    if (evt.target.id === "explorador-busca") evt.preventDefault();
  });

  document.addEventListener("keydown", function (evt) {
    if (evt.key === "Escape") fecharGavetas();
  });

  document.addEventListener("htmx:beforeRequest", function (evt) {
    var cfg = evt.detail.requestConfig;
    if (!cfg || !cfg.target || cfg.target.id !== "centro") return;
    var path = cfg.path || "";
    var i = path.indexOf("#");
    pendingHash = i === -1 ? "" : path.slice(i);
  });

  document.addEventListener("htmx:beforeSwap", function (evt) {
    if (evt.detail.target && evt.detail.target.id === "centro" && window.AnkoGrafo) window.AnkoGrafo.destroy();
  });

  document.addEventListener("htmx:afterSettle", function (evt) {
    var t = evt.detail.target;
    if (!t) return;
    if (t.id === "centro") sync();
    else if (t.id === "arvore") syncExplorador();
  });

  document.addEventListener("DOMContentLoaded", function () {
    shell = document.getElementById("shell");
    if (!shell) return;
    applyLayout();
    iniciarDivisorias();
    document.getElementById("centro").addEventListener("scroll", function () {
      if (!spyFrame) spyFrame = window.requestAnimationFrame(atualizarTopico);
    }, { passive: true });
    MOBILE.addEventListener("change", fecharGavetas);
    sync();
  });
})();
