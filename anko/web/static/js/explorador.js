// Explorador: menu de contexto (botão direito / toque longo), diálogos e arrastar para mover.
// As ações chamam /org/* (respostas JSON) e depois pedem a árvore de novo ("arvore-mudou").
(function () {
  "use strict";

  var menu, dialogo;

  // ------------------------------------------------------------------ servidor
  function postar(url, dados) {
    var corpo = new URLSearchParams();
    Object.keys(dados).forEach(function (k) { corpo.append(k, dados[k]); });
    return fetch(url, { method: "POST", body: corpo, credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded" } })
      .then(function (r) {
        return r.json().catch(function () { return { ok: false, erro: "Resposta inesperada do servidor (" + r.status + ")." }; });
      })
      .catch(function () { return { ok: false, erro: "Sem conexão com o servidor." }; });
  }

  function arvoreMudou() {
    if (window.htmx) window.htmx.trigger(document.body, "arvore-mudou");
  }

  // Pastas começam fechadas (shell.js guarda as abertas na sessão). Depois de criar ou mover
  // algo para dentro de uma pasta, ela e as de cima ficam abertas para o resultado aparecer.
  function abrirPasta(cat) {
    var partes = (cat || "").split("/").filter(Boolean);
    var chave = "anko:pastas-abertas", abertas;
    try { abertas = JSON.parse(window.sessionStorage.getItem(chave) || "[]"); } catch (e) { abertas = []; }
    for (var i = 1; i <= partes.length; i++) {
      var c = partes.slice(0, i).join("/");
      if (abertas.indexOf(c) === -1) abertas.push(c);
    }
    try { window.sessionStorage.setItem(chave, JSON.stringify(abertas)); } catch (e) { /* sem armazenamento */ }
  }

  function aviso(msg) {
    abrirDialogo({ titulo: "Não foi possível", texto: msg, semCampo: true, ok: "OK", soOk: true });
  }

  // ------------------------------------------------------------------ diálogo
  // opts: titulo, texto, valor (campo), ok (rótulo), perigo, semCampo, soOk, acao(valor) -> Promise<{ok, erro}>
  function abrirDialogo(opts) {
    if (!dialogo) return;
    fecharMenu();
    var titulo = dialogo.querySelector("#dialogo-titulo");
    var texto = dialogo.querySelector("#dialogo-texto");
    var campo = dialogo.querySelector("#dialogo-campo");
    var erro = dialogo.querySelector("#dialogo-erro");
    var ok = dialogo.querySelector("#dialogo-ok");
    var cancelar = dialogo.querySelector("[data-dialogo-cancelar]");
    titulo.textContent = opts.titulo || "";
    texto.textContent = opts.texto || "";
    texto.hidden = !opts.texto;
    campo.hidden = !!opts.semCampo;
    campo.value = opts.valor || "";
    erro.hidden = true;
    ok.textContent = opts.ok || "OK";
    ok.className = "botao " + (opts.perigo ? "destrutivo" : "primario");
    cancelar.hidden = !!opts.soOk;
    dialogo._acao = opts.acao || null;
    dialogo.showModal();
    if (!opts.semCampo) {
      campo.focus();
      var ponto = campo.value.lastIndexOf(".");
      campo.setSelectionRange(0, ponto > 0 && opts.selecionarAteExtensao ? ponto : campo.value.length);
    } else {
      ok.focus();
    }
  }

  function iniciarDialogo() {
    dialogo = document.getElementById("dialogo");
    if (!dialogo) return;
    var form = dialogo.querySelector("form");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var acao = dialogo._acao;
      if (!acao) { dialogo.close(); return; }
      var campo = dialogo.querySelector("#dialogo-campo");
      var valor = campo.hidden ? "" : campo.value.trim();
      if (!campo.hidden && !valor) { campo.focus(); return; }
      var ok = dialogo.querySelector("#dialogo-ok");
      ok.disabled = true;
      acao(valor).then(function (r) {
        ok.disabled = false;
        if (r && r.ok === false) {
          var erro = dialogo.querySelector("#dialogo-erro");
          erro.textContent = r.erro || "Erro.";
          erro.hidden = false;
          return;
        }
        dialogo.close();
      });
    });
    dialogo.querySelector("[data-dialogo-cancelar]").addEventListener("click", function () { dialogo.close(); });
    dialogo.addEventListener("click", function (e) { if (e.target === dialogo) dialogo.close(); });  // fora do cartão
  }

  // ------------------------------------------------------------------ ações
  function nomeDe(cat) { return cat ? cat.split("/").pop() : ""; }

  function novaPasta(cat) {
    abrirDialogo({
      titulo: cat ? "Nova pasta em “" + nomeDe(cat) + "”" : "Nova pasta",
      texto: "Pastas são categorias: as notas de dentro pertencem a ela e às categorias acima.",
      ok: "Criar",
      acao: function (nome) {
        return postar("/org/pasta", { pai: cat, nome: nome }).then(function (r) {
          if (r.ok) { abrirPasta(cat); arvoreMudou(); }
          return r;
        });
      },
    });
  }

  function renomearPasta(cat) {
    abrirDialogo({
      titulo: "Renomear pasta", valor: nomeDe(cat), ok: "Renomear",
      texto: "Os links entre notas não mudam (eles usam o nome da nota, não a pasta).",
      acao: function (nome) {
        var aberta = !!document.querySelector('#arvore details[open][data-pasta="' + cat.replace(/"/g, '\\"') + '"]');
        return postar("/org/renomear-pasta", { categoria: cat, nome: nome }).then(function (r) {
          if (r.ok) { abrirPasta(aberta ? r.categoria : r.categoria.split("/").slice(0, -1).join("/")); arvoreMudou(); }
          return r;
        });
      },
    });
  }

  function apagar(origem, rotulo, nNotas) {
    var pasta = nNotas !== null;
    abrirDialogo({
      titulo: "Apagar “" + rotulo + "”?",
      texto: (pasta ? "A pasta" + (nNotas ? " e as " + nNotas + " nota(s) dentro dela vão" : " vai")
        : "A nota vai") + " para a lixeira do vault (.trash), de onde dá para recuperar pelo Obsidian.",
      semCampo: true, perigo: true, ok: "Mover para a lixeira",
      acao: function () {
        return postar("/org/apagar", { origem: origem }).then(function (r) {
          if (r.ok) {
            if (window.AnkoAbas && r.fechar && r.fechar.length) window.AnkoAbas.fechar(r.fechar);
            arvoreMudou();
          }
          return r;
        });
      },
    });
  }

  function renomearNota(path, slug) {
    abrirDialogo({
      titulo: "Renomear nota", valor: slug, ok: "Renomear",
      texto: "Os [[links]] para esta nota em todo o vault são atualizados para o nome novo.",
      acao: function (nome) {
        return postar("/org/renomear-nota", { path: path, nome: nome }).then(function (r) {
          if (r.ok) {
            if (window.AnkoAbas && r.de) window.AnkoAbas.renomear(r.de, r.para, r.titulo);
            arvoreMudou();
          }
          return r;
        });
      },
    });
  }

  function moverPara(origem, destino) {
    postar("/org/mover", { origem: origem, destino: destino }).then(function (r) {
      if (r.ok) { abrirPasta(destino); arvoreMudou(); } else aviso(r.erro);
    });
  }

  function urlNota(slug) { return "/nota/" + encodeURIComponent(slug); }

  function obsidianUrl(path) {
    var arv = document.getElementById("arvore");
    var vault = (arv && arv.dataset.obsidianVault) || "";
    return "obsidian://open?vault=" + encodeURIComponent(vault) + "&file=" + encodeURIComponent(path.replace(/\.md$/i, ""));
  }

  function abrirAba(url, titulo, modo) {
    if (window.AnkoAbas) window.AnkoAbas.abrir(url, titulo, modo);
    else window.location.href = url;
  }

  // ------------------------------------------------------------------ menu
  function itensPasta(cat, det) {
    var n = det ? det.querySelectorAll(".arvore-item").length : 0;
    var itens = [
      ["nota-nova", "Nova nota aqui", function () { abrirAba("/nova?categoria=" + encodeURIComponent(cat), "Nova nota", "nova"); }],
      ["pasta-nova", "Nova pasta aqui", function () { novaPasta(cat); }],
    ];
    if (cat) {
      itens.push(null);
      itens.push(["renomear", "Renomear…", function () { renomearPasta(cat); }]);
      itens.push(["busca", "Filtrar por @" + nomeDe(cat), function () { filtrar("@" + cat.replace(/\s+/g, "-")); }]);
      itens.push(null);
      itens.push(["lixeira", "Apagar…", function () { apagar("notas/" + cat, nomeDe(cat), n); }, true]);
    }
    return itens;
  }

  function itensNota(a) {
    var path = a.dataset.path, slug = a.dataset.slug || a.textContent.trim();
    return [
      ["nota", "Abrir", function () { a.click(); }],
      ["nova-aba", "Abrir em nova aba", function () {
        if (window.AnkoAbas && window.AnkoAbas.nova) window.AnkoAbas.nova(urlNota(slug), slug, "nota");
        else abrirAba(urlNota(slug), slug, "nota");
      }],
      ["externo", "Abrir no Obsidian", function () { window.location.href = obsidianUrl(path); }],
      null,
      ["nota-nova", "Nova nota filha", function () { abrirAba("/nova?pai=" + encodeURIComponent(slug), "Nova nota", "nova"); }],
      ["renomear", "Renomear…", function () { renomearNota(path, slug); }],
      null,
      ["lixeira", "Apagar…", function () { apagar(path, slug, null); }, true],
    ];
  }

  function filtrar(texto) {
    var f = document.getElementById("filtro");
    if (!f) return;
    f.value = texto;
    f.dispatchEvent(new Event("search", { bubbles: true }));
    f.focus();
  }

  function abrirMenu(x, y, itens) {
    menu.textContent = "";
    itens.forEach(function (it) {
      if (!it) { var sep = document.createElement("hr"); menu.appendChild(sep); return; }
      var b = document.createElement("button");
      b.type = "button";
      b.className = "menu-item" + (it[3] ? " perigo" : "");
      b.setAttribute("role", "menuitem");
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "icone");
      svg.setAttribute("aria-hidden", "true");
      var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "#i-" + it[0]);
      svg.appendChild(use);
      var t = document.createElement("span");
      t.textContent = it[1];
      b.append(svg, t);
      b.addEventListener("click", function () { fecharMenu(); it[2](); });
      menu.appendChild(b);
    });
    menu.hidden = false;
    var w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(6, Math.min(x, window.innerWidth - w - 6)) + "px";
    menu.style.top = Math.max(6, Math.min(y, window.innerHeight - h - 6)) + "px";
    var primeiro = menu.querySelector(".menu-item");
    if (primeiro) primeiro.focus({ preventScroll: true });
  }

  function fecharMenu() {
    if (menu && !menu.hidden) { menu.hidden = true; menu.textContent = ""; }
  }

  function iniciarMenu() {
    menu = document.getElementById("menu-contexto");
    if (!menu) return;
    document.addEventListener("contextmenu", function (e) {
      var arv = e.target.closest("#arvore, #explorador .painel-cab, #explorador-busca");
      if (!arv || e.target.closest("input")) return;
      e.preventDefault();
      var nota = e.target.closest("a.arvore-item[data-path]");
      var pasta = e.target.closest("summary[data-categoria]");
      var itens = nota ? itensNota(nota) : pasta ? itensPasta(pasta.dataset.categoria, pasta.parentElement)
        : itensPasta("", null);
      abrirMenu(e.clientX, e.clientY, itens);
    });
    document.addEventListener("pointerdown", function (e) { if (!e.target.closest("#menu-contexto")) fecharMenu(); }, true);
    document.addEventListener("keydown", function (e) {
      if (menu.hidden) return;
      if (e.key === "Escape") { fecharMenu(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        var bs = Array.prototype.slice.call(menu.querySelectorAll(".menu-item"));
        var i = bs.indexOf(document.activeElement);
        bs[(i + (e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length].focus();
      }
    });
    window.addEventListener("blur", fecharMenu);
    window.addEventListener("resize", fecharMenu);
    document.addEventListener("scroll", fecharMenu, true);
    // botão "nova pasta" do cabeçalho do explorador
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-acao='nova-pasta']");
      if (b) { e.preventDefault(); novaPasta(b.dataset.categoria || ""); }
    });
  }

  // ------------------------------------------------------------------ arrastar
  var origemArrasto = null, timerAbrir = null, alvoAtual = null;

  function origemDe(el) {
    if (el.matches("a.arvore-item[data-path]")) return el.dataset.path;
    if (el.matches("summary[data-categoria]")) return "notas/" + el.dataset.categoria;
    return null;
  }

  function alvoDe(el) {
    var s = el.closest("#arvore summary[data-categoria]");
    if (s) return { el: s, cat: s.dataset.categoria };
    var item = el.closest("#arvore a.arvore-item[data-path]");
    if (item) {  // soltar numa nota = soltar na pasta dela
      var det = item.closest("details[data-pasta]");
      return det ? { el: det.querySelector(":scope > summary"), cat: det.dataset.pasta } : { el: document.getElementById("arvore"), cat: "" };
    }
    if (el.closest("#arvore")) return { el: document.getElementById("arvore"), cat: "" };
    return null;
  }

  function marcar(alvo) {
    if (alvoAtual && (!alvo || alvoAtual !== alvo.el)) alvoAtual.classList.remove("alvo-soltar");
    alvoAtual = alvo ? alvo.el : null;
    if (alvoAtual) alvoAtual.classList.add("alvo-soltar");
  }

  function invalido(origem, cat) {
    if (!origem) return true;
    var dest = "notas/" + cat;
    if (origem === dest || dest.indexOf(origem + "/") === 0) return true;  // pasta nela mesma
    var pai = origem.slice(0, origem.lastIndexOf("/"));
    return pai === (cat ? dest : "notas");  // já está aí
  }

  function iniciarArrasto() {
    document.addEventListener("dragstart", function (e) {
      var el = e.target.closest && e.target.closest("#arvore [draggable='true']");
      if (!el) return;
      origemArrasto = origemDe(el);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", origemArrasto || "");
      el.classList.add("arrastando");
    });
    document.addEventListener("dragend", function (e) {
      if (e.target.classList) e.target.classList.remove("arrastando");
      origemArrasto = null;
      marcar(null);
      clearTimeout(timerAbrir);
    });
    document.addEventListener("dragover", function (e) {
      if (!origemArrasto) return;
      var alvo = alvoDe(e.target);
      if (!alvo || invalido(origemArrasto, alvo.cat)) { marcar(null); return; }
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (!alvoAtual || alvoAtual !== alvo.el) {
        marcar(alvo);
        clearTimeout(timerAbrir);
        var det = alvo.el.parentElement;
        if (det && det.tagName === "DETAILS" && !det.open) timerAbrir = setTimeout(function () { det.open = true; }, 600);
      }
    });
    document.addEventListener("drop", function (e) {
      if (!origemArrasto) return;
      var alvo = alvoDe(e.target);
      var origem = origemArrasto;
      marcar(null);
      origemArrasto = null;
      if (!alvo || invalido(origem, alvo.cat)) return;
      e.preventDefault();
      moverPara(origem, alvo.cat);
    });
  }

  function iniciar() {
    iniciarDialogo();
    iniciarMenu();
    iniciarArrasto();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
