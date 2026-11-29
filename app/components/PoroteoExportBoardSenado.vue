<script setup lang="ts">
import type { HemicicloMember } from "@/components/HemicicloChart.vue";
import type { PoroteoVoto } from "@/utils/poroteo";
import type { PoroteoExportDesign } from "@/utils/poroteoExportDesign";
import { CHAMBERS } from "@/lib/chamber";

/**
 * Tablero del Senado (réplica del panel del recinto): logo + fecha, mapa de
 * bancas numeradas en 4 arcos, título + mayoría requerida y resultado.
 * Todo en un SVG (viewBox fijo) para que escale y se capture nítido.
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

const W = 1000;
const H = 560;
const FONT =
  'ui-sans-serif, system-ui, "Segoe UI", "Helvetica Neue", Arial, sans-serif';

// --- Paleta del tablero ---
const SEAT: Record<string, { fill: string; text: string }> = {
  afirmativo: { fill: "#5ee08a", text: "#06280f" },
  negativo: { fill: "#f2685f", text: "#3b0a07" },
  abstencion: { fill: "#2f55d4", text: "#ffffff" },
  indeciso: { fill: "#fbbf24", text: "#3a2a00" },
  ausente: { fill: "#6b7280", text: "#ffffff" },
};
const GREEN = "#5ee08a";
const RED = "#f2685f";
const CREAM = "#f5e6a3";

// --- Bancas: 4 arcos concéntricos (10, 16, 22, 24) numerados 1..72 ---
const ARCS = [
  { n: 10, r: 90 },
  { n: 16, r: 134 },
  { n: 22, r: 178 },
  { n: 24, r: 222 },
] as const;
const CX = 748;
const CY = 252;
const SEAT_W = 24;
const SEAT_H = 21;
/** Radio de la banca cuando se muestra la foto. */
const PHOTO_R = 12.5;
const usePhotos = computed(() => props.design.boardPhotos);
function hasPhoto(m: HemicicloMember | null): m is HemicicloMember {
  return !!m && usePhotos.value && !!m.foto;
}

type SeatSlot = {
  number: number;
  x: number;
  y: number;
  /** Rotación (°) tangente al arco. */
  rot: number;
  /** Ángulo (°) 180 = izquierda, 0 = derecha. */
  angle: number;
  r: number;
};

const slots: SeatSlot[] = (() => {
  const out: SeatSlot[] = [];
  let number = 1;
  for (const arc of ARCS) {
    for (let i = 0; i < arc.n; i++) {
      const theta = Math.PI - (i * Math.PI) / (arc.n - 1);
      let rot =
        (Math.atan2(-Math.cos(theta), -Math.sin(theta)) * 180) / Math.PI;
      if (rot > 90) rot -= 180;
      if (rot <= -90) rot += 180;
      out.push({
        number: number++,
        x: CX + arc.r * Math.cos(theta),
        y: CY - arc.r * Math.sin(theta),
        rot,
        angle: (theta * 180) / Math.PI,
        r: arc.r,
      });
    }
  }
  return out;
})();

/** Orden de ocupación: cuñas por bloque/partido, de izquierda a derecha. */
const slotOrder = [...slots].sort((a, b) => b.angle - a.angle || a.r - b.r);

function groupOf(m: HemicicloMember) {
  return (props.groupField === "bloque" ? m.bloque : m.partido) || "";
}

const orderedMembers = computed(() => {
  const sizes = new Map<string, number>();
  for (const m of props.members) {
    const g = groupOf(m);
    sizes.set(g, (sizes.get(g) ?? 0) + 1);
  }
  return [...props.members].sort(
    (a, b) =>
      (sizes.get(groupOf(b)) ?? 0) - (sizes.get(groupOf(a)) ?? 0) ||
      groupOf(a).localeCompare(groupOf(b), "es") ||
      String(a.apellido || a.nombreCompleto || a.id).localeCompare(
        String(b.apellido || b.nombreCompleto || b.id),
        "es",
      ),
  );
});

const seats = computed(() => {
  const list = orderedMembers.value;
  return slotOrder.map((slot, i) => ({
    slot,
    member: list[i] ?? null,
  }));
});

function seatColors(m: HemicicloMember | null) {
  if (!m) return { fill: "none", text: "#4b5563" };
  return SEAT[m.tipoVoto || "indeciso"] ?? SEAT.indeciso!;
}

// --- Fecha / hora (solo cliente: evita desfasaje SSR) ---
const now = ref<Date | null>(null);
onMounted(() => {
  now.value = new Date();
});
const dateLabel = computed(() => {
  if (!now.value) return "";
  const parts = new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now.value);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")}  ${get("hour")}:${get("minute")}`;
});

// --- Mayoría y resultado ---
const total = computed(() => props.members.length);
const required = computed(() => Math.floor(total.value / 2) + 1);
const result = computed(() => {
  const a = props.counts.afirmativo;
  const pending = props.counts.indeciso;
  if (a >= required.value) return { label: "APROBADO", color: GREEN };
  if (a + pending < required.value) return { label: "RECHAZADO", color: RED };
  return { label: "PENDIENTE", color: SEAT.indeciso!.fill };
});

const resultLines = computed(() => {
  const lines = [
    { label: "AFIRMATIVOS", value: props.counts.afirmativo, color: GREEN },
    { label: "NEGATIVOS", value: props.counts.negativo, color: RED },
    { label: "ABSTENCIONES", value: props.counts.abstencion, color: CREAM },
  ];
  if (props.counts.indeciso > 0) {
    lines.push({
      label: "INDECISOS",
      value: props.counts.indeciso,
      color: SEAT.indeciso!.fill,
    });
  }
  if (props.counts.ausente > 0) {
    lines.push({
      label: "AUSENTES",
      value: props.counts.ausente,
      color: "#9ca3af",
    });
  }
  return lines;
});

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
  props.design.showTitle ? wrap(title.value || "Poroteo", 24, 3) : [],
);
const editingTitle = computed(
  () => props.design.showTitle && props.interactive && !props.capturing,
);

const majorityLines = computed(() => [`MAYORÍA REQUERIDA: ${required.value}`]);
const majoritySub = "(MÁS 1/2 DE LOS MIEMBROS DEL CUERPO)";

function seatLabel(m: HemicicloMember | null) {
  if (!m) return "";
  const name = m.nombreCompleto || m.apellido || m.id;
  return `${name} — ${m.tipoVoto ?? ""}`;
}

function blurTarget(e: Event) {
  (e.target as HTMLInputElement).blur();
}

const logo = CHAMBERS.senadores.logoSrcDark2x || CHAMBERS.senadores.logoSrcDark;
</script>

<template>
  <svg
    :viewBox="`0 0 ${W} ${H}`"
    class="block h-auto w-full select-none"
    :font-family="FONT"
    role="img"
    aria-label="Tablero de votación del Senado"
  >
    <rect :width="W" :height="H" rx="10" fill="#000" />
    <!-- Logo + fecha -->
    <image
      :href="logo"
      x="34"
      y="60"
      width="200"
      height="148.6"
      preserveAspectRatio="xMidYMid meet"
    />
    <text
      x="368"
      y="120"
      text-anchor="middle"
      fill="#f3f4f6"
      font-size="26"
      font-weight="700"
      letter-spacing="1"
    >
      <tspan x="368" dy="0">{{ dateLabel.split("  ")[0] }}</tspan>
      <tspan x="368" dy="36">{{ dateLabel.split("  ")[1] }}</tspan>
    </text>

    <!-- Bancas -->
    <g>
      <g
        v-for="s in seats"
        :key="s.slot.number"
        :class="interactive && s.member ? 'cursor-pointer' : ''"
        @click="interactive && s.member && emit('select', { id: s.member.id })"
      >
        <title v-if="s.member">{{ seatLabel(s.member) }}</title>
        <template v-if="hasPhoto(s.member)">
          <clipPath :id="`board-seat-${s.slot.number}`">
            <circle :cx="s.slot.x" :cy="s.slot.y" :r="PHOTO_R" />
          </clipPath>
          <circle
            :cx="s.slot.x"
            :cy="s.slot.y"
            :r="PHOTO_R"
            :fill="seatColors(s.member).fill"
          />
          <image
            :href="s.member.foto!"
            :x="s.slot.x - PHOTO_R"
            :y="s.slot.y - PHOTO_R"
            :width="PHOTO_R * 2"
            :height="PHOTO_R * 2"
            preserveAspectRatio="xMidYMid slice"
            :clip-path="`url(#board-seat-${s.slot.number})`"
            pointer-events="none"
          />
          <circle
            v-if="design.showVoteTint"
            :cx="s.slot.x"
            :cy="s.slot.y"
            :r="PHOTO_R"
            :fill="seatColors(s.member).fill"
            fill-opacity="0.45"
            pointer-events="none"
          />
          <circle
            :cx="s.slot.x"
            :cy="s.slot.y"
            :r="PHOTO_R - 1"
            fill="none"
            :stroke="seatColors(s.member).fill"
            stroke-width="2.5"
            pointer-events="none"
          />
        </template>
        <template v-else>
          <rect
            :x="s.slot.x - SEAT_W / 2"
            :y="s.slot.y - SEAT_H / 2"
            :width="SEAT_W"
            :height="SEAT_H"
            rx="4"
            :fill="seatColors(s.member).fill"
            :stroke="s.member ? 'none' : '#374151'"
            stroke-width="1"
            :transform="`rotate(${s.slot.rot} ${s.slot.x} ${s.slot.y})`"
          />
          <text
            :x="s.slot.x"
            :y="s.slot.y"
            text-anchor="middle"
            dominant-baseline="central"
            font-size="11.5"
            font-weight="700"
            :fill="seatColors(s.member).text"
            pointer-events="none"
          >
            {{ s.slot.number }}
          </text>
        </template>
      </g>
      <!-- Presidencia -->
      <rect
        :x="CX - SEAT_W / 2"
        :y="CY - SEAT_H / 2"
        :width="SEAT_W"
        :height="SEAT_H"
        rx="4"
        fill="#e5e7eb"
      />
      <text
        :x="CX"
        :y="CY"
        text-anchor="middle"
        dominant-baseline="central"
        font-size="12"
        font-weight="700"
        fill="#111827"
      >
        P
      </text>
    </g>

    <!-- Título + mayoría -->
    <g fill="#f3f4f6" font-weight="700" text-anchor="middle">
      <template v-if="!editingTitle">
        <text
          v-for="(line, i) in titleLines"
          :key="`t-${i}`"
          x="252"
          :y="332 + i * 36"
          font-size="30"
          dominant-baseline="central"
        >
          {{ line }}
        </text>
      </template>
      <foreignObject v-else x="24" y="312" width="456" height="46">
        <input
          v-model="title"
          type="text"
          placeholder="POROTEO"
          aria-label="Título del poroteo"
          title="Clic para editar el título"
          class="size-full cursor-text rounded border-0 bg-transparent px-2 text-center font-bold uppercase text-gray-100 outline-none ring-0 transition placeholder:text-gray-500 hover:ring-2 hover:ring-white/30 focus:ring-2 focus:ring-primary"
          :style="{ fontFamily: FONT, fontSize: '30px' }"
          @focus="emit('title-focus')"
          @pointerdown.stop
          @keydown.enter="blurTarget"
          @keydown.escape.stop="blurTarget"
        />
      </foreignObject>

      <text
        v-for="(line, i) in majorityLines"
        :key="`m-${i}`"
        x="252"
        y="452"
        font-size="28"
        dominant-baseline="central"
      >
        {{ line }}
      </text>
      <text
        x="252"
        y="494"
        font-size="20"
        dominant-baseline="central"
        fill="#e5e7eb"
      >
        {{ majoritySub }}
      </text>
    </g>

    <!-- Resultado -->
    <g font-weight="700">
      <text
        x="748"
        y="312"
        text-anchor="middle"
        font-size="22"
        fill="#f3f4f6"
        dominant-baseline="central"
      >
        RESULTADO
      </text>
      <text
        x="748"
        y="364"
        text-anchor="middle"
        font-size="46"
        :fill="result.color"
        dominant-baseline="central"
      >
        {{ result.label }}
      </text>
      <g v-for="(line, i) in resultLines" :key="line.label">
        <text
          x="560"
          :y="424 + i * 28"
          font-size="25"
          :fill="line.color"
          dominant-baseline="central"
        >
          {{ line.label }}
        </text>
        <text
          x="936"
          :y="424 + i * 28"
          font-size="25"
          text-anchor="end"
          :fill="line.color"
          dominant-baseline="central"
        >
          {{ line.value }}
        </text>
      </g>
    </g>
  </svg>
</template>
