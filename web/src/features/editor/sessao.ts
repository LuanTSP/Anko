// Sessão de edição de uma nota: guarda o texto e as tags que o usuário mudou e grava sozinha
// (~1 s depois de parar de digitar, ao sair da tela e ao fechar a página). Usada nos dois modos:
// no de leitura só as tags mudam. Se o arquivo mudou em outro lugar (409), pergunta o que fazer.
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { abrirDialogo } from "../../ui/dialogo";
import { chaveFonte, gravarFonte, gravarFonteNaSaida, useFonte, type Fonte } from "./consultas";

export type Status = "salvo" | "pendente" | "salvando" | "erro" | "conflito";
export const ESPERA_MS = 1000;
const REPETIR_ERRO_MS = 5000;

const mesmas = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

interface Estado {
  carregada: boolean;
  versao: string;
  corpo: string;
  tags: string[];
  salvoCorpo: string;
  salvoTags: string[];
  timer: number;
  gravando: boolean;
  deNovo: boolean;
  conflito: boolean;
}

const suja = (e: Estado) => e.corpo !== e.salvoCorpo || !mesmas(e.tags, e.salvoTags);

export interface Edicao {
  fonte: Fonte | undefined;
  status: Status;
  tags: string[];
  /** Muda quando o texto mostrado deve ser trocado por um de fora (carga, outro aparelho, conflito). */
  externo: { corpo: string; n: number };
  /** O texto atual da sessão (o editor nasce com ele ao voltar para a edição). */
  corpoAtual: () => string;
  definirCorpo: (corpo: string) => void;
  /** Troca o texto por fora do editor (seção Flashcards): o editor recebe o novo e grava já. */
  trocarCorpo: (corpo: string) => void;
  definirTags: (tags: string[]) => void;
  salvarAgora: () => void;
}

export function useEdicao(slug: string): Edicao {
  const qc = useQueryClient();
  const { data: fonte } = useFonte(slug);
  const [status, setStatus] = useState<Status>("salvo");
  const [tags, setTags] = useState<string[]>([]);
  const [externo, setExterno] = useState({ corpo: "", n: 0 });
  const e = useRef<Estado>({
    carregada: false,
    versao: "",
    corpo: "",
    tags: [],
    salvoCorpo: "",
    salvoTags: [],
    timer: 0,
    gravando: false,
    deNovo: false,
    conflito: false,
  });

  const carregar = useCallback((f: Fonte) => {
    const s = e.current;
    Object.assign(s, { carregada: true, versao: f.versao, corpo: f.corpo, salvoCorpo: f.corpo, tags: f.tags_yaml, salvoTags: f.tags_yaml });
    setTags(f.tags_yaml);
    setExterno((x) => ({ corpo: f.corpo, n: x.n + 1 }));
  }, []);

  // Primeira carga, ou a nota mudou em outro lugar sem nada pendente aqui: mostra a versão nova.
  useEffect(() => {
    const s = e.current;
    if (fonte && (!s.carregada || (fonte.versao !== s.versao && !suja(s) && !s.gravando))) carregar(fonte);
  }, [fonte, carregar]);

  const salvar = useCallback(async (): Promise<void> => {
    const s = e.current;
    window.clearTimeout(s.timer);
    if (!s.carregada || s.conflito || !suja(s)) return;
    if (s.gravando) {
      s.deNovo = true;
      return;
    }
    s.gravando = true;
    setStatus("salvando");
    const corpo = s.corpo;
    const novas = s.tags;
    try {
      const r = await gravarFonte(slug, { corpo, versao: s.versao, tags: mesmas(novas, s.salvoTags) ? null : novas });
      if ("conflito" in r) {
        s.conflito = true;
        setStatus("conflito");
        perguntarConflito(r.conflito);
        return;
      }
      Object.assign(s, { versao: r.ok.versao, salvoCorpo: corpo, salvoTags: novas });
      qc.setQueryData(chaveFonte(slug), r.ok);
      void qc.invalidateQueries({ queryKey: ["nota", slug] });
      setStatus(suja(s) ? "pendente" : "salvo");
    } catch {
      setStatus("erro");
      s.timer = window.setTimeout(() => void salvar(), REPETIR_ERRO_MS);
    } finally {
      s.gravando = false;
      if (s.deNovo) {
        s.deNovo = false;
        void salvar();
      }
    }

    function perguntarConflito(atual: Fonte) {
      abrirDialogo({
        titulo: "A nota mudou em outro lugar",
        texto: "Outro aparelho (ou programa) alterou esta nota depois que você começou a editar. Qual versão fica?",
        ok: "Manter a minha",
        cancelar: "Usar a do disco",
        acao: () => {
          s.conflito = false;
          s.versao = atual.versao; // grava a minha por cima da versão atual
          s.salvoCorpo = atual.corpo;
          s.salvoTags = atual.tags_yaml;
          void salvar();
        },
        aoCancelar: () => {
          s.conflito = false;
          carregar(atual);
          setStatus("salvo");
        },
      });
    }
  }, [slug, qc, carregar]);

  const agendar = useCallback(() => {
    const s = e.current;
    window.clearTimeout(s.timer);
    if (s.conflito) return;
    setStatus(suja(s) ? "pendente" : "salvo");
    s.timer = window.setTimeout(() => void salvar(), ESPERA_MS);
  }, [salvar]);

  const definirCorpo = useCallback(
    (corpo: string) => {
      e.current.corpo = corpo;
      agendar();
    },
    [agendar],
  );

  const trocarCorpo = useCallback(
    (corpo: string) => {
      e.current.corpo = corpo;
      setExterno((x) => ({ corpo, n: x.n + 1 }));
      void salvar();
    },
    [salvar],
  );

  const definirTags = useCallback(
    (novas: string[]) => {
      e.current.tags = novas;
      setTags(novas);
      void salvar(); // tag é uma ação pontual: grava já
    },
    [salvar],
  );

  // Saindo da tela (outra aba, outra nota) grava o pendente; fechando a página, com keepalive.
  useEffect(() => {
    const s = e.current;
    const naSaida = () => {
      if (!s.carregada || s.conflito || !suja(s)) return;
      gravarFonteNaSaida(slug, { corpo: s.corpo, versao: s.versao, tags: mesmas(s.tags, s.salvoTags) ? null : s.tags });
    };
    window.addEventListener("pagehide", naSaida);
    return () => {
      window.removeEventListener("pagehide", naSaida);
      void salvar();
    };
  }, [slug, salvar]);

  const corpoAtual = useCallback(() => e.current.corpo, []);
  return { fonte, status, tags, externo, corpoAtual, definirCorpo, trocarCorpo, definirTags, salvarAgora: () => void salvar() };
}
