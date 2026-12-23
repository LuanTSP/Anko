"""Contrato da API de cards (revisão FSRS, lista e previsão)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class ResumoFila(BaseModel):
    pendentes: int  # vencidos agora
    novos: int  # novos que ainda cabem hoje
    aprendendo_em_breve: int  # em aprendizado nos próximos minutos
    revisados_hoje: int
    novos_hoje: int
    total: int
    novos_restantes: int  # limite diário de novos que sobra

    @classmethod
    def da_fila(cls, q) -> ResumoFila:
        """A partir do ``Queue`` de ``cards.servico.build_queue``."""
        return cls(
            pendentes=q.due,
            novos=q.new,
            aprendendo_em_breve=q.learning_ahead,
            revisados_hoje=q.reviewed_today,
            novos_hoje=q.new_today,
            total=q.total_cards,
            novos_restantes=q.new_limit_left,
        )


class Carta(BaseModel):
    id: str
    path: str
    titulo: str  # da nota
    tipo: str  # "revisão" | "novo" | "aprendendo"
    frente_html: str
    verso_html: str
    intervalos: dict[int, str]  # nota 1–4 -> quando volta ("10 min", "3 d")


class Fila(BaseModel):
    resumo: ResumoFila
    carta: Carta | None  # a próxima; None = nada para revisar agora


class CardItem(BaseModel):
    id: str
    path: str
    titulo: str
    frente: str  # texto cru (a seção de flashcards da nota casa pelo texto)
    verso: str
    frente_html: str
    verso_html: str
    linha: int
    estado: str  # "novo" | "aprendendo" | "revisão"
    pendente: bool
    vence: datetime | None
    quando: str  # "agora", "em 2 h", "atrasado 3 d", "—"
    repeticoes: int
    lapsos: int


class ListaCards(BaseModel):
    cards: list[CardItem]
    contagem: dict[str, int]  # todos, pendentes, novos, aprendendo, revisao (sem o filtro de estado)


class DiaPrevisao(BaseModel):
    rotulo: str  # "hoje", "amanhã", "qui 24/12"
    n: int


class Resposta(BaseModel):
    card_id: str
    nota: int = Field(ge=1, le=4)  # 1 De novo · 2 Difícil · 3 Bom · 4 Fácil
    ms: int | None = Field(default=None, ge=0)  # tempo até responder
