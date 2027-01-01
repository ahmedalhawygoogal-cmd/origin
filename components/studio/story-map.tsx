"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Image as ImageIcon,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { inputClass, textareaClass } from "@/components/ui/field";
import type { Character, Scene } from "@/lib/data";
import {
  MAX_MAP_IMAGE_BYTES,
  RELATION_PRESETS,
  createInitialStoryMap,
  estimateDataUrlBytes,
  loadLocalStoryMap,
  normalizeStoryMapImageUrl,
  reconcileStoryMap,
  saveLocalStoryMap,
  type RelationKind,
  type StoryMapData,
  type StoryMapNodePos,
  type StoryRelationship,
  type WorldPin,
} from "@/lib/data/story-map";
import {
  loadRemoteStoryMap,
  saveRemoteStoryMap,
} from "@/lib/data/supabase/story-map";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import styles from "./story-map.module.css";

type MapMode = "relations" | "pins";

interface DragState {
  kind: "node" | "pin";
  id: string;
  pointerId: number;
  moved: boolean;
  startX: number;
  startY: number;
  box: DOMRect;
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function relationColor(kind: RelationKind): string {
  return `var(--rel-${kind})`;
}

function clampCoord(value: number): number {
  return Math.round(Math.max(6, Math.min(94, value)) * 10) / 10;
}

const MAX_IMAGE_DIM = 1280;
const TARGET_IMAGE_BYTES = 350 * 1024;
const INITIAL_IMAGE_QUALITY = 0.78;

function safeImageUrl(raw: string): string | null {
  return normalizeStoryMapImageUrl(raw);
}

function formatImageSizeKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function encodeCanvasImage(
  canvas: HTMLCanvasElement,
  quality: number,
  preferWebp: boolean,
): string {
  if (preferWebp) {
    const webp = canvas.toDataURL("image/webp", quality);
    if (webp.startsWith("data:image/webp")) return webp;
  }
  return canvas.toDataURL("image/jpeg", quality);
}

async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new window.Image();
      img.decoding = "async";
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve(img);
        else reject(new Error("INVALID_IMAGE"));
      };
      img.onerror = () => reject(new Error("INVALID_IMAGE"));
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function compressBackgroundImage(
  file: File,
): Promise<{ dataUrl: string; bytes: number }> {
  if (file.type && !file.type.startsWith("image/")) {
    throw new Error("INVALID_IMAGE");
  }
  const img = await loadImageFromFile(file);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("CANVAS_UNAVAILABLE");

  const renderAtDim = (maxDim: number, useOpaqueBg: boolean) => {
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = Math.min(1, maxDim / longest);
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (useOpaqueBg) {
      ctx.fillStyle = "#181a20";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  };

  renderAtDim(MAX_IMAGE_DIM, false);
  const supportsWebp = canvas
    .toDataURL("image/webp", INITIAL_IMAGE_QUALITY)
    .startsWith("data:image/webp");

  const dims = [MAX_IMAGE_DIM, 1024, 800];
  const qualities = [INITIAL_IMAGE_QUALITY, 0.68, 0.58, 0.48];
  let bestUrl = "";
  let bestBytes = Number.POSITIVE_INFINITY;

  for (const dim of dims) {
    renderAtDim(dim, !supportsWebp);
    for (const quality of qualities) {
      const candidate = encodeCanvasImage(canvas, quality, supportsWebp);
      const bytes = estimateDataUrlBytes(candidate);
      if (bytes < bestBytes) {
        bestUrl = candidate;
        bestBytes = bytes;
      }
      if (bytes <= TARGET_IMAGE_BYTES) {
        return { dataUrl: candidate, bytes };
      }
    }
  }

  if (bestBytes > MAX_MAP_IMAGE_BYTES) {
    throw new Error("TOO_LARGE");
  }
  return { dataUrl: bestUrl, bytes: bestBytes };
}

export function StoryMap({
  projectId,
  characters,
  scenes,
}: {
  projectId: string;
  characters: Character[];
  scenes: Scene[];
}) {
  const [data, setData] = useState<StoryMapData | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<MapMode>("relations");
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [placingPin, setPlacingPin] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [showRelationForm, setShowRelationForm] = useState(false);
  const [editingRelId, setEditingRelId] = useState<string | null>(null);
  const [relTarget, setRelTarget] = useState("");
  const [relLabel, setRelLabel] = useState("حليف");
  const [relKind, setRelKind] = useState<RelationKind>("ally");
  const [showMapImageForm, setShowMapImageForm] = useState(false);
  const [mapUrlInput, setMapUrlInput] = useState("");
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dataRef = useRef<StoryMapData | null>(null);
  const charactersRef = useRef(characters);
  const scenesRef = useRef(scenes);
  const editedRef = useRef(false);
  const dragRef = useRef<DragState | null>(null);
  const remoteTimerRef = useRef<number | null>(null);
  const pendingRemoteRef = useRef<StoryMapData | null>(null);

  const persist = useCallback(
    (next: StoryMapData) => {
      editedRef.current = true;
      saveLocalStoryMap(projectId, next);
      pendingRemoteRef.current = next;
      if (remoteTimerRef.current !== null) {
        window.clearTimeout(remoteTimerRef.current);
      }
      remoteTimerRef.current = window.setTimeout(() => {
        remoteTimerRef.current = null;
        const payload = pendingRemoteRef.current;
        pendingRemoteRef.current = null;
        if (payload) void saveRemoteStoryMap(projectId, payload);
      }, 450);
    },
    [projectId],
  );

  useEffect(
    () => () => {
      if (remoteTimerRef.current !== null) {
        window.clearTimeout(remoteTimerRef.current);
        remoteTimerRef.current = null;
      }
      const payload = pendingRemoteRef.current;
      pendingRemoteRef.current = null;
      if (payload) void saveRemoteStoryMap(projectId, payload);
    },
    [projectId],
  );

  const updateData = useCallback(
    (updater: (prev: StoryMapData) => StoryMapData) => {
      const prev = dataRef.current;
      if (!prev) return;
      const next = updater(prev);
      if (next === prev) return;
      dataRef.current = next;
      setData(next);
      persist(next);
    },
    [persist],
  );

  const liveUpdate = useCallback(
    (updater: (prev: StoryMapData) => StoryMapData) => {
      const prev = dataRef.current;
      if (!prev) return;
      const next = updater(prev);
      if (next === prev) return;
      dataRef.current = next;
      setData(next);
    },
    [],
  );

  useEffect(() => {
    charactersRef.current = characters;
  }, [characters]);

  useEffect(() => {
    scenesRef.current = scenes;
  }, [scenes]);

  // Clear a stuck drag even when pointer capture fails and the pointer is
  // released outside the node or pin element.
  useEffect(() => {
    const finishDrag = () => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      setDragId(null);
      if (drag.moved && dataRef.current) persist(dataRef.current);
    };
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    window.addEventListener("blur", finishDrag);
    return () => {
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
      window.removeEventListener("blur", finishDrag);
    };
  }, [persist]);

  // Load localStorage first so the map works instantly, then try Supabase.
  useEffect(() => {
    let cancelled = false;
    editedRef.current = false;
    const list = charactersRef.current;
    const sceneList = scenesRef.current;
    const local = loadLocalStoryMap(projectId);
    const initial = reconcileStoryMap(
      local ?? createInitialStoryMap(list),
      list,
      sceneList,
    );
    dataRef.current = initial;
    setData(initial);
    setMapUrlInput(
      initial.mapImageUrl && !initial.mapImageUrl.startsWith("data:")
        ? initial.mapImageUrl
        : "",
    );
    setReady(true);
    saveLocalStoryMap(projectId, initial);

    void (async () => {
      const remote = await loadRemoteStoryMap(projectId);
      if (cancelled) return;
      // Do not overwrite edits made while the remote read was in flight.
      if (editedRef.current) return;
      if (remote) {
        const next = reconcileStoryMap(
          remote,
          charactersRef.current,
          scenesRef.current,
        );
        dataRef.current = next;
        setData(next);
        setMapUrlInput(
          next.mapImageUrl && !next.mapImageUrl.startsWith("data:")
            ? next.mapImageUrl
            : "",
        );
        saveLocalStoryMap(projectId, next);
      } else if (local) {
        await saveRemoteStoryMap(projectId, initial);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Keep nodes and references in sync when characters or scenes change.
  useEffect(() => {
    const current = dataRef.current;
    if (!current) return;
    const next = reconcileStoryMap(current, characters, scenes);
    if (next === current) return;
    dataRef.current = next;
    setData(next);
    saveLocalStoryMap(projectId, next);
    void saveRemoteStoryMap(projectId, next);
  }, [characters, scenes, projectId]);

  const selectedCharacter = useMemo(
    () =>
      selectedCharacterId
        ? characters.find((character) => character.id === selectedCharacterId) ?? null
        : null,
    [characters, selectedCharacterId],
  );

  const selectedPin = useMemo(
    () =>
      selectedPinId && data
        ? data.pins.find((pin) => pin.id === selectedPinId) ?? null
        : null,
    [data, selectedPinId],
  );

  const otherCharacters = useMemo(
    () =>
      selectedCharacter
        ? characters.filter((character) => character.id !== selectedCharacter.id)
        : [],
    [characters, selectedCharacter],
  );

  const characterScenes = useMemo(() => {
    const result = new Map<string, Scene[]>();
    for (const character of characters) {
      result.set(
        character.id,
        scenes.filter((scene) =>
          scene.blocks.some(
            (block) =>
              block.character_id === character.id ||
              (!block.character_id && block.speaker_name === character.name),
          ),
        ),
      );
    }
    return result;
  }, [characters, scenes]);

  const renderedRelations = useMemo(() => {
    if (!data) return [];
    const list: {
      rel: StoryRelationship;
      a: StoryMapNodePos;
      b: StoryMapNodePos;
    }[] = [];
    for (const rel of data.relationships) {
      const a = data.nodes[rel.from];
      const b = data.nodes[rel.to];
      if (a && b) list.push({ rel, a, b });
    }
    const pairSeen = new Map<string, number>();
    return list.map((item) => {
      const pairKey = [item.rel.from, item.rel.to].sort().join("|");
      const duplicateIndex = pairSeen.get(pairKey) ?? 0;
      pairSeen.set(pairKey, duplicateIndex + 1);
      return {
        ...item,
        midX: (item.a.x + item.b.x) / 2,
        midY: (item.a.y + item.b.y) / 2,
        duplicateIndex,
      };
    });
  }, [data]);

  const connectedIds = useMemo(() => {
    if (!selectedCharacterId || !data) return null;
    const ids = new Set<string>([selectedCharacterId]);
    for (const rel of data.relationships) {
      if (rel.from === selectedCharacterId) ids.add(rel.to);
      else if (rel.to === selectedCharacterId) ids.add(rel.from);
    }
    return ids;
  }, [data, selectedCharacterId]);

  const selectedRelations = useMemo(() => {
    if (!selectedCharacter || !data) return [];
    return data.relationships.filter(
      (rel) =>
        rel.from === selectedCharacter.id || rel.to === selectedCharacter.id,
    );
  }, [data, selectedCharacter]);

  const selectNode = useCallback((id: string) => {
    setSelectedCharacterId(id);
    setSelectedPinId(null);
    setShowRelationForm(false);
    setEditingRelId(null);
  }, []);

  const selectPin = useCallback((id: string) => {
    setSelectedPinId(id);
    setSelectedCharacterId(null);
    setPlacingPin(false);
  }, []);

  function beginDrag(
    event: ReactPointerEvent<HTMLButtonElement>,
    kind: "node" | "pin",
    id: string,
  ) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    dragRef.current = {
      kind,
      id,
      pointerId: event.pointerId,
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      box,
    };
    if (kind === "node") {
      selectNode(id);
    } else {
      selectPin(id);
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture can fail on synthetic events.
    }
    event.stopPropagation();
  }

  function moveDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      setDragId(drag.id);
    }
    const x = clampCoord(
      ((event.clientX - drag.box.left) / drag.box.width) * 100,
    );
    const y = clampCoord(
      ((event.clientY - drag.box.top) / drag.box.height) * 100,
    );
    if (drag.kind === "node") {
      liveUpdate((prev) => ({
        ...prev,
        nodes: { ...prev.nodes, [drag.id]: { x, y } },
      }));
    } else {
      liveUpdate((prev) => ({
        ...prev,
        pins: prev.pins.map((pin) =>
          pin.id === drag.id ? { ...pin, x, y } : pin,
        ),
      }));
    }
  }

  function endDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragId(null);
    if (drag.moved && dataRef.current) {
      persist(dataRef.current);
    }
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release failures.
    }
    event.stopPropagation();
  }

  function handleCanvasClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (mode !== "pins" || !placingPin) return;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    const x = ((event.clientX - box.left) / box.width) * 100;
    const y = ((event.clientY - box.top) / box.height) * 100;
    const nextPin: WorldPin = {
      id: makeId("pin"),
      x: clampCoord(x),
      y: clampCoord(y),
      name: "",
      note: "",
      characterIds: [],
      sceneIds: [],
    };
    updateData((prev) => ({ ...prev, pins: [...prev.pins, nextPin] }));
    setSelectedPinId(nextPin.id);
    setSelectedCharacterId(null);
    setPlacingPin(false);
  }

  function updatePinField(
    pinId: string,
    patch: Partial<Pick<WorldPin, "name" | "note">>,
  ) {
    updateData((prev) => ({
      ...prev,
      pins: prev.pins.map((pin) =>
        pin.id === pinId ? { ...pin, ...patch } : pin,
      ),
    }));
  }

  function togglePinCharacter(pinId: string, characterId: string) {
    updateData((prev) => ({
      ...prev,
      pins: prev.pins.map((pin) =>
        pin.id === pinId
          ? {
              ...pin,
              characterIds: pin.characterIds.includes(characterId)
                ? pin.characterIds.filter((id) => id !== characterId)
                : [...pin.characterIds, characterId],
            }
          : pin,
      ),
    }));
  }

  function togglePinScene(pinId: string, sceneId: string) {
    updateData((prev) => ({
      ...prev,
      pins: prev.pins.map((pin) =>
        pin.id === pinId
          ? {
              ...pin,
              sceneIds: pin.sceneIds.includes(sceneId)
                ? pin.sceneIds.filter((id) => id !== sceneId)
                : [...pin.sceneIds, sceneId],
            }
          : pin,
      ),
    }));
  }

  function deletePin(pinId: string) {
    updateData((prev) => ({
      ...prev,
      pins: prev.pins.filter((pin) => pin.id !== pinId),
    }));
    setSelectedPinId((current) => (current === pinId ? null : current));
  }

  function openAddRelation() {
    setEditingRelId(null);
    setRelTarget(otherCharacters[0]?.id ?? "");
    setRelLabel("حليف");
    setRelKind("ally");
    setShowRelationForm(true);
  }

  function openEditRelation(rel: StoryRelationship) {
    if (!selectedCharacter) return;
    const otherId = rel.from === selectedCharacter.id ? rel.to : rel.from;
    setEditingRelId(rel.id);
    setRelTarget(otherId);
    setRelLabel(rel.label);
    setRelKind(rel.kind);
    setShowRelationForm(true);
  }

  function submitRelation() {
    if (!selectedCharacter) return;
    const target = relTarget;
    const label = relLabel.trim();
    if (!target || !label || target === selectedCharacter.id) return;
    if (editingRelId) {
      const editId = editingRelId;
      updateData((prev) => ({
        ...prev,
        relationships: prev.relationships.map((rel) =>
          rel.id === editId
            ? {
                ...rel,
                from: selectedCharacter.id,
                to: target,
                label,
                kind: relKind,
              }
            : rel,
        ),
      }));
    } else {
      const nextRel: StoryRelationship = {
        id: makeId("rel"),
        from: selectedCharacter.id,
        to: target,
        label,
        kind: relKind,
      };
      updateData((prev) => ({
        ...prev,
        relationships: [...prev.relationships, nextRel],
      }));
    }
    setShowRelationForm(false);
    setEditingRelId(null);
  }

  async function handleMapFileChange(file: File | null) {
    if (!file) return;
    setImageError(null);
    setUploadingImage(true);
    try {
      const { dataUrl } = await compressBackgroundImage(file);
      updateData((prev) => ({ ...prev, mapImageUrl: dataUrl }));
      setMapUrlInput("");
    } catch (error) {
      if (error instanceof Error && error.message === "TOO_LARGE") {
        setImageError(
          "الصورة لا تزال أكبر من 1 ميجابايت بعد الضغط. جرّب صورة أصغر.",
        );
      } else {
        setImageError("تعذّر قراءة الصورة. اختر ملف صورة صالحًا.");
      }
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function applyMapImage() {
    const trimmed = mapUrlInput.trim();
    if (!trimmed) {
      setImageError(null);
      setShowMapImageForm(false);
      return;
    }
    const url = safeImageUrl(trimmed);
    if (!url) {
      setImageError("أدخل رابط صورة صالحًا يبدأ بـ https://");
      return;
    }
    setImageError(null);
    updateData((prev) => ({ ...prev, mapImageUrl: url }));
    setShowMapImageForm(false);
  }

  function removeMapImage() {
    setImageError(null);
    setMapUrlInput("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    updateData((prev) => ({ ...prev, mapImageUrl: null }));
  }

  if (!ready || !data) {
    return (
      <div className="rounded-2xl border border-line bg-surface px-4 py-10 text-center text-sm text-muted">
        جارٍ تجهيز الخريطة…
      </div>
    );
  }

  const linkedScenes = selectedCharacter
    ? characterScenes.get(selectedCharacter.id) ?? []
    : [];

  return (
    <div className="space-y-3" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => {
              setMode("relations");
              setPlacingPin(false);
            }}
            aria-pressed={mode === "relations"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors",
              mode === "relations"
                ? "bg-accent text-accent-fg"
                : "text-muted hover:text-ink",
            )}
          >
            <Users className="h-3.5 w-3.5" />
            خريطة العلاقات
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("pins");
              setSelectedCharacterId(null);
              setShowRelationForm(false);
            }}
            aria-pressed={mode === "pins"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors",
              mode === "pins"
                ? "bg-accent text-accent-fg"
                : "text-muted hover:text-ink",
            )}
          >
            <MapPin className="h-3.5 w-3.5" />
            خريطة المواقع
          </button>
        </div>

        {mode === "relations" ? (
          <span className="text-[11px] text-muted">
            {characters.length > 0
              ? `${characters.length} شخصيات`
              : "لا توجد شخصيات"}
          </span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant={placingPin ? "primary" : "secondary"}
              onClick={() => {
                setSelectedPinId(null);
                setPlacingPin((prev) => !prev);
              }}
            >
              <MapPin className="h-3.5 w-3.5" />
              {placingPin ? "اضغط على الخريطة" : "إضافة موقع"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowMapImageForm((prev) => !prev)}
              aria-expanded={showMapImageForm}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              الخلفية
            </Button>
          </div>
        )}
      </div>

      {mode === "pins" && showMapImageForm ? (
        <div
          className={cn(
            "rounded-2xl border border-line bg-surface p-3",
            styles.bgPanel,
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              void handleMapFileChange(file);
            }}
          />

          <div className={styles.bgPrimaryRow}>
            <Button
              size="sm"
              variant="primary"
              disabled={uploadingImage}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              {uploadingImage ? "جارٍ تجهيز الصورة…" : "رفع صورة من الجهاز"}
            </Button>
            {data.mapImageUrl ? (
              <Button size="sm" variant="ghost" onClick={removeMapImage}>
                إزالة الخلفية
              </Button>
            ) : null}
          </div>

          {data.mapImageUrl ? (
            <div className={styles.bgPreviewRow}>
              <span
                className={styles.bgThumb}
                style={{
                  backgroundImage: `url(${JSON.stringify(data.mapImageUrl)})`,
                }}
                aria-hidden="true"
              />
              <span className={styles.bgMeta}>
                {data.mapImageUrl.startsWith("data:")
                  ? `صورة مرفوعة (${formatImageSizeKb(estimateDataUrlBytes(data.mapImageUrl))})`
                  : "صورة عبر رابط"}
              </span>
            </div>
          ) : null}

          <div className={styles.bgDivider}>
            <label
              htmlFor="story-map-image"
              className="mb-1.5 block text-[11.5px] font-bold text-muted"
            >
              أو ألصق رابط صورة (اختياري)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="story-map-image"
                dir="ltr"
                value={mapUrlInput}
                onChange={(event) => {
                  setMapUrlInput(event.target.value);
                  if (imageError) setImageError(null);
                }}
                placeholder="https://…"
                className={cn(inputClass, "min-w-0 flex-1 text-[12px]")}
              />
              <Button size="sm" variant="secondary" onClick={applyMapImage}>
                تطبيق
              </Button>
            </div>
          </div>

          {imageError ? (
            <p className="text-[11px] font-bold text-danger" role="alert">
              {imageError}
            </p>
          ) : null}
        </div>
      ) : null}

      <div
        ref={canvasRef}
        className={styles.canvas}
        data-mode={mode}
        data-placing={mode === "pins" && placingPin ? "true" : "false"}
        onClick={handleCanvasClick}
      >
        {data.mapImageUrl ? (
          <div
            className={styles.mapImage}
            style={{
              backgroundImage: `url(${JSON.stringify(data.mapImageUrl)})`,
            }}
            aria-hidden="true"
          />
        ) : null}

        {mode === "relations" ? (
          characters.length > 0 ? (
            <>
              <svg className={styles.lines} aria-hidden="true">
                {renderedRelations.map(({ rel, a, b }) => {
                  const dim = Boolean(
                    selectedCharacterId &&
                      rel.from !== selectedCharacterId &&
                      rel.to !== selectedCharacterId,
                  );
                  return (
                    <line
                      key={rel.id}
                      x1={`${a.x}%`}
                      y1={`${a.y}%`}
                      x2={`${b.x}%`}
                      y2={`${b.y}%`}
                      strokeWidth={2}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      style={{
                        stroke: relationColor(rel.kind),
                        opacity: dim ? 0.18 : 0.62,
                        transition: "opacity 160ms ease",
                      }}
                    />
                  );
                })}
              </svg>

              {renderedRelations.map(
                ({ rel, midX, midY, duplicateIndex }) => {
                  const dim = Boolean(
                    selectedCharacterId &&
                      rel.from !== selectedCharacterId &&
                      rel.to !== selectedCharacterId,
                  );
                  return (
                    <span
                      key={`label-${rel.id}`}
                      className={styles.edgeLabel}
                      style={{
                        left: `${midX}%`,
                        top: `calc(${midY}% + ${duplicateIndex * 16}px)`,
                        opacity: dim ? 0.25 : 1,
                      }}
                      dir="rtl"
                    >
                      <span
                        className={styles.edgeDot}
                        style={{ backgroundColor: relationColor(rel.kind) }}
                        aria-hidden="true"
                      />
                      {rel.label}
                    </span>
                  );
                },
              )}

              {characters.map((character) => {
                const pos = data.nodes[character.id];
                if (!pos) return null;
                const isSelected = selectedCharacterId === character.id;
                const isDim = Boolean(
                  connectedIds && !connectedIds.has(character.id),
                );
                return (
                  <button
                    key={character.id}
                    type="button"
                    className={styles.node}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    data-role={character.role}
                    data-selected={isSelected ? "true" : "false"}
                    data-dragging={dragId === character.id ? "true" : "false"}
                    data-dim={isDim ? "true" : "false"}
                    aria-label={`${character.name || "شخصية"} — ${t(`bible.role.${character.role}`)}`}
                    title={character.name}
                    onPointerDown={(event) => beginDrag(event, "node", character.id)}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onClick={(event) => {
                      event.stopPropagation();
                      selectNode(character.id);
                    }}
                  >
                    <span className={styles.nodeName}>
                      {character.name || "شخصية"}
                    </span>
                    <span className={styles.nodeRole}>
                      {t(`bible.role.${character.role}`)}
                    </span>
                  </button>
                );
              })}
            </>
          ) : (
            <div className={styles.emptyOverlay}>
              <div
                className={cn(
                  "max-w-[260px] rounded-2xl border border-dashed border-line bg-surface/95 px-4 py-3 text-[12px] leading-relaxed text-muted",
                  styles.emptyCard,
                )}
              >
                <p>
                  لا توجد شخصيات بعد. أضف شخصيات من دليل القصة ثم ارجع إلى
                  الخريطة.
                </p>
                <Link
                  href={`/p/${projectId}/bible`}
                  prefetch
                  className="mt-2 inline-flex items-center rounded-full border border-line px-3 py-1 text-[11.5px] font-bold text-ink hover:bg-paper-2"
                >
                  افتح دليل القصة
                </Link>
              </div>
            </div>
          )
        ) : (
          <>
            {data.pins.map((pin, index) => {
              const isSelected = selectedPinId === pin.id;
              return (
                <button
                  key={pin.id}
                  type="button"
                  className={styles.pin}
                  style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                  data-selected={isSelected ? "true" : "false"}
                  data-dragging={dragId === pin.id ? "true" : "false"}
                  aria-label={
                    pin.name.trim()
                      ? `موقع ${index + 1}: ${pin.name}`
                      : `موقع ${index + 1}`
                  }
                  title={pin.name.trim() || `موقع ${index + 1}`}
                  onPointerDown={(event) => beginDrag(event, "pin", pin.id)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onClick={(event) => {
                    event.stopPropagation();
                    selectPin(pin.id);
                  }}
                >
                  <span className={styles.pinNumber}>{index + 1}</span>
                  {pin.name.trim() ? (
                    <span className={styles.pinLabel}>{pin.name}</span>
                  ) : null}
                </button>
              );
            })}
            {data.pins.length === 0 ? (
              <div className={styles.emptyOverlay}>
                <div className="rounded-2xl border border-dashed border-line bg-surface/95 px-4 py-3 text-[12px] leading-relaxed text-muted">
                  لا توجد مواقع بعد. اضغط «إضافة موقع» ثم اختر مكانه على الخريطة.
                </div>
              </div>
            ) : null}
          </>
        )}

        {mode === "relations" && selectedCharacter ? (
          <div
            className={styles.sheet}
            role="dialog"
            aria-label={`تفاصيل ${selectedCharacter.name || "الشخصية"}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2
                  dir="auto"
                  className="bidi truncate font-manga text-[17px] leading-tight text-ink"
                >
                  {selectedCharacter.name || "شخصية"}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone="muted">
                    {t(`bible.role.${selectedCharacter.role}`)}
                  </Badge>
                  <span className="text-[11px] text-muted">
                    {linkedScenes.length} مشاهد مرتبطة
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCharacterId(null)}
                aria-label={t("common.close")}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-paper text-ink hover:bg-paper-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p
              dir="auto"
              className={cn(
                "bidi mt-2 text-[12.5px] leading-relaxed text-muted",
                selectedCharacter.bio ? "line-clamp-3" : "italic",
              )}
            >
              {selectedCharacter.bio || "لا توجد نبذة بعد."}
            </p>

            {linkedScenes.length > 0 ? (
              <div className="mt-2.5">
                <p className="mb-1 text-[11px] font-bold text-muted">
                  مشاهد مرتبطة
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {linkedScenes.map((scene, index) => (
                    <Link
                      key={scene.id}
                      href={`/p/${projectId}/scene/${scene.id}`}
                      className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-accent/60"
                    >
                      <span className="truncate">
                        {scene.title || `مشهد ${index + 1}`}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}

            <Link
              href={`/p/${projectId}/bible`}
              prefetch
              className="mt-2.5 inline-flex items-center gap-1.5 text-[11.5px] font-bold text-accent hover:underline"
            >
              <Pencil className="h-3 w-3" />
              تعديل الشخصية في دليل القصة
            </Link>

            <div className="mt-3 border-t border-line pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11.5px] font-bold text-muted">العلاقات</p>
                <button
                  type="button"
                  disabled={otherCharacters.length === 0}
                  onClick={openAddRelation}
                  className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11px] font-bold text-ink hover:border-accent/60 disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" />
                  إضافة علاقة
                </button>
              </div>

              {selectedRelations.length === 0 && !showRelationForm ? (
                <p className="mt-2 text-[11.5px] text-muted">
                  {otherCharacters.length === 0
                    ? "أضف شخصية أخرى أولًا لتكوين علاقة."
                    : "لا توجد علاقات لهذه الشخصية بعد."}
                </p>
              ) : null}

              {selectedRelations.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {selectedRelations.map((rel) => {
                    const otherId =
                      rel.from === selectedCharacter.id ? rel.to : rel.from;
                    const other = characters.find(
                      (character) => character.id === otherId,
                    );
                    return (
                      <li
                        key={rel.id}
                        className="flex items-center gap-1.5 rounded-xl border border-line bg-paper-2/50 px-2.5 py-1.5"
                      >
                        <span
                          className={styles.edgeDot}
                          style={{ backgroundColor: relationColor(rel.kind) }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] font-bold text-ink">
                            {rel.label}
                          </p>
                          <p
                            dir="auto"
                            className="bidi truncate text-[10.5px] text-muted"
                          >
                            {other?.name || "شخصية محذوفة"}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="تعديل العلاقة"
                          title="تعديل العلاقة"
                          onClick={() => openEditRelation(rel)}
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="حذف العلاقة"
                          title="حذف العلاقة"
                          onClick={() => {
                            updateData((prev) => ({
                              ...prev,
                              relationships: prev.relationships.filter(
                                (item) => item.id !== rel.id,
                              ),
                            }));
                            if (editingRelId === rel.id) {
                              setShowRelationForm(false);
                              setEditingRelId(null);
                            }
                          }}
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {showRelationForm ? (
                <div className="mt-2.5 space-y-2 rounded-xl border border-line bg-paper-2/40 p-2.5">
                  <select
                    value={relTarget}
                    onChange={(event) => setRelTarget(event.target.value)}
                    className={cn(inputClass, "py-2 text-[12px]")}
                    aria-label="الشخصية الأخرى"
                  >
                    {otherCharacters.map((character) => (
                      <option key={character.id} value={character.id}>
                        {character.name || "شخصية"}
                      </option>
                    ))}
                  </select>

                  <div className="flex flex-wrap gap-1.5">
                    {RELATION_PRESETS.map((preset) => {
                      const active =
                        relKind === preset.kind &&
                        relLabel.trim() === preset.label;
                      return (
                        <button
                          key={preset.kind}
                          type="button"
                          onClick={() => {
                            setRelKind(preset.kind);
                            setRelLabel(preset.label);
                          }}
                          aria-pressed={active}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors",
                            active
                              ? "border-transparent bg-accent text-accent-fg"
                              : "border-line bg-surface text-ink hover:border-accent/60",
                          )}
                        >
                          <span
                            className={styles.edgeDot}
                            style={{
                              backgroundColor: active
                                ? "currentColor"
                                : relationColor(preset.kind),
                            }}
                            aria-hidden="true"
                          />
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <input
                    dir="auto"
                    value={relLabel}
                    onChange={(event) => {
                      const value = event.target.value;
                      setRelLabel(value);
                      const preset = RELATION_PRESETS.find(
                        (item) => item.label === value.trim(),
                      );
                      setRelKind(preset ? preset.kind : "custom");
                    }}
                    placeholder="أو اكتب علاقة مخصصة بالعربية"
                    className={cn(inputClass, "bidi py-2 text-[12px]")}
                    aria-label="اسم العلاقة"
                  />

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={submitRelation}
                      disabled={!relTarget || !relLabel.trim()}
                    >
                      {editingRelId ? "حفظ التعديل" : "إضافة العلاقة"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setShowRelationForm(false);
                        setEditingRelId(null);
                      }}
                    >
                      إلغاء
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {mode === "pins" && selectedPin ? (
          <div
            className={styles.sheet}
            role="dialog"
            aria-label={`تفاصيل الموقع ${selectedPin.name || ""}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-manga text-[17px] leading-tight text-ink">
                  موقع{" "}
                  {data.pins.findIndex((pin) => pin.id === selectedPin.id) + 1}
                </h2>
                <p className="mt-0.5 text-[10.5px] text-muted">
                  اسحب الدبوس لتحريكه على الخريطة
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => deletePin(selectedPin.id)}
                  aria-label="حذف الموقع"
                  title="حذف الموقع"
                  className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-paper-2 hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPinId(null)}
                  aria-label={t("common.close")}
                  className="grid h-8 w-8 place-items-center rounded-full border border-line bg-paper text-ink hover:bg-paper-2"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-2.5 space-y-2">
              <input
                dir="auto"
                value={selectedPin.name}
                onChange={(event) =>
                  updatePinField(selectedPin.id, { name: event.target.value })
                }
                placeholder="اسم الموقع"
                className={cn(inputClass, "bidi py-2 text-[12.5px]")}
                aria-label="اسم الموقع"
              />
              <textarea
                dir="auto"
                value={selectedPin.note}
                onChange={(event) =>
                  updatePinField(selectedPin.id, { note: event.target.value })
                }
                rows={2}
                placeholder="ملاحظة قصيرة عن المكان"
                className={cn(
                  textareaClass,
                  "bidi min-h-[58px] resize-none py-2 text-[12px]",
                )}
                aria-label="ملاحظة قصيرة عن المكان"
              />

              <div>
                <p className="mb-1 text-[11px] font-bold text-muted">
                  شخصيات مرتبطة
                </p>
                {characters.length === 0 ? (
                  <p className="text-[11px] text-muted">لا توجد شخصيات بعد.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {characters.map((character) => {
                      const active = selectedPin.characterIds.includes(
                        character.id,
                      );
                      return (
                        <button
                          key={character.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            togglePinCharacter(selectedPin.id, character.id)
                          }
                          className={cn(
                            "max-w-full truncate rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                            active
                              ? "border-transparent bg-accent text-accent-fg"
                              : "border-line bg-paper text-ink hover:border-accent/60",
                          )}
                        >
                          {character.name || "شخصية"}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <p className="mb-1 text-[11px] font-bold text-muted">
                  مشاهد مرتبطة
                </p>
                {scenes.length === 0 ? (
                  <p className="text-[11px] text-muted">لا توجد مشاهد بعد.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {scenes.map((scene, index) => {
                      const active = selectedPin.sceneIds.includes(scene.id);
                      return (
                        <button
                          key={scene.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            togglePinScene(selectedPin.id, scene.id)
                          }
                          className={cn(
                            "max-w-full truncate rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                            active
                              ? "border-transparent bg-accent text-accent-fg"
                              : "border-line bg-paper text-ink hover:border-accent/60",
                          )}
                        >
                          {scene.title || `مشهد ${index + 1}`}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        {mode === "relations"
          ? "اسحب الشخصيات لترتيب الخريطة، واضغط على أي شخصية لعرض علاقاتها ومشاهدها."
          : placingPin
            ? "اضغط على الخريطة لوضع الدبوس في المكان الذي تريده."
            : "أضف موقعًا ثم اسحبه إلى مكانه. اضغط على الدبوس لتعديل تفاصيله."}
      </p>
    </div>
  );
}
