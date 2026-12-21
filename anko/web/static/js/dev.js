// Só no modo de desenvolvimento (ANKO_DEV=true): recarrega a página quando um template,
// CSS ou JS muda, ou quando o servidor reinicia por mudança no código Python.
(function () {
  "use strict";
  var atual = null;
  function verificar() {
    fetch("/dev/versao", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (v) {
        if (v === null) return;
        if (atual === null) atual = v;
        else if (v !== atual) window.location.reload();
      })
      .catch(function () { /* servidor reiniciando: tenta de novo */ })
      .finally(function () { window.setTimeout(verificar, 700); });
  }
  verificar();
})();
