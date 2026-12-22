// Página única estilo VS Code: barra de atividades, abas no centro, painéis
// redimensionáveis/recolhíveis, explorador sincronizado com a nota aberta, tópicos com
// destaque da seção atual e gavetas no celular.
// Depende de htmx (navegação) e de window.AnkoGrafo (grafo.js).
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

  function centro() {
    return document.getElementById("centro");
  }

  function conteudo() {
    return document.querySelector("#centro .centro-conteudo");
  }

  function modoAtual() {
    var c = conteudo();
    return c ? c.dataset.modo : "inicio";
  }

  // ------------------------------------------------------------------ navegação
  // O htmx tenta querySelector("#ancora") depois da troca e falha com âncoras como
  // "#s%C3%A9rie"; por isso a âncora sai da URL pedida e a rolagem até ela é nossa.
  var hashManual = "";
  function ajaxCentro(url, swap) {
    var i = url.indexOf("#");
    hashManual = i === -1 ? "" : url.slice(i);
    window.htmx.ajax("GET", i === -1 ? url : url.slice(0, i), { target: "#centro", swap: swap });
  }

  function navegar(url) {
    ajaxCentro(url, "innerHTML scroll:#centro:top");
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

  // ------------------------------------------------------------------ abas
  // Cada aba guarda a URL do que mostra; trocar de aba busca o conteúdo de novo no
  // servidor (rápido) e devolve a posição de rolagem. Links dentro da nota navegam na
  // aba atual; o explorador e o Ctrl+clique abrem abas novas.
  // Ícones do sprite de _icones.html (incluído no shell.html).
  var SVGNS = "http://www.w3.org/2000/svg";
  function icone(nome) {
    var svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "icone");
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS(SVGNS, "use");
    use.setAttribute("href", "#i-" + nome);
    svg.appendChild(use);
    return svg;
  }
  var ICONE_MODO = { nota: "nota", grafo: "grafo", inicio: "inicio", cards: "cards", nova: "adicionar" };
  var abas = { lista: [], ativa: null };
  // Atividades da barra lateral; tudo o que não é grafo nem cards conta como "notas".
  var ATIVIDADES = {
    nota: { url: "/", titulo: "Início", modo: "inicio" },
    grafo: { url: "/grafo", titulo: "Grafo", modo: "grafo" },
    cards: { url: "/cards", titulo: "Cards", modo: "cards" },
  };
  function atividadeDe(modo) { return modo === "grafo" || modo === "cards" ? modo : "nota"; }
  var restaurarScroll = null;
  var seq = 0;

  function carregarAbas() {
    try {
      var s = JSON.parse(get("abas", "null"));
      if (s && Array.isArray(s.lista)) abas = s;
    } catch (e) { /* estado corrompido: começa vazio */ }
    abas.lista = abas.lista.filter(function (a) {
      return a && typeof a.url === "string" && a.url.charAt(0) === "/" && a.url.charAt(1) !== "/";
    });
    if (!abaAtiva()) abas.ativa = abas.lista.length ? abas.lista[0].id : null;
  }

  function salvarAbas() { set("abas", JSON.stringify(abas)); }

  function abaAtiva() {
    for (var i = 0; i < abas.lista.length; i++) if (abas.lista[i].id === abas.ativa) return abas.lista[i];
    return null;
  }

  function abaPorId(id) {
    for (var i = 0; i < abas.lista.length; i++) if (abas.lista[i].id === id) return abas.lista[i];
    return null;
  }

  function chave(url) {
    var u = new URL(url, window.location.origin);
    return u.pathname + u.search;  // a âncora (#seção) não distingue abas
  }

  function acharAba(url) {
    var k = chave(url);
    for (var i = 0; i < abas.lista.length; i++) if (chave(abas.lista[i].url) === k) return abas.lista[i];
    return null;
  }

  function urlAtual() { return window.location.pathname + window.location.search + window.location.hash; }
  function tituloAtual() { return document.title.replace(/\s*·\s*Anko\s*$/, "") || "Sem título"; }

  function guardarAtual() {
    var a = abaAtiva();
    if (!a) return;
    a.url = urlAtual();
    a.scroll = centro().scrollTop;
  }

  function abrirNovaAba(url, titulo, modo) {
    var a = { id: Date.now().toString(36) + (seq++).toString(36), url: url, titulo: titulo || url,
      modo: modo || "nota", path: "", scroll: 0, uso: Date.now() };
    var i = abas.lista.indexOf(abaAtiva());
    abas.lista.splice(i === -1 ? abas.lista.length : i + 1, 0, a);  // ao lado da atual, como no VS Code
    abas.ativa = a.id;
    salvarAbas();
    renderAbas();
    return a;
  }

  function carregarAba(a) {
    restaurarScroll = a.scroll || 0;
    ajaxCentro(a.url, "innerHTML");
  }

  function ativarAba(id) {
    var a = abaPorId(id);
    if (!a) return;
    if (a.id === abas.ativa) { if (MOBILE.matches) fecharGavetas(); return; }
    guardarAtual();
    abas.ativa = a.id;
    a.uso = Date.now();
    salvarAbas();
    renderAbas();
    carregarAba(a);
  }

  function fecharAba(id) {
    var i = -1;
    for (var k = 0; k < abas.lista.length; k++) if (abas.lista[k].id === id) i = k;
    if (i === -1) return;
    var eraAtiva = id === abas.ativa;
    abas.lista.splice(i, 1);
    if (!abas.lista.length) {
      abas.ativa = null;
      abrirNovaAba("/", "Início", "inicio");
      navegar("/");
      return;
    }
    if (eraAtiva) {
      abas.ativa = null;  // a aba fechada não guarda rolagem
      ativarAba(abas.lista[Math.min(i, abas.lista.length - 1)].id);
    } else {
      salvarAbas();
      renderAbas();
    }
  }

  // Abre a URL numa aba nova, ou foca a aba que já a mostra.
  function abrirEmAba(url, titulo, modo) {
    var ja = acharAba(url);
    if (ja) { ativarAba(ja.id); return; }
    guardarAtual();
    abrirNovaAba(url, titulo, modo || "nota");
    navegar(url);
  }
  // Uma nota mudou de nome: as abas que a mostram passam a usar a URL nova.
  function renomearUrl(de, para, titulo) {
    var k = chave(de), mudou = false;
    abas.lista.forEach(function (a) {
      if (chave(a.url) !== k) return;
      var h = a.url.indexOf("#");
      a.url = para + (h === -1 ? "" : a.url.slice(h));
      a.titulo = titulo || a.titulo;
      mudou = true;
    });
    if (!mudou) return;
    salvarAbas();
    renderAbas();
    if (chave(urlAtual()) === k) navegar(para);
  }

  // Notas apagadas: fecha as abas delas.
  function fecharUrls(urls) {
    var ks = urls.map(chave);
    abas.lista.filter(function (a) { return ks.indexOf(chave(a.url)) !== -1; })
      .forEach(function (a) { fecharAba(a.id); });
  }

  window.AnkoAbas = { abrir: abrirEmAba, renomear: renomearUrl, fechar: fecharUrls,
    nova: function (url, titulo, modo) { guardarAtual(); abrirNovaAba(url, titulo, modo || "nota"); navegar(url); } };

  // Depois de cada troca do centro: a aba ativa passa a mostrar o que está na tela.
  function atualizarAbaAtiva() {
    var a = abaAtiva() || abrirNovaAba(urlAtual(), tituloAtual(), modoAtual());
    var c = conteudo();
    a.url = urlAtual();
    a.titulo = tituloAtual();
    a.modo = modoAtual();
    a.path = (c && c.dataset.path) || "";
    salvarAbas();
    renderAbas();
  }

  function renderAbas() {
    var bar = document.getElementById("abas");
    if (!bar || (arrasto && arrasto.ativo)) return;  // no fim do arrasto a barra é redesenhada
    bar.textContent = "";
    abas.lista.forEach(function (a) {
      var ativa = a.id === abas.ativa;
      var el = document.createElement("div");
      el.className = "aba" + (ativa ? " ativa" : "");
      el.dataset.id = a.id;
      el.title = a.path || a.titulo;
      el.tabIndex = 0;
      el.setAttribute("role", "tab");
      el.setAttribute("aria-selected", ativa ? "true" : "false");
      var ic = document.createElement("span");
      ic.className = "aba-icone";
      ic.appendChild(icone(ICONE_MODO[a.modo] || "nota"));
      var t = document.createElement("span");
      t.className = "aba-titulo";
      t.textContent = a.titulo;
      var x = document.createElement("button");
      x.type = "button";
      x.className = "aba-fechar";
      x.title = "Fechar aba";
      x.setAttribute("aria-label", "Fechar aba " + a.titulo);
      x.appendChild(icone("fechar"));
      el.append(ic, t, x);
      bar.appendChild(el);
    });
    var at = bar.querySelector(".aba.ativa");
    if (at) {
      if (at.offsetLeft < bar.scrollLeft) bar.scrollLeft = at.offsetLeft;
      else if (at.offsetLeft + at.offsetWidth > bar.scrollLeft + bar.clientWidth) {
        bar.scrollLeft = at.offsetLeft + at.offsetWidth - bar.clientWidth;
      }
    }
  }

  // Ao carregar a página: decide qual aba representa a URL aberta.
  // Devolve true se uma aba salva vai ser carregada (o conteúdo atual será trocado).
  function iniciarAbas() {
    carregarAbas();
    var nav = window.performance && window.performance.getEntriesByType
      ? window.performance.getEntriesByType("navigation")[0] : null;
    var tipo = nav ? nav.type : "navigate";
    var achada = acharAba(urlAtual());
    if (!achada && atividadeDe(modoAtual()) !== "nota") {
      // grafo/cards abertos pelo endereço: reaproveita a aba daquela atividade
      abas.lista.forEach(function (a) {
        if (atividadeDe(a.modo) === atividadeDe(modoAtual()) && (!achada || (a.uso || 0) > (achada.uso || 0))) achada = a;
      });
    }
    if (achada) {
      abas.ativa = achada.id;
      achada.uso = Date.now();
    } else if (tipo === "navigate" && window.location.pathname === "/" && !window.location.search && abaAtiva()) {
      // abrir o app (ou logo depois do login) reabre a última aba, como o VS Code
      renderAbas();
      carregarAba(abaAtiva());
      return true;
    } else if (tipo === "navigate" || !abaAtiva()) {
      abrirNovaAba(urlAtual(), tituloAtual(), modoAtual());
    }
    // recarregar/voltar para uma URL sem aba: a aba ativa passa a mostrá-la
    return false;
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
    var atividade = atividadeDe(modo);
    document.querySelectorAll(".atividade[data-atividade]").forEach(function (b) {
      b.classList.toggle("ativo", b.dataset.atividade === atividade);
      b.setAttribute("aria-pressed", b.dataset.atividade === atividade ? "true" : "false");
    });
    syncExplorador();
    if (MOBILE.matches) fecharGavetas();
    if (pendingHash) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search + pendingHash);
      pendingHash = "";
    }
    atualizarAbaAtiva();
    prepararTopicos();
    // O htmx aplica o "scroll:#centro:top" logo depois do afterSettle; a rolagem
    // (posição salva da aba ou âncora) vem depois dele.
    var rolar = restaurarScroll;
    restaurarScroll = null;
    window.setTimeout(function () {
      if (rolar) centro().scrollTop = rolar;
      else if (rolar === null) irParaHash();
      atualizarTopico();
    }, 0);
    if (modo === "grafo" && window.AnkoGrafo) window.AnkoGrafo.init();
  }

  function irParaHash() {
    if (!window.location.hash) return;
    var id = decodeURIComponent(window.location.hash.slice(1));
    var alvo = document.getElementById(id);
    if (alvo && centro().contains(alvo)) alvo.scrollIntoView();
  }

  // ------------------------------------------------------------------ pastas do explorador
  // Pastas começam fechadas; as abertas ficam no sessionStorage (só nesta sessão do navegador).
  var CHAVE_PASTAS = "anko:pastas-abertas";

  function pastasAbertas() {
    try { return JSON.parse(window.sessionStorage.getItem(CHAVE_PASTAS) || "[]"); } catch (e) { return []; }
  }

  function guardarPastas(lista) {
    try { window.sessionStorage.setItem(CHAVE_PASTAS, JSON.stringify(lista)); } catch (e) { /* sem armazenamento */ }
  }

  function restaurarPastas() {
    var abertas = pastasAbertas();
    document.querySelectorAll("#arvore details[data-pasta]").forEach(function (d) {
      if (abertas.indexOf(d.dataset.pasta) !== -1) d.open = true;
    });
  }

  document.addEventListener("toggle", function (evt) {
    var d = evt.target;
    if (!d.matches || !d.matches("#arvore details[data-pasta]")) return;
    var abertas = pastasAbertas().filter(function (p) { return p !== d.dataset.pasta; });
    if (d.open) abertas.push(d.dataset.pasta);
    guardarPastas(abertas);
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
    var limite = centro().getBoundingClientRect().top + 96;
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
  var PAINEL_MIN = 160;
  var PAINEL_MAX = 640;
  var PAINEL_FECHA = 110;  // abaixo disto, arrastar fecha o painel

  function iniciarDivisorias() {
    document.querySelectorAll(".divisoria[data-lado]").forEach(function (div) {
      div.addEventListener("pointerdown", function (evt) {
        if (MOBILE.matches) return;
        evt.preventDefault();
        var lado = div.dataset.lado;
        var barra = document.querySelector(".atividades").getBoundingClientRect().width;
        var largura0 = get("w-" + lado, lado === "esq" ? "260" : "240");  // reabrir volta a esta
        div.setPointerCapture(evt.pointerId);
        document.body.classList.add("redimensionando");
        function mover(e) {
          var w = Math.round(lado === "esq" ? e.clientX - barra : window.innerWidth - e.clientX);
          var fechado = get(lado + "-oculto", "0") === "1";
          if (w < PAINEL_FECHA) {
            // arrastou até perto da borda: fecha o painel (a largura salva fica para reabrir)
            if (!fechado) { set(lado + "-oculto", "1"); set("w-" + lado, largura0); applyLayout(); }
            return;
          }
          w = Math.max(PAINEL_MIN, Math.min(PAINEL_MAX, w));  // entre FECHA e MIN, encaixa no mínimo
          shell.style.setProperty("--w-" + lado, w + "px");
          set("w-" + lado, String(w));
          if (fechado) { set(lado + "-oculto", "0"); applyLayout(); }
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

  function iniciarBarraAbas() {
    var bar = document.getElementById("abas");
    if (!bar) return;
    // roda do mouse rola as abas na horizontal
    bar.addEventListener("wheel", function (e) {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { bar.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    // botão do meio fecha a aba (e não ativa a rolagem automática do navegador)
    bar.addEventListener("mousedown", function (e) { if (e.button === 1 && e.target.closest(".aba")) e.preventDefault(); });
    bar.addEventListener("auxclick", function (e) {
      var aba = e.target.closest(".aba");
      if (aba && e.button === 1) { e.preventDefault(); fecharAba(aba.dataset.id); }
    });
    bar.addEventListener("keydown", function (e) {
      var aba = e.target.closest(".aba");
      if (!aba) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ativarAba(aba.dataset.id); }
      else if (e.key === "Delete") { e.preventDefault(); fecharAba(aba.dataset.id); }
      else if (e.ctrlKey && e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        moverAba(aba.dataset.id, e.key === "ArrowLeft" ? -1 : 1);
      }
    });
    iniciarArrasto(bar);
  }

  // ------------------------------------------------------------------ reordenar abas
  var arrasto = null;  // {el, pointerId, x0, pega, ativo, toque, timer}
  var ignorarClique = false;

  function moverAba(id, delta) {
    var i = -1;
    for (var k = 0; k < abas.lista.length; k++) if (abas.lista[k].id === id) i = k;
    var j = i + delta;
    if (i === -1 || j < 0 || j >= abas.lista.length) return;
    var a = abas.lista.splice(i, 1)[0];
    abas.lista.splice(j, 0, a);
    salvarAbas();
    renderAbas();
    var el = document.querySelector('#abas .aba[data-id="' + id + '"]');  // id gerado aqui: só [0-9a-z]
    if (el) el.focus();
  }

  // Arrastar com mouse/caneta começa ao mover 6px; no toque, depois de segurar
  // 0,4 s (deslizar o dedo antes disso rola a barra). A aba acompanha o ponteiro e
  // muda de lugar ao passar do meio da vizinha; perto das bordas a barra rola.
  function iniciarArrasto(bar) {
    function xNaBarra(clientX) {
      return clientX - bar.getBoundingClientRect().left + bar.scrollLeft;
    }

    function comecar() {
      arrasto.ativo = true;
      arrasto.el.classList.add("arrastando");
      document.body.classList.add("arrastando-aba");
      try { bar.setPointerCapture(arrasto.pointerId); } catch (e) { /* ponteiro já solto */ }
    }

    function mover(clientX) {
      var el = arrasto.el;
      var r = bar.getBoundingClientRect();
      if (clientX < r.left + 28) bar.scrollLeft -= 14;
      else if (clientX > r.right - 28) bar.scrollLeft += 14;
      var x = xNaBarra(clientX);
      var antes = null;
      var irmas = bar.querySelectorAll(".aba");
      for (var i = 0; i < irmas.length; i++) {
        var o = irmas[i];
        if (o !== el && x < o.offsetLeft + o.offsetWidth / 2) { antes = o; break; }
      }
      if (antes) { if (el.nextElementSibling !== antes) bar.insertBefore(el, antes); }
      else if (bar.lastElementChild !== el) bar.appendChild(el);
      el.style.transform = "translateX(" + (x - arrasto.pega - el.offsetLeft) + "px)";
    }

    function terminar(cancelado) {
      var d = arrasto;
      arrasto = null;
      if (!d) return;
      if (d.timer) window.clearTimeout(d.timer);
      if (!d.ativo) return;
      d.el.classList.remove("arrastando");
      d.el.style.transform = "";
      document.body.classList.remove("arrastando-aba");
      ignorarClique = true;  // o clique que segue o soltar não ativa a aba
      window.setTimeout(function () { ignorarClique = false; }, 0);
      if (!cancelado) {
        var ordem = Array.prototype.map.call(bar.querySelectorAll(".aba"), function (el) { return el.dataset.id; });
        abas.lista.sort(function (a, b) { return ordem.indexOf(a.id) - ordem.indexOf(b.id); });
        salvarAbas();
      }
      renderAbas();
    }

    bar.addEventListener("pointerdown", function (e) {
      var el = e.target.closest(".aba");
      if (!el || e.button !== 0 || e.target.closest(".aba-fechar") || arrasto) return;
      arrasto = { el: el, pointerId: e.pointerId, x0: e.clientX, pega: xNaBarra(e.clientX) - el.offsetLeft,
        ativo: false, toque: e.pointerType === "touch", timer: 0 };
      if (arrasto.toque) {
        arrasto.timer = window.setTimeout(function () {
          if (arrasto && !arrasto.ativo) {
            comecar();
            if (navigator.vibrate) navigator.vibrate(12);
          }
        }, 400);
      }
    });
    bar.addEventListener("pointermove", function (e) {
      if (!arrasto || e.pointerId !== arrasto.pointerId) return;
      if (!arrasto.ativo) {
        if (Math.abs(e.clientX - arrasto.x0) < 6) return;
        if (arrasto.toque) { terminar(true); return; }  // deslizou antes de segurar: é rolagem
        comecar();
      }
      mover(e.clientX);
    });
    bar.addEventListener("pointerup", function (e) {
      if (arrasto && e.pointerId === arrasto.pointerId) terminar(false);
    });
    bar.addEventListener("pointercancel", function (e) {
      if (arrasto && e.pointerId === arrasto.pointerId) terminar(true);
    });
    // durante o arrasto por toque o navegador não deve rolar a barra
    bar.addEventListener("touchmove", function (e) {
      if (arrasto && arrasto.ativo) e.preventDefault();
    }, { passive: false });
    bar.addEventListener("contextmenu", function (e) {
      if (arrasto) e.preventDefault();
    });
    window.addEventListener("click", function (e) {
      if (!ignorarClique) return;
      ignorarClique = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  }

  // ------------------------------------------------------------------ eventos
  document.addEventListener("click", function (evt) {
    if (evt.button !== 0) return;
    var fechar = evt.target.closest("#abas .aba-fechar");
    if (fechar) { fecharAba(fechar.closest(".aba").dataset.id); return; }
    var aba = evt.target.closest("#abas .aba");
    if (aba) { ativarAba(aba.dataset.id); return; }

    // Ctrl/Cmd+clique num link de nota (ou do grafo): abre numa aba nova
    var link = evt.target.closest('a[href^="/nota/"], a[href="/grafo"]');
    if (link && (evt.ctrlKey || evt.metaKey) && link.closest("#shell")) {
      evt.preventDefault();
      evt.stopPropagation();
      var destino = link.getAttribute("href");
      abrirEmAba(destino, link.textContent.trim(), destino === "/grafo" ? "grafo" : "nota");
      return;
    }
    // Link para uma nota já aberta em outra aba: foca aquela aba (como o VS Code).
    // Nas abas Grafo e Cards, a nota sempre abre em outra aba: a revisão não se perde.
    if (link && !evt.shiftKey && !evt.altKey && link.closest("#centro, #direita")) {
      var outra = acharAba(link.getAttribute("href"));
      var daqui = abaAtiva();
      if (outra && outra.id !== abas.ativa) {
        evt.preventDefault();
        evt.stopPropagation();
        ativarAba(outra.id);
        return;
      }
      if (!outra && daqui && atividadeDe(daqui.modo) !== "nota") {
        evt.preventDefault();
        evt.stopPropagation();
        abrirEmAba(link.getAttribute("href"), link.textContent.trim(), "nota");
        return;
      }
    }

    // Link interno com âncora (ex.: [[Nota#Seção]]): mesma nota só rola; outra nota navega
    if (link && link.getAttribute("href").indexOf("#") !== -1 && !evt.ctrlKey && !evt.metaKey
        && !evt.shiftKey && !evt.altKey && link.closest("#centro, #direita, #arvore")) {
      evt.preventDefault();
      evt.stopPropagation();
      var alvoUrl = link.getAttribute("href");
      if (chave(alvoUrl) === chave(urlAtual())) {
        window.history.pushState(window.history.state, "", alvoUrl);
        irParaHash();
      } else {
        navegar(alvoUrl);
      }
      return;
    }

    // Link que pertence a uma atividade (ex.: "Revisar só esta nota" -> aba Cards):
    // usa a aba daquela atividade, se houver, ou abre uma nova
    var la = evt.target.closest("a[data-abrir-atividade]");
    if (la) {
      evt.preventDefault();
      evt.stopPropagation();
      var dest = la.getAttribute("href");
      var modoLa = la.dataset.abrirAtividade;
      var abaLa = null;
      abas.lista.forEach(function (a) {
        if (atividadeDe(a.modo) === modoLa && (!abaLa || (a.uso || 0) > (abaLa.uso || 0))) abaLa = a;
      });
      if (!abaLa) { abrirEmAba(dest, (ATIVIDADES[modoLa] || {}).titulo || dest, modoLa); return; }
      if (abaLa.id !== abas.ativa) {
        guardarAtual();
        abas.ativa = abaLa.id;
        abaLa.uso = Date.now();
        abaLa.url = dest;
        abaLa.scroll = 0;
        salvarAbas();
        renderAbas();
        carregarAba(abaLa);
      } else {
        navegar(dest);
      }
      return;
    }

    // Explorador: foca a aba da nota se já estiver aberta; senão abre outra (a navegação é do htmx)
    var item = evt.target.closest("#arvore a.arvore-item, [data-nova-aba]");
    if (item && !evt.shiftKey && !evt.altKey) {
      var href = item.getAttribute("href");
      var existente = item.matches("[data-nova-aba]") ? null : acharAba(href);
      if (existente) {
        evt.preventDefault();
        evt.stopPropagation();
        ativarAba(existente.id);
        return;
      }
      var atual = abaAtiva();
      if (!atual || atual.modo !== "inicio") {  // a aba "Início" é reaproveitada
        guardarAtual();
        abrirNovaAba(href, item.textContent.trim() || "Nova nota", item.matches("[data-nova-aba]") ? "nova" : "nota");
      }
      return;
    }

    var atv = evt.target.closest(".atividade[data-atividade]");
    if (atv) {
      evt.preventDefault();
      var alvo = atv.dataset.atividade;
      var modo = atividadeDe(modoAtual());
      if (alvo === modo) {
        if (MOBILE.matches) toggleGaveta("esq"); else toggleRecolher("esq");
        return;
      }
      var candidata = null;
      abas.lista.forEach(function (a) {
        if (atividadeDe(a.modo) === alvo && (!candidata || (a.uso || 0) > (candidata.uso || 0))) candidata = a;
      });
      if (candidata) { ativarAba(candidata.id); return; }
      var nova = ATIVIDADES[alvo] || ATIVIDADES.nota;
      guardarAtual();
      abrirNovaAba(nova.url, nova.titulo, nova.modo);
      navegar(nova.url);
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
    // formulários tratados pelo htmx: o envio nativo (Enter) sairia da página única
    var id = evt.target.id;
    if (id === "explorador-busca" || id === "cards-busca" || id === "cards-filtros") evt.preventDefault();
  });

  document.addEventListener("keydown", function (evt) {
    if (evt.key === "Escape") fecharGavetas();
  });

  document.addEventListener("htmx:beforeRequest", function (evt) {
    var cfg = evt.detail.requestConfig;
    if (!cfg || !cfg.target || cfg.target.id !== "centro") return;
    var path = cfg.path || "";
    var i = path.indexOf("#");
    pendingHash = i === -1 ? hashManual : path.slice(i);
    hashManual = "";
  });

  // GETs sem parâmetros vazios (ex.: "?q=&estado=" herdado de hx-include): URLs limpas
  document.addEventListener("htmx:configRequest", function (evt) {
    var fd = evt.detail.formData;
    if (evt.detail.verb !== "get" || !fd || !fd.forEach) return;
    var vazios = [];
    fd.forEach(function (v, k) { if (v === "" && vazios.indexOf(k) === -1) vazios.push(k); });
    vazios.forEach(function (k) {
      var resto = fd.getAll(k).filter(function (v) { return v !== ""; });
      fd.delete(k);
      resto.forEach(function (v) { fd.append(k, v); });
    });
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

  window.addEventListener("pagehide", function () {
    if (!shell) return;
    guardarAtual();
    salvarAbas();
  });

  document.addEventListener("DOMContentLoaded", function () {
    shell = document.getElementById("shell");
    if (!shell) return;
    applyLayout();
    iniciarDivisorias();
    iniciarBarraAbas();
    centro().addEventListener("scroll", function () {
      if (!spyFrame) spyFrame = window.requestAnimationFrame(atualizarTopico);
    }, { passive: true });
    MOBILE.addEventListener("change", fecharGavetas);
    if (!iniciarAbas()) sync();
  });
})();
