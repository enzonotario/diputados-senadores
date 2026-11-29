<script setup lang="ts">
import {
  buildPoroteoCsv,
  defaultPoroteoCsvOptions,
  type PoroteoCsvDelimiter,
} from "@/utils/poroteoCsv";
import type { PoroteoMember, PoroteoVoto, PoroteoVotes } from "@/utils/poroteo";
import {
  buildPoroteoHtmlTable,
  buildPoroteoTsv,
  copyRichToClipboard,
  copyTextToClipboard,
  importPoroteoCsv,
  type PoroteoImportResult,
} from "@/utils/poroteoSheet";

/** Modal Importar / Copiar para la vista Excel del Poroteo. */
const props = defineProps<{
  members: PoroteoMember[];
  votes: PoroteoVotes;
  groupField: "bloque" | "partido";
  fileSlug: string;
}>();

const emit = defineEmits<{
  assign: [changes: Array<{ id: string; tipo: PoroteoVoto }>];
}>();

const open = defineModel<boolean>("open", { default: false });
const tab = defineModel<"importar" | "copiar">("tab", { default: "importar" });

const toast = useToast();

const tabItems = [
  { label: "Importar", icon: "i-lucide-upload", value: "importar" },
  { label: "Copiar", icon: "i-lucide-copy", value: "copiar" },
];

// --- Copiar ---
const delimiter = ref<PoroteoCsvDelimiter>(",");
const hasBanca = computed(() => props.members.some((m) => m.banca != null));
const csv = computed(() =>
  buildPoroteoCsv(props.members, props.votes, props.groupField, {
    ...defaultPoroteoCsvOptions(hasBanca.value),
    delimiter: delimiter.value,
    includeBom: false,
  }),
);

async function run(action: () => Promise<void>, fail: string) {
  try {
    await action();
  } catch (e: any) {
    toast.add({
      title: fail,
      description: e?.message || "Probá de nuevo.",
      color: "error",
    });
  }
}

const copyCsv = () =>
  run(async () => {
    await copyTextToClipboard(csv.value.content);
    toast.add({
      title: "CSV copiado",
      description: `${csv.value.rowCount} filas copiadas al portapapeles.`,
      color: "success",
    });
  }, "No se pudo copiar");

const copyRich = () =>
  run(async () => {
    await copyRichToClipboard(
      buildPoroteoHtmlTable(props.members, props.votes, props.groupField),
      buildPoroteoTsv(props.members, props.votes, props.groupField),
    );
    toast.add({
      title: "Copiado para Excel",
      description: "Pegalo en Excel o Sheets: conserva columnas y colores.",
      color: "success",
    });
  }, "No se pudo copiar");

function downloadCsv() {
  // BOM para que Excel respete tildes
  const blob = new Blob([`\uFEFF${csv.value.content}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${props.fileSlug}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// --- Importar ---
const text = ref("");
const fileInput = ref<HTMLInputElement | null>(null);

const parsed = computed<{
  result: PoroteoImportResult | null;
  error: string;
}>(() => {
  if (!text.value.trim()) return { result: null, error: "" };
  try {
    return { result: importPoroteoCsv(text.value, props.members), error: "" };
  } catch (e: any) {
    return { result: null, error: e?.message || "CSV inválido." };
  }
});

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) text.value = await file.text();
}

function applyImport() {
  const res = parsed.value.result;
  if (!res?.changes.length) return;
  emit("assign", res.changes);
  toast.add({
    title: "CSV importado",
    description: `${res.changes.length} votos asignados.`,
    color: "success",
  });
  text.value = "";
  open.value = false;
}

function setDelimiter(v: PoroteoCsvDelimiter) {
  delimiter.value = v;
}

function closeModal() {
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Importar / Copiar"
    description="Trabajá la planilla con CSV o texto de Excel."
    :ui="{ overlay: 'z-[80]', content: 'z-[80] sm:max-w-2xl' }"
  >
    <template #body>
      <div class="space-y-4">
        <UTabs
          v-model="tab"
          :items="tabItems"
          :content="false"
          variant="pill"
          color="neutral"
          size="sm"
          class="w-full"
        />

        <template v-if="tab === 'importar'">
          <p class="text-sm text-muted">
            Pegá el CSV o subí un archivo. Necesita encabezado con
            <strong>Voto</strong> y <strong>ID</strong> o
            <strong>Nombre</strong>. También sirve pegar desde Excel (tabs).
          </p>
          <UTextarea
            v-model="text"
            :rows="9"
            wrap="off"
            autoresize
            :maxrows="14"
            placeholder="Nombre,Voto&#10;Apellido, Nombre,A favor"
            class="w-full"
            :ui="{ base: 'font-mono text-xs' }"
            aria-label="CSV a importar"
          />
          <input
            ref="fileInput"
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain"
            class="hidden"
            @change="onFile"
          />
          <div class="flex flex-wrap items-center justify-between gap-2">
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-file-up"
              label="Elegir archivo"
              @click="fileInput?.click()"
            />
            <p v-if="parsed.error" class="text-xs text-error">
              {{ parsed.error }}
            </p>
            <p v-else-if="parsed.result" class="text-xs text-muted">
              {{ parsed.result.changes.length }} votos a asignar
              <template v-if="parsed.result.notFound.length">
                · {{ parsed.result.notFound.length }} sin coincidencia
              </template>
              <template v-if="parsed.result.invalid">
                · {{ parsed.result.invalid }} no reconocidos
              </template>
            </p>
          </div>
        </template>

        <template v-else>
          <div class="flex items-center justify-between gap-2">
            <p class="text-xs font-medium text-muted">
              CSV ({{ csv.rowCount }} filas): seleccioná y copiá, o usá los
              botones.
            </p>
            <div class="flex gap-1.5">
              <UButton
                v-for="sep in [
                  { label: 'Coma (,)', value: ',' },
                  { label: 'Punto y coma (;)', value: ';' },
                ] as const"
                :key="sep.value"
                size="xs"
                color="neutral"
                :variant="delimiter === sep.value ? 'solid' : 'outline'"
                :label="sep.label"
                @click="setDelimiter(sep.value)"
              />
            </div>
          </div>
          <UTextarea
            :model-value="csv.content"
            readonly
            wrap="off"
            :rows="12"
            class="w-full"
            :ui="{ base: 'font-mono text-xs' }"
            aria-label="CSV del poroteo"
            @focus="($event.target as HTMLTextAreaElement).select()"
          />
        </template>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-end gap-2">
        <template v-if="tab === 'importar'">
          <UButton
            color="neutral"
            variant="ghost"
            label="Cancelar"
            @click="closeModal"
          />
          <UButton
            color="primary"
            icon="i-lucide-upload"
            label="Importar"
            :disabled="!parsed.result?.changes.length"
            @click="applyImport"
          />
        </template>
        <template v-else>
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-download"
            label="Descargar .csv"
            @click="downloadCsv"
          />
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-table-2"
            label="Copiar para Excel"
            @click="copyRich"
          />
          <UButton
            color="primary"
            icon="i-lucide-copy"
            label="Copiar CSV"
            @click="copyCsv"
          />
        </template>
      </div>
    </template>
  </UModal>
</template>
