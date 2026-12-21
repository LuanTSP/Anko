// Anko: comportamento do cliente (sem dependências além de htmx e KaTeX).
(function () {
  "use strict";

  function renderMath(root) {
    if (!window.katex || !root) return;
    root.querySelectorAll(".math.inline, .math.block").forEach(function (el) {
      if (el.dataset.katex) return;
      el.dataset.katex = "1";
      try {
        window.katex.render(el.textContent, el, {
          displayMode: el.classList.contains("block"),
          throwOnError: false,
        });
      } catch (e) { /* mantém o texto original */ }
    });
  }

  function startCard(root) {
    var card = (root || document).querySelector(".flashcard[data-inicio]");
    if (card) card.dataset.t = String(Date.now());
  }

  function showAnswer() {
    var card = document.querySelector(".flashcard[data-inicio]");
    if (!card) return false;
    var back = card.querySelector(".verso");
    var form = card.querySelector("form.respostas");
    var btn = card.querySelector("[data-mostrar]");
    if (!back || !form || !back.hidden) return false;
    back.hidden = false;
    form.hidden = false;
    if (btn) btn.hidden = true;
    renderMath(back);
    var first = form.querySelector("button[data-tecla='3']");
    if (first) first.focus({ preventScroll: true });
    return true;
  }

  document.addEventListener("DOMContentLoaded", function () {
    renderMath(document.body);
    startCard(document);
  });

  document.addEventListener("htmx:afterSwap", function (evt) {
    renderMath(evt.detail.target);
    startCard(document);
  });

  // tempo de resposta enviado junto com a nota
  document.addEventListener("htmx:configRequest", function (evt) {
    var form = evt.detail.elt && evt.detail.elt.closest && evt.detail.elt.closest("form.respostas");
    if (!form) return;
    var card = form.closest(".flashcard");
    if (card && card.dataset.t) evt.detail.parameters.ms = String(Date.now() - Number(card.dataset.t));
  });

  document.addEventListener("click", function (evt) {
    if (evt.target.closest("[data-mostrar]")) {
      evt.preventDefault();
      showAnswer();
    }
  });

  document.addEventListener("submit", function (evt) {
    var msg = evt.target.dataset && evt.target.dataset.confirmar;
    if (msg && !window.confirm(msg)) evt.preventDefault();
  }, true);

  document.addEventListener("keydown", function (evt) {
    var tag = (evt.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || evt.ctrlKey || evt.metaKey || evt.altKey) return;
    var card = document.querySelector(".flashcard[data-inicio]");
    if (!card) return;
    if (evt.key === " " || evt.key === "Enter") {
      if (showAnswer()) evt.preventDefault();
      return;
    }
    if (/^[1-4]$/.test(evt.key)) {
      var form = card.querySelector("form.respostas");
      if (!form || form.hidden) return;
      var btn = form.querySelector("button[data-tecla='" + evt.key + "']");
      if (btn) { evt.preventDefault(); btn.click(); }
    }
  });
})();
