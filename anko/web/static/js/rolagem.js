// Barras de rolagem flutuantes. As nativas ficam escondidas (CSS) no centro, nos painéis
// e na barra de abas; no lugar delas, um indicador fino por cima do conteúdo, que não
// ocupa espaço nem empurra o texto. Aparece ao rolar ou com o mouse perto da borda,
// some sozinho e pode ser arrastado. Os indicadores ficam no <body> (position: fixed),
// então sobrevivem às trocas do htmx (ex.: o #direita é substituído a cada navegação).
(function () {
  "use strict";

  var ALVOS = [
    { sel: "#centro", eixo: "y" },
    { sel: "#arvore", eixo: "y", classe: "rolagem-destaque" },  // só a árvore rola: cabeçalho e filtro ficam fora
    { sel: "#direita", eixo: "y" },
    { sel: "#abas", eixo: "x" },
  ];
  var MARGEM = 2;       // distância da borda do painel
  var MINIMO = 28;      // tamanho mínimo do indicador
  var BORDA = 18;       // faixa perto da borda que mostra o indicador ao passar o mouse
  var ESPERA = 900;     // ms até sumir

  function espessura(alvo) { return alvo.eixo === "y" ? 4 : 3; }

  function medir(alvo) {
    var el = document.querySelector(alvo.sel);
    if (!el) return null;
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;  // painel fechado
    var y = alvo.eixo === "y";
    var total = y ? el.scrollHeight : el.scrollWidth;
    var vis = y ? el.clientHeight : el.clientWidth;
    if (total <= vis + 1) return null;  // nada para rolar
    var pos = y ? el.scrollTop : el.scrollLeft;
    var trilho = (y ? r.height : r.width) - 2 * MARGEM;
    var tam = Math.max(MINIMO, trilho * vis / total);
    var desl = (trilho - tam) * Math.min(1, Math.max(0, pos / (total - vis)));
    return { el: el, r: r, y: y, total: total, vis: vis, trilho: trilho, tam: tam, desl: desl };
  }

  function posicionar(alvo) {
    var m = medir(alvo);
    var t = alvo.polegar;
    if (!m) { t.classList.remove("visivel"); return null; }
    var e = espessura(alvo);
    if (m.y) {
      t.style.left = (m.r.right - e - MARGEM) + "px";
      t.style.top = (m.r.top + MARGEM + m.desl) + "px";
      t.style.height = m.tam + "px";
    } else {
      t.style.top = (m.r.bottom - e - 1) + "px";
      t.style.left = (m.r.left + MARGEM + m.desl) + "px";
      t.style.width = m.tam + "px";
    }
    return m;
  }

  function agendar(alvo) {
    window.clearTimeout(alvo.timer);
    alvo.timer = window.setTimeout(function () {
      if (!alvo.perto && !alvo.arrastando) alvo.polegar.classList.remove("visivel");
    }, ESPERA);
  }

  function mostrar(alvo) {
    if (!posicionar(alvo)) return;
    alvo.polegar.classList.add("visivel");
    agendar(alvo);
  }

  function esconderTodos() {
    ALVOS.forEach(function (a) {
      if (!a.arrastando) { a.perto = false; a.polegar.classList.remove("visivel"); }
    });
  }

  function arrastar(alvo, e) {
    if (e.button !== 0) return;
    var m = medir(alvo);
    if (!m) return;
    e.preventDefault();
    e.stopPropagation();
    var t = alvo.polegar;
    var inicio = m.y ? e.clientY : e.clientX;
    var pos0 = m.y ? m.el.scrollTop : m.el.scrollLeft;
    var fator = (m.total - m.vis) / Math.max(1, m.trilho - m.tam);
    alvo.arrastando = true;
    t.setPointerCapture(e.pointerId);
    t.classList.add("arrastando");
    document.body.classList.add("arrastando-rolagem");
    function mover(ev) {
      var v = pos0 + ((m.y ? ev.clientY : ev.clientX) - inicio) * fator;
      if (m.y) m.el.scrollTop = v; else m.el.scrollLeft = v;
    }
    function soltar() {
      t.removeEventListener("pointermove", mover);
      t.removeEventListener("pointerup", soltar);
      t.removeEventListener("pointercancel", soltar);
      alvo.arrastando = false;
      t.classList.remove("arrastando");
      document.body.classList.remove("arrastando-rolagem");
      agendar(alvo);
    }
    t.addEventListener("pointermove", mover);
    t.addEventListener("pointerup", soltar);
    t.addEventListener("pointercancel", soltar);
  }

  // mouse perto da borda (ou sobre a barra de abas) mostra o indicador
  var ultimo = null;
  var quadro = 0;
  function verificarPerto() {
    quadro = 0;
    var e = ultimo;
    if (!e) return;
    ALVOS.forEach(function (alvo) {
      var perto = false;
      if (e.target === alvo.polegar) perto = true;
      else {
        var el = document.querySelector(alvo.sel);
        if (el && el.contains(e.target)) {
          var r = el.getBoundingClientRect();
          perto = alvo.eixo === "y" ? e.clientX >= r.right - BORDA : true;
        }
      }
      var antes = alvo.perto;
      alvo.perto = perto;
      if (perto) mostrar(alvo);
      else if (antes) agendar(alvo);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!document.getElementById("shell")) return;
    ALVOS.forEach(function (alvo) {
      var t = document.createElement("div");
      t.className = "rolagem-polegar rolagem-" + alvo.eixo + (alvo.classe ? " " + alvo.classe : "");
      t.setAttribute("aria-hidden", "true");
      document.body.appendChild(t);
      alvo.polegar = t;
      alvo.timer = 0;
      alvo.perto = false;
      alvo.arrastando = false;
      t.addEventListener("pointerdown", function (e) { arrastar(alvo, e); });
    });

    // rolagem de qualquer alvo (eventos de scroll não sobem, mas passam pela captura)
    document.addEventListener("scroll", function (e) {
      ALVOS.forEach(function (alvo) {
        if (e.target === document.querySelector(alvo.sel)) mostrar(alvo);
      });
    }, true);

    document.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse" || document.body.classList.contains("redimensionando")) return;
      ultimo = e;
      if (!quadro) quadro = window.requestAnimationFrame(verificarPerto);
    }, { passive: true });

    document.documentElement.addEventListener("mouseleave", function () {
      ALVOS.forEach(function (a) { if (a.perto) { a.perto = false; agendar(a); } });
    });
    window.addEventListener("resize", esconderTodos);
    document.addEventListener("htmx:afterSettle", esconderTodos);
  });
})();
