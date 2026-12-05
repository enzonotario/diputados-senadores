export interface DiputadoComisionMeta {
  id: string;
  nombre: string;
  cargo: string;
}

export interface Diputado {
  id: string;
  nombre: string;
  apellido: string;
  nombreCompleto?: string;
  nombreSlug?: string;
  genero: string;
  provincia: string;
  meta?: {
    comisiones?: DiputadoComisionMeta[];
  };
  periodoMandato: {
    inicio: string;
    fin: string;
  };
  juramentoFecha: string;
  ceseFecha: string | null;
  bloque: string;
  periodoBloque: {
    inicio: string;
    fin: string;
  };
  foto: string;
  /** Banca física en el recinto HCDN (0–256). */
  banca?: number | null;
  /**
   * IDs HCDN de mandatos anteriores (reelección). La HCDN asigna un ID nuevo
   * por inscripción; `id` es el canónico (mandato más reciente).
   */
  idsAnteriores?: string[];
  /** Tramos nacionales en los últimos 12 meses (HCDN). */
  viajesUltimos12Meses?: number;
  estadisticas?: {
    totalVotaciones: number;
    presentismo: number;
    votosAfirmativos: number;
    votosNegativos: number;
    abstenciones: number;
    ausencias: number;
  };
  /** Conteos por período para presentismo scoped al filtro `?periodo=`. */
  estadisticasPorPeriodo?: Record<
    string,
    { totalVotaciones: number; ausencias: number; presentismo: number }
  >;
  actasDiputado?: MemberActaDiputado[];
  tipoVoto?: string;
}

export interface Voto {
  diputado: string;
  diputadoSlug?: string;
  diputadoObj?: Diputado;
  tipoVoto: string;
  imagen: string;
  videoDiscurso: string;
  /**
   * Banca que ocupaba el diputado cuando se votó (la API la congela por acta).
   * Ausente en actas anteriores al historial del recinto.
   */
  banca?: number | null;
}

export interface Acta {
  id: string;
  periodo: string;
  reunion: string;
  numeroActa: string;
  titulo: string;
  resultado: string;
  /** Timestamp de la votación. */
  fecha: string;
  /**
   * Día de sesión (`yyyy-MM-dd`) si la API lo expone; si no, se deriva de `fecha`.
   */
  fechaSesion?: string | null;
  presidente: string;
  /** Diputado resuelto desde `presidente` (para hemiciclo / links). */
  presidenteObj?: Diputado | null;
  votosAfirmativos: number;
  votosNegativos: number;
  abstenciones: number;
  ausentes: number;
  votos: Voto[];
  votoDiputado?: Voto;
  tipoVotoDiputado?: string;
  /** Línea de sesión del PDF (p. ej. "144° - Período Ordinario - …"). */
  sesion?: string | null;
  /** Nominal, etc. */
  votacion?: string | null;
  /** "Más de la mitad — Votos Emitidos". */
  mayoria?: string | null;
  baseMayoria?: string | null;
  tipoMayoria?: string | null;
  miembros?: number | null;
  presentes?: number | null;
  sinVotar?: number | null;
  ultModVer?: string | null;
}

/**
 * Acta embebida en `Diputado.actasDiputado`: resumen sin `votos` del recinto,
 * con el voto de ese diputado.
 */
export type MemberActaDiputado = Omit<
  Acta,
  "votos" | "numeroActa" | "presidente" | "presentes" | "miembros"
> &
  Partial<Pick<Acta, "votos" | "numeroActa" | "presidente">> & {
    proyecto?: string;
    descripcion?: string;
    presentes?: number | null;
    miembros?: number | null;
  };

export type SortDirection = "asc" | "desc";

export interface SortConfig {
  key: string;
  direction: SortDirection;
}

export interface FilterConfig {
  [key: string]: string | string[] | null | undefined;
}
