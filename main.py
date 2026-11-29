import argparse

from juego import Partida, leer_numero


def main():
    parser = argparse.ArgumentParser(description="Desmoche: juego de cartas para terminal")
    parser.add_argument("--semilla", type=int, default=None, help="semilla aleatoria opcional")
    args = parser.parse_args()

    try:
        print("=== DESMOCHE ===")
        cantidad = leer_numero("Número de jugadores (2-4): ", 2, 4)
        humanos = leer_numero(f"Jugadores humanos (1-{cantidad}): ", 1, cantidad)
        Partida(cantidad, humanos, args.semilla).jugar()
    except (EOFError, KeyboardInterrupt):
        print("\nPartida interrumpida.")


if __name__ == "__main__":
    main()
