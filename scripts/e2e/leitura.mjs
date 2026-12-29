// Leitura interativa: o que se edita ou funciona na leitura, sem abrir o editor.
// ALTERA o vault (cria e apaga a nota Leitura, renomeia e grava): rode numa instância própria sobre uma
// CÓPIA do vault de exemplo, nunca no dev/vault:
//   ANKO_URL=http://127.0.0.1:8099 ANKO_VAULT_DIR=<cópia> node scripts/e2e/leitura.mjs
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { abrir, sleep } from "./h.mjs";

const VAULT = process.env.ANKO_VAULT_DIR;
if (!VAULT || VAULT.includes("dev/vault")) {
  console.error("Defina ANKO_VAULT_DIR com uma cópia do vault de exemplo (este roteiro grava nele).");
  process.exit(2);
}
const { send, ev, check, ir, foto, fim } = await abrir(9362);
const arquivo = (nome) => readFileSync(`${VAULT}/notas/${nome}.md`, "utf8");
const esperar = async (cond, ms = 4000) => {
  for (let t = 0; t < ms; t += 100) {
    if (await cond()) return true;
    await sleep(100);
  }
  return false;
};
const propriedade = (rotulo) => ev(`[...document.querySelectorAll('.nota-prop')].find(p => p.querySelector('dt')?.innerText.includes(${JSON.stringify(rotulo)}))?.querySelector('dd')?.innerText ?? null`);

const NOTA = `---
tags: [teste]
---
# Leitura

Intro com [[Cálculo]] e uma nota[^1] e $e^{i\\pi}+1=0$.

O que é? :: Um card no meio, que a leitura não mostra.

## Tarefas

- [ ] comprar farinha
- [x] lavar a louça
  - [ ] sublista
1. [ ] numerada

\`\`\`
- [ ] dentro de código não conta
\`\`\`

## Tabela

| Fruta | Preço |
|---|---|
| banana | 10 |
| abacate | 2,5 |
| água | 1.200 |

![[espectro.png]]

[^1]: O texto da nota de rodapé.
`;
writeFileSync(`${VAULT}/notas/Leitura.md`, NOTA);
await sleep(1500);

await ir("/");
await ev(`localStorage.clear(); sessionStorage.clear()`);
await ir("/nota/Leitura", 1500);

// --- checkboxes
check("checkboxes habilitadas na leitura", (await ev(`[...document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')].filter(c => !c.disabled).length`)) === 4);
check("cabeçalho: Tarefas 1 de 4", (await propriedade("Tarefas"))?.startsWith("1 de 4 feitas"), await propriedade("Tarefas"));
await ev(`document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')[0].click()`);
check("marcar grava o [x] no arquivo", await esperar(() => arquivo("Leitura").includes("- [x] comprar farinha")));
check("e o resto do arquivo fica igual", arquivo("Leitura") === NOTA.replace("- [ ] comprar farinha", "- [x] comprar farinha"));
check("a contagem acompanha", (await propriedade("Tarefas"))?.startsWith("2 de 4"), await propriedade("Tarefas"));
await ev(`document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')[1].click()`);
check("desmarcar grava o [ ]", await esperar(() => arquivo("Leitura").includes("- [ ] lavar a louça")));
await ev(`document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')[3].click()`);
check("lista numerada também", await esperar(() => arquivo("Leitura").includes("1. [x] numerada")));
await sleep(1500); // o HTML do servidor volta com o estado novo
check("depois de recarregar, as caixas mostram o arquivo", JSON.stringify(await ev(`[...document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')].map(c => c.checked)`)) === "[true,false,false,true]");
// HTML velho (a linha não é mais uma tarefa): avisa, desfaz o clique e não grava nada
const antes = arquivo("Leitura");
await ev(`document.querySelectorAll('.nota-corpo li.task-list-item')[2].dataset.linha = '0'`);
await ev(`document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')[2].click()`);
await sleep(400);
check("linha que não confere: avisa", (await ev(`document.querySelector('#dialogo[open]')?.innerText ?? ''`)).includes("A nota mudou"));
check("…desfaz o clique e não grava", !(await ev(`document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')[2].checked`)) && arquivo("Leitura") === antes);
await ev(`document.querySelector('#dialogo[open] button')?.click()`);
await foto("leitura-tarefas");

fim();
rmSync(`${VAULT}/notas/Leitura.md`, { force: true });
