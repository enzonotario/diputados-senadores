/**
 * Coordenadas del hemiciclo del Senado (PDF oficial "Ubicación en el Recinto 2026").
 * `banca` 0 = podio central; 1–72 = bancas del recinto.
 */
import layout from "@/data/senadores-recinto-layout.json";

export type SenadoresRecintoSeatCoord = {
  banca: number;
  x: number;
  y: number;
  r: number;
};

export const SENADORES_RECINTO_VIEWBOX = layout.viewBox as {
  width: number;
  height: number;
};

export const SENADORES_RECINTO_SEATS =
  layout.seats as SenadoresRecintoSeatCoord[];

export function senadoresRecintoSeatByBanca(
  banca: number,
): SenadoresRecintoSeatCoord | undefined {
  return SENADORES_RECINTO_SEATS.find((s) => s.banca === banca);
}
