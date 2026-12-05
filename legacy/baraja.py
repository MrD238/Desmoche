from dataclasses import dataclass
import random


@dataclass(frozen=True)
class Carta:
    valor: int
    palo: str

    @property
    def desmoche(self):
        return 2 if self.valor == 1 or self.valor >= 11 else 1

    def __str__(self):
        nombre = {1: "A", 11: "J", 12: "Q", 13: "K"}.get(self.valor, str(self.valor))
        return f"{nombre} de {self.palo}"


class Baraja:
    def __init__(self, azar: random.Random):
        self.azar = azar
        self.mazo = [
            Carta(valor, palo)
            for palo in ("corazones", "diamantes", "tréboles", "picas")
            for valor in range(1, 14)
        ]
        self.descarte = []
        self.azar.shuffle(self.mazo)

    def robar(self):
        if not self.mazo and self.descarte:
            self.mazo, self.descarte = self.descarte, []
            self.azar.shuffle(self.mazo)
        return self.mazo.pop() if self.mazo else None

    def descartar(self, carta):
        self.descarte.append(carta)
