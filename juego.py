from dataclasses import dataclass, field
import random

from baraja import Baraja


@dataclass
class Jugador:
    nombre: str
    humano: bool
    mano: list = field(default_factory=list)


def leer_numero(mensaje, minimo, maximo):
    while True:
        try:
            numero = int(input(mensaje))
            if minimo <= numero <= maximo:
                return numero
        except ValueError:
            pass
        print(f"Introduce un número entre {minimo} y {maximo}.")


class Partida:
    MAX_TURNOS = 200

    def __init__(self, cantidad, humanos, semilla=None):
        self.azar = random.Random(semilla)
        self.baraja = Baraja(self.azar)
        self.jugadores = [
            Jugador(f"Jugador {i + 1}", i < humanos) for i in range(cantidad)
        ]
        for _ in range(5):
            for jugador in self.jugadores:
                jugador.mano.append(self.baraja.robar())

    def activos(self):
        return [jugador for jugador in self.jugadores if jugador.mano]

    def robar(self, jugador):
        carta = self.baraja.robar()
        if carta is not None:
            jugador.mano.append(carta)
        return carta

    def desmochar(self, atacante, objetivo, indice):
        carta = atacante.mano.pop(indice)
        self.baraja.descartar(carta)
        cantidad = min(carta.desmoche, len(objetivo.mano))
        for _ in range(cantidad):
            indice_rival = self.azar.randrange(len(objetivo.mano))
            self.baraja.descartar(objetivo.mano.pop(indice_rival))
        return carta, cantidad

    def recuperar(self, jugador, indice):
        self.baraja.descartar(jugador.mano.pop(indice))
        return self.robar(jugador)

    def mostrar_estado(self, turno, jugador):
        print(f"\n--- Turno {turno}: {jugador.nombre} ---")
        print(f"Mazo: {len(self.baraja.mazo)} | Descarte: {len(self.baraja.descarte)}")
        for otro in self.jugadores:
            tipo = "humano" if otro.humano else "IA"
            estado = f"{len(otro.mano)} cartas" if otro.mano else "eliminado"
            print(f"  {otro.nombre} ({tipo}): {estado}")

    def turno_humano(self, jugador):
        print("Tu mano:")
        for numero, carta in enumerate(jugador.mano, 1):
            print(f"  {numero}. {carta} (desmocha {carta.desmoche})")
        accion = leer_numero("1. Desmochar | 2. Recuperar: ", 1, 2)
        indice = leer_numero("Elige una carta: ", 1, len(jugador.mano)) - 1
        if accion == 2:
            carta = self.recuperar(jugador, indice)
            print(f"Descartas una carta y robas {carta}.")
            return

        rivales = [otro for otro in self.activos() if otro is not jugador]
        if len(rivales) == 1:
            objetivo = rivales[0]
        else:
            for numero, rival in enumerate(rivales, 1):
                print(f"  {numero}. {rival.nombre} ({len(rival.mano)} cartas)")
            objetivo = rivales[leer_numero("Elige un rival: ", 1, len(rivales)) - 1]
        carta, cantidad = self.desmochar(jugador, objetivo, indice)
        print(f"Juegas {carta}: {objetivo.nombre} descarta {cantidad} carta(s).")

    def turno_ia(self, jugador):
        indice = max(range(len(jugador.mano)), key=lambda i: jugador.mano[i].desmoche)
        rivales = [otro for otro in self.activos() if otro is not jugador]
        objetivo = max(rivales, key=lambda rival: len(rival.mano))
        carta, cantidad = self.desmochar(jugador, objetivo, indice)
        print(f"{jugador.nombre} juega {carta}: {objetivo.nombre} descarta {cantidad} carta(s).")

    def jugar(self):
        turno = 0
        indice = 0
        while len(self.activos()) > 1 and turno < self.MAX_TURNOS:
            jugador = self.jugadores[indice]
            indice = (indice + 1) % len(self.jugadores)
            if not jugador.mano:
                continue
            turno += 1
            self.mostrar_estado(turno, jugador)
            carta = self.robar(jugador)
            if carta is None:
                print("No quedan cartas para robar.")
            elif jugador.humano:
                print(f"Robas {carta}.")
            else:
                print(f"{jugador.nombre} roba una carta.")

            anteriores = self.activos()
            if jugador.humano:
                self.turno_humano(jugador)
            else:
                self.turno_ia(jugador)
            for anterior in anteriores:
                if not anterior.mano:
                    print(f"{anterior.nombre} queda eliminado.")

        activos = self.activos()
        if len(activos) == 1:
            print(f"\n¡Gana {activos[0].nombre}!")
        elif not activos:
            print("\nEmpate: no quedan jugadores con cartas.")
        else:
            print(f"\nEmpate: se alcanzó el límite de {self.MAX_TURNOS} turnos.")
