import type { Ref } from "vue";

interface UsePreviewZoomOptions {
  /** Solo se procesa zoom/drag/rueda si está habilitado. */
  enabled: Ref<boolean>;
  /** Se llama cuando el usuario interactúa (zoom > 1 o drag). */
  onInteract?: () => void;
  minZoom?: number;
  maxZoom?: number;
  dragThreshold?: number;
}

/** Zoom con Ctrl+rueda y pan por drag sobre un viewport. */
export function usePreviewZoom(
  viewportRef: Ref<HTMLElement | null>,
  options: UsePreviewZoomOptions,
) {
  const minZoom = options.minZoom ?? 1;
  const maxZoom = options.maxZoom ?? 4;
  const dragThreshold = options.dragThreshold ?? 4;

  const zoom = ref(1);
  const panX = ref(0);
  const panY = ref(0);
  const dragging = ref(false);

  const zoomPct = computed(() => Math.round(zoom.value * 100));

  const transformStyle = computed(() => {
    if (!options.enabled.value) return {};
    if (zoom.value === 1 && panX.value === 0 && panY.value === 0) return {};
    return {
      transform: `translate3d(${panX.value}px, ${panY.value}px, 0) scale(${zoom.value})`,
      transformOrigin: "0 0",
    };
  });

  let dragState: {
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null = null;
  let suppressNextClick = false;

  function clampPan(x: number, y: number, z: number) {
    if (z <= 1) return { x: 0, y: 0 };
    const vp = viewportRef.value;
    if (!vp) return { x, y };
    const minX = -vp.clientWidth * (z - 1);
    const minY = -vp.clientHeight * (z - 1);
    return {
      x: Math.min(0, Math.max(minX, x)),
      y: Math.min(0, Math.max(minY, y)),
    };
  }

  /** Re-clampa el pan (p. ej. si cambió el ancho del viewport). */
  function reclamp() {
    if (zoom.value <= 1) return;
    const clamped = clampPan(panX.value, panY.value, zoom.value);
    panX.value = clamped.x;
    panY.value = clamped.y;
  }

  function setZoom(nextRaw: number, originX?: number, originY?: number) {
    const prev = zoom.value;
    const next = Math.min(
      maxZoom,
      Math.max(minZoom, Math.round(nextRaw * 1000) / 1000),
    );
    if (next === prev) return;
    if (next > 1) options.onInteract?.();

    const vp = viewportRef.value;
    if (!vp || next <= 1) {
      zoom.value = next;
      panX.value = 0;
      panY.value = 0;
      return;
    }

    const ox = originX ?? vp.clientWidth / 2;
    const oy = originY ?? vp.clientHeight / 2;
    const contentX = (ox - panX.value) / prev;
    const contentY = (oy - panY.value) / prev;
    const clamped = clampPan(ox - contentX * next, oy - contentY * next, next);
    zoom.value = next;
    panX.value = clamped.x;
    panY.value = clamped.y;
  }

  function step(direction: 1 | -1) {
    setZoom(zoom.value * (direction > 0 ? 1.25 : 0.8));
  }

  function reset() {
    zoom.value = 1;
    panX.value = 0;
    panY.value = 0;
    dragging.value = false;
    dragState = null;
    suppressNextClick = false;
  }

  function onWheel(e: WheelEvent) {
    if (!options.enabled.value) return;
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();
    const vp = viewportRef.value;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const factor = Math.exp(-e.deltaY * 0.004);
    setZoom(zoom.value * factor, e.clientX - rect.left, e.clientY - rect.top);
  }

  function onPointerDown(e: PointerEvent) {
    if (!options.enabled.value || zoom.value <= 1) return;
    if (e.button !== 0 && e.button !== 1) return;
    if (e.button === 1) e.preventDefault();
    dragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: panX.value,
      startPanY: panY.value,
      moved: false,
    };
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.moved) {
      if (Math.hypot(dx, dy) < dragThreshold) return;
      dragState.moved = true;
      dragging.value = true;
      options.onInteract?.();
      viewportRef.value?.setPointerCapture?.(e.pointerId);
    }
    const clamped = clampPan(
      dragState.startPanX + dx,
      dragState.startPanY + dy,
      zoom.value,
    );
    panX.value = clamped.x;
    panY.value = clamped.y;
  }

  function endDrag(e: PointerEvent) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    if (dragState.moved) {
      suppressNextClick = true;
      setTimeout(() => {
        suppressNextClick = false;
      }, 0);
      if (viewportRef.value?.hasPointerCapture?.(e.pointerId)) {
        viewportRef.value.releasePointerCapture(e.pointerId);
      }
    }
    dragState = null;
    dragging.value = false;
  }

  /** Evita que un drag termine ciclando el voto de un asiento. */
  function onClickCapture(e: MouseEvent) {
    if (!suppressNextClick) return;
    suppressNextClick = false;
    e.stopPropagation();
    e.preventDefault();
  }

  return {
    zoom,
    zoomPct,
    dragging,
    transformStyle,
    minZoom,
    maxZoom,
    setZoom,
    step,
    reset,
    reclamp,
    onWheel,
    onPointerDown,
    onPointerMove,
    endDrag,
    onClickCapture,
  };
}
