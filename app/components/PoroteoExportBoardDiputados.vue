<script setup lang="ts">
import type { HemicicloMember } from "@/components/HemicicloChart.vue";
import type { PoroteoVoto } from "@/utils/poroteo";
import type { PoroteoExportDesign } from "@/utils/poroteoExportDesign";
import { CHAMBERS } from "@/lib/chamber";
import { RECINTO_SEATS, RECINTO_VIEWBOX } from "@/lib/diputados-recinto-layout";
import { POROTEO_DEFAULT_TITLE } from "@/utils/poroteo";

/**
 * Tablero de Diputados (réplica de la pantalla del recinto): encabezado con
 * logo, título (+ "Poroteo"), resultado y contadores; debajo el hemiciclo con las bancas
 * oficiales HCDN (`banca` → coordenadas). Todo en un SVG de viewBox fijo.
 */
const props = defineProps<{
  design: PoroteoExportDesign;
  members: HemicicloMember[];
  counts: Record<PoroteoVoto, number>;
  groupField: "bloque" | "partido";
  interactive?: boolean;
  capturing?: boolean;
}>();

const title = defineModel<string>("title", { default: "" });

const emit = defineEmits<{
  select: [member: { id: string }];
  "title-focus": [];
}>();

const W = 1200;
const SEAT_R = RECINTO_SEATS[1]?.r ?? 15.5;
/** Desplazamiento del hemiciclo dentro del tablero. */
const DX = (W - RECINTO_VIEWBOX.width) / 2;
const DY = 82;
const H = Math.ceil(RECINTO_VIEWBOX.height + DY - 40);

const FONT =
  'ui-sans-serif, system-ui, "Segoe UI", "Helvetica Neue", Arial, sans-serif';

const BG = "#2a3b4c";
const PANEL = "#324659";
const PANEL_STROKE = "#42596f";

const SEAT: Record<string, string> = {
  afirmativo: "#58c98a",
  negativo: "#e0605a",
  abstencion: "#4b95e0",
  indeciso: "#f5b82e",
  ausente: "#7c8794",
};
const GREEN = SEAT.afirmativo!;
const RED = SEAT.negativo!;
const BLUE = SEAT.abstencion!;

const logo = CHAMBERS.diputados.logoSrcDark2x || CHAMBERS.diputados.logoSrcDark;

// --- Bancas ---
const byBanca = computed(() => {
  const map = new Map<number, HemicicloMember>();
  for (const m of props.members) {
    if (m.banca == null || !Number.isFinite(Number(m.banca))) continue;
    const b = Number(m.banca);
    if (b < 1) continue;
    const prev = map.get(b);
    if (!prev || (!prev.bloque && m.bloque)) map.set(b, m);
  }
  return map;
});

const seats = computed(() =>
  RECINTO_SEATS.filter((s) => s.banca !== 0).map((s) => ({
    banca: s.banca,
    x: s.x + DX,
    y: s.y + DY,
    member: byBanca.value.get(s.banca) ?? null,
  })),
);
const podium = computed(() => {
  const s = RECINTO_SEATS.find((x) => x.banca === 0);
  return s ? { x: s.x + DX, y: s.y + DY } : null;
});

function colorOf(m: HemicicloMember | null) {
  if (!m) return "#3b4d5f";
  return SEAT[m.tipoVoto || "indeciso"] ?? SEAT.indeciso!;
}

const usePhotos = computed(() => props.design.boardPhotos);
function hasPhoto(m: HemicicloMember | null): m is HemicicloMember {
  return !!m && usePhotos.value && !!m.foto;
}

function seatLabel(m: HemicicloMember | null) {
  if (!m) return "";
  const name = m.nombreCompleto || m.apellido || m.id;
  return `${name} — ${m.tipoVoto ?? ""}`;
}

// --- Resultado y contadores ---
const result = computed(() => {
  const a = props.counts.afirmativo;
  const n = props.counts.negativo;
  const pending = props.counts.indeciso;
  if (a > n + pending) return { label: "AFIRMATIVO", color: GREEN };
  if (n > a + pending) return { label: "NEGATIVO", color: RED };
  if (pending === 0) return { label: "EMPATE", color: SEAT.indeciso! };
  return { label: "PENDIENTE", color: SEAT.indeciso! };
});

const votaron = computed(
  () =>
    props.counts.afirmativo + props.counts.negativo + props.counts.abstencion,
);
const noVotaron = computed(() => props.counts.indeciso + props.counts.ausente);

const counters = computed(() => [
  {
    label: "AFIRMATIVOS",
    value: props.counts.afirmativo,
    color: GREEN,
    x: 745,
  },
  { label: "NEGATIVOS", value: props.counts.negativo, color: RED, x: 818 },
  {
    label: "ABSTENCIONES",
    value: props.counts.abstencion,
    color: BLUE,
    x: 893,
  },
]);

// --- Título ---
function wrap(text: string, max: number, maxLines: number) {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1]!.slice(0, max - 1)}…`;
    return kept;
  }
  return lines;
}

const titleLines = computed(() =>
  props.design.showTitle
    ? wrap(title.value || POROTEO_DEFAULT_TITLE, 34, 3)
    : [],
);
const editingTitle = computed(
  () => props.design.showTitle && props.interactive && !props.capturing,
);

function blurTarget(e: Event) {
  (e.target as HTMLElement).blur();
}
</script>

<template>
  <svg
    :viewBox="`0 0 ${W} ${H}`"
    class="block h-auto w-full select-none"
    :font-family="FONT"
    role="img"
    aria-label="Tablero de votación de Diputados"
  >
    <rect :width="W" :height="H" rx="10" :fill="BG" />

    <!-- Encabezado -->
    <rect
      x="40"
      y="22"
      width="1120"
      height="104"
      rx="16"
      :fill="PANEL"
      :stroke="PANEL_STROKE"
      stroke-width="2"
    />
    <image
      :href="logo"
      x="58"
      y="42"
      width="92"
      height="69"
      preserveAspectRatio="xMidYMid meet"
    />

    <!-- Título -->
    <g fill="#f3f4f6" font-weight="700">
      <template v-if="!editingTitle">
        <text
          v-for="(line, i) in titleLines"
          :key="`t-${i}`"
          x="170"
          :y="48 + i * 21"
          font-size="16"
          dominant-baseline="central"
        >
          {{ line }}
        </text>
      </template>
      <foreignObject v-else x="164" y="34" width="340" height="70">
        <textarea
          v-model="title"
          rows="3"
          placeholder="TÍTULO DE LA LEY"
          aria-label="Título del poroteo"
          title="Clic para editar el título"
          class="size-full cursor-text resize-none rounded border-0 bg-transparent px-1.5 py-0.5 font-bold uppercase leading-[21px] text-gray-100 outline-none ring-0 transition placeholder:text-gray-400 hover:ring-2 hover:ring-white/30 focus:ring-2 focus:ring-primary"
          :style="{ fontFamily: FONT, fontSize: '16px' }"
          @focus="emit('title-focus')"
          @pointerdown.stop
          @keydown.enter.prevent="blurTarget"
          @keydown.escape.stop="blurTarget"
        />
      </foreignObject>
      <text
        x="170"
        y="112"
        font-size="13"
        font-weight="700"
        letter-spacing="1.5"
        fill="#c3ced9"
        dominant-baseline="central"
      >
        POROTEO
      </text>
    </g>

    <!-- Resultado -->
    <text
      x="602"
      y="74"
      text-anchor="middle"
      dominant-baseline="central"
      font-size="31"
      font-weight="800"
      letter-spacing="1"
      :fill="result.color"
    >
      {{ result.label }}
    </text>

    <!-- Contadores -->
    <g text-anchor="middle" font-weight="700">
      <g v-for="c in counters" :key="c.label">
        <text
          :x="c.x"
          y="66"
          font-size="26"
          dominant-baseline="central"
          :fill="c.color"
        >
          {{ c.value }}
        </text>
        <text
          :x="c.x"
          y="92"
          font-size="10"
          letter-spacing="0.5"
          dominant-baseline="central"
          :fill="c.color"
        >
          {{ c.label }}
        </text>
      </g>
    </g>

    <!-- Votaron / No votaron -->
    <g text-anchor="middle" fill="#ffffff" font-weight="800">
      <rect x="948" y="36" width="100" height="76" rx="8" fill="#2fa768" />
      <text x="998" y="68" font-size="30" dominant-baseline="central">
        {{ votaron }}
      </text>
      <text x="998" y="96" font-size="12" dominant-baseline="central">
        VOTARON
      </text>
      <rect x="1056" y="36" width="94" height="76" rx="8" fill="#d94c47" />
      <text x="1103" y="68" font-size="30" dominant-baseline="central">
        {{ noVotaron }}
      </text>
      <text x="1103" y="90" font-size="12" dominant-baseline="central">NO</text>
      <text x="1103" y="104" font-size="12" dominant-baseline="central">
        VOTARON
      </text>
    </g>

    <!-- Bancas -->
    <g>
      <g
        v-for="s in seats"
        :key="s.banca"
        :class="interactive && s.member ? 'cursor-pointer' : ''"
        @click="interactive && s.member && emit('select', { id: s.member.id })"
      >
        <title v-if="s.member">{{ seatLabel(s.member) }}</title>
        <template v-if="hasPhoto(s.member)">
          <clipPath :id="`dip-seat-${s.banca}`">
            <circle :cx="s.x" :cy="s.y" :r="SEAT_R" />
          </clipPath>
          <circle :cx="s.x" :cy="s.y" :r="SEAT_R" :fill="colorOf(s.member)" />
          <image
            :href="s.member.foto!"
            :x="s.x - SEAT_R"
            :y="s.y - SEAT_R"
            :width="SEAT_R * 2"
            :height="SEAT_R * 2"
            preserveAspectRatio="xMidYMid slice"
            :clip-path="`url(#dip-seat-${s.banca})`"
            pointer-events="none"
          />
          <circle
            v-if="design.showVoteTint"
            :cx="s.x"
            :cy="s.y"
            :r="SEAT_R"
            :fill="colorOf(s.member)"
            fill-opacity="0.45"
            pointer-events="none"
          />
          <circle
            :cx="s.x"
            :cy="s.y"
            :r="SEAT_R - 1.2"
            fill="none"
            :stroke="colorOf(s.member)"
            stroke-width="2.5"
            pointer-events="none"
          />
        </template>
        <template v-else>
          <circle
            :cx="s.x"
            :cy="s.y"
            :r="SEAT_R - 1.5"
            :fill="colorOf(s.member)"
            :fill-opacity="s.member ? 0.3 : 0.5"
            :stroke="colorOf(s.member)"
            :stroke-width="s.member ? 3.5 : 1.5"
          />
        </template>
      </g>
      <!-- Podio -->
      <circle
        v-if="podium"
        :cx="podium.x"
        :cy="podium.y"
        :r="SEAT_R * 0.6"
        fill="#e5e7eb"
        stroke="#94a3b8"
        stroke-width="2"
      />
    </g>
  </svg>
</template>
