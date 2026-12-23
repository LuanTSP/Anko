"""Contrato da API do grafo: um formato só para todas as visões."""

from __future__ import annotations

from pydantic import BaseModel


class No(BaseModel):
    id: str
    tipo: str  # "nota", "categoria" (visão categorias) ou "tag" (visão tags)
    rotulo: str
    grupo: int  # ilha (visão notas) ou cor (visão categorias); 0 = a maior
    slug: str | None = None  # só nós de nota
    categoria: str | None = None
    tags: list[str] = []


class Aresta(BaseModel):
    origem: str
    destino: str
    tipo: str = "link"  # "link" (nota–nota), "subcategoria", "contem" (nota → categoria), "marcada" (nota → tag)


class Grafo(BaseModel):
    visao: str
    nos: list[No]
    arestas: list[Aresta]
