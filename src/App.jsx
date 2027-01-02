import { useCallback, useEffect, useRef, useState } from "react";
import Header from "./components/Header.jsx";
import CanvasStage from "./components/CanvasStage.jsx";
import EditorPanel from "./components/EditorPanel.jsx";
import {
  ITUNES_ENDPOINT,
  MAX_CARDS,
  SEARCH_DEBOUNCE_MS,
  clamp,
  createDefaultCorners,
  generateCardPosition,
} from "./constants.js";
import {
  PRESENT_1_PHOTO_URL,
  PRESENT_2_PHOTO_URL,
  PRESENT_4_PHOTO_URL,
  PRESENT_5_PHOTO_URL,
  createPresent2Cards,
  createPresent4Cards,
  createPresent5Cards,
  createV1SampleCards,
  createV2SampleCards,
  makeCoverFallback,
} from "./utils/artwork.js";
import { downloadBlob, renderExportPngBlob } from "./utils/exportPng.js";

const DEFAULT_PHOTO_TRANSFORM = { x: 0, y: 0, scale: 1 };
const STORAGE_ACTIVE_PAGE_KEY = "storymatcha:activePage";
const STORAGE_WORKSPACE_KEYS = {
  v1: "storymatcha:workspace:v1",
  v2: "storymatcha:workspace:v2",
};

function getContainCoverScale(imgW, imgH, ratio) {
  if (!imgW || !imgH) return 1;
  const imgRatio = imgW / imgH;
  const boxRatio = ratio === "9:16" ? 9 / 16 : 1;
  const coverScale = Math.max(imgRatio / boxRatio, boxRatio / imgRatio);
  return Math.max(1, Math.ceil(coverScale * 100) / 100);
}

function loadActivePage() {
  try {
    const saved = localStorage.getItem(STORAGE_ACTIVE_PAGE_KEY);
    return saved === "v2" ? "v2" : "v1";
  } catch (_err) {
    return "v1";
  }
}

function normalizeCardForFormat(card, page) {
  const isV2 = page === "v2";
  const cardWidth =
    card.cardWidth != null && Number.isFinite(Number(card.cardWidth))
      ? Math.max(60, Number(card.cardWidth))
      : null;
  const cardHeight =
    card.cardHeight != null && Number.isFinite(Number(card.cardHeight))
      ? Math.max(44, Number(card.cardHeight))
      : null;
  const cardRadius =
    card.cardRadius != null && Number.isFinite(Number(card.cardRadius))
      ? Math.max(0, Number(card.cardRadius))
      : 12;

  if (isV2) {
    return {
      ...card,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      corners: createDefaultCorners(),
      scaleSquare: Math.max(0.5, Number(card.scaleSquare ?? 0.84) || 0.84),
      scaleCard: Math.max(0.5, Number(card.scaleCard ?? 1) || 1),
      cardWidth,
      cardHeight,
      cardRadius,
    };
  }
  return {
    ...card,
    rotation: clamp(Number(card.rotation ?? 0) || 0, -45, 45),
    tiltX: clamp(Number(card.tiltX ?? 0) || 0, -30, 30),
    tiltY: clamp(Number(card.tiltY ?? 0) || 0, -30, 30),
    corners: card.corners || createDefaultCorners(),
    scaleCard: Math.max(0.5, Number(card.scaleCard ?? 1) || 1),
    scaleSquare: Math.max(0.5, Number(card.scaleSquare ?? 0.84) || 0.84),
    cardWidth,
    cardHeight,
    cardRadius,
  };
}

function createInitialWorkspace(page) {
  const ratio = "9:16";
  const cards = (page === "v2" ? createV2SampleCards(ratio) : createV1SampleCards(ratio)).map(
    (c) => normalizeCardForFormat(c, page)
  );
  return {
    ratio,
    photoUrl: PRESENT_1_PHOTO_URL,
    photoTransform: DEFAULT_PHOTO_TRANSFORM,
    isPhotoLocked: false,
    cards,
    needsAutoFit: true,
  };
}

function loadWorkspace(page) {
  const fallback = createInitialWorkspace(page);
  try {
    const raw = localStorage.getItem(STORAGE_WORKSPACE_KEYS[page]);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const ratio = parsed.ratio === "1:1" ? "1:1" : "9:16";
    const cards = Array.isArray(parsed.cards)
      ? parsed.cards.map((c) => normalizeCardForFormat(c, page))
      : fallback.cards;
    const hasSavedTransform =
      parsed.photoTransform && typeof parsed.photoTransform.scale === "number";
    return {
      ratio,
      photoUrl: typeof parsed.photoUrl === "string" ? parsed.photoUrl : fallback.photoUrl,
      photoTransform: hasSavedTransform ? parsed.photoTransform : DEFAULT_PHOTO_TRANSFORM,
      isPhotoLocked: Boolean(parsed.isPhotoLocked),
      cards,
      needsAutoFit: !hasSavedTransform,
    };
  } catch (_err) {
    return fallback;
  }
}

function WorkspaceView({ page, showToast }) {
  const isV2 = page === "v2";
  const editorPage = isV2 ? "corner" : "slider";
  const initialRef = useRef(null);
  if (!initialRef.current) {
    initialRef.current = loadWorkspace(page);
  }

  const [ratio, setRatio] = useState(initialRef.current.ratio);
  const [photoUrl, setPhotoUrl] = useState(initialRef.current.photoUrl);
  const [photoTransform, setPhotoTransform] = useState(initialRef.current.photoTransform);
  const [isPhotoLocked, setIsPhotoLocked] = useState(initialRef.current.isPhotoLocked);
  const [cards, setCards] = useState(initialRef.current.cards);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [perspectiveCardId, setPerspectiveCardId] = useState(null);
  const [newCardIds, setNewCardIds] = useState([]);
  const [copiedFormat, setCopiedFormat] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchStatus, setSearchStatus] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [exportingAction, setExportingAction] = useState("");

  const photoSizeRef = useRef({ width: 0, height: 0 });
  const needsAutoFitRef = useRef(Boolean(initialRef.current.needsAutoFit));
  const debounceTimerRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_WORKSPACE_KEYS[page],
        JSON.stringify({ ratio, photoUrl, photoTransform, isPhotoLocked, cards })
      );
    } catch (_err) {
      // ignore quota errors
    }
  }, [page, ratio, photoUrl, photoTransform, isPhotoLocked, cards]);

  useEffect(() => {
    return () => {
      clearTimeout(debounceTimerRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const handlePhotoLoad = useCallback(
    (naturalWidth, naturalHeight) => {
      if (!naturalWidth || !naturalHeight) return;
      photoSizeRef.current = { width: naturalWidth, height: naturalHeight };
      if (needsAutoFitRef.current) {
        needsAutoFitRef.current = false;
        const coverScale = getContainCoverScale(naturalWidth, naturalHeight, ratio);
        setPhotoTransform({ x: 0, y: 0, scale: coverScale });
      }
    },
    [ratio]
  );

  const handleChangePhotoTransform = useCallback(
    (nextTransform) => {
      if (isPhotoLocked) return;
      needsAutoFitRef.current = false;
      const rawScale = Number(nextTransform?.scale);
      setPhotoTransform({
        x: clamp(Number(nextTransform?.x ?? 0) || 0, -50, 50),
        y: clamp(Number(nextTransform?.y ?? 0) || 0, -50, 50),
        scale: Math.max(0.5, Number.isFinite(rawScale) ? rawScale : 1),
      });
    },
    [isPhotoLocked]
  );

  const handleResetPhotoTransform = useCallback(() => {
    if (isPhotoLocked) return;
    needsAutoFitRef.current = false;
    const { width, height } = photoSizeRef.current;
    const coverScale = getContainCoverScale(width, height, ratio);
    setPhotoTransform({ x: 0, y: 0, scale: coverScale });
  }, [isPhotoLocked, ratio]);

  const handleTogglePhotoLock = useCallback(() => {
    setIsPhotoLocked((prev) => {
      const next = !prev;
      showToast(next ? "Foto latar dikunci." : "Kunci foto latar dibuka.");
      return next;
    });
  }, [showToast]);

  const applyPresetPhoto = (targetUrl, targetRatio) => {
    needsAutoFitRef.current = true;
    if (
      photoUrl === targetUrl &&
      photoSizeRef.current.width > 0 &&
      photoSizeRef.current.height > 0
    ) {
      needsAutoFitRef.current = false;
      setPhotoTransform({
        x: 0,
        y: 0,
        scale: getContainCoverScale(
          photoSizeRef.current.width,
          photoSizeRef.current.height,
          targetRatio
        ),
      });
    } else {
      setPhotoUrl(targetUrl);
      setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
    }
  };

  const handleSelectCard = useCallback((cardId) => {
    setSelectedCardId(cardId);
    setPerspectiveCardId((prev) => (prev && prev === cardId ? prev : null));
    if (cardId) {
      setNewCardIds((prev) => (prev.includes(cardId) ? prev.filter((id) => id !== cardId) : prev));
    }
  }, []);

  const handleTogglePerspective = useCallback(
    (cardId) => {
      if (isV2 || !cardId) return;
      setSelectedCardId(cardId);
      setNewCardIds((prev) => (prev.includes(cardId) ? prev.filter((id) => id !== cardId) : prev));
      setPerspectiveCardId((prev) => (prev === cardId ? null : cardId));
    },
    [isV2]
  );

  const handleExitPerspective = useCallback(() => {
    setPerspectiveCardId(null);
  }, []);

  const handleCopyFormat = useCallback(
    (card) => {
      if (!card) return;
      const corners = card.corners || createDefaultCorners();
      setCopiedFormat({
        rotation: isV2 ? 0 : card.rotation || 0,
        tiltX: isV2 ? 0 : card.tiltX || 0,
        tiltY: isV2 ? 0 : card.tiltY || 0,
        scaleCard: card.scaleCard ?? 1,
        scaleSquare: card.scaleSquare ?? 0.84,
        cardWidth: card.cardWidth ?? null,
        cardHeight: card.cardHeight ?? null,
        cardRadius: card.cardRadius ?? 12,
        corners: isV2
          ? createDefaultCorners()
          : {
            tl: { ...corners.tl },
            tr: { ...corners.tr },
            br: { ...corners.br },
            bl: { ...corners.bl },
          },
      });
      showToast(`Format dari "${card.title}" disalin.`);
    },
    [isV2, showToast]
  );

  const handlePasteFormat = useCallback(
    (cardId) => {
      if (!copiedFormat || !cardId) return;
      setCards((prev) =>
        prev.map((c) => {
          if (c.id !== cardId) return c;
          if (isV2) {
            return normalizeCardForFormat(
              {
                ...c,
                scaleSquare: copiedFormat.scaleSquare ?? c.scaleSquare ?? 0.84,
                cardWidth: copiedFormat.cardWidth ?? null,
                cardHeight: copiedFormat.cardHeight ?? null,
                cardRadius: copiedFormat.cardRadius ?? 12,
              },
              page
            );
          }
          return normalizeCardForFormat(
            {
              ...c,
              rotation: copiedFormat.rotation,
              tiltX: copiedFormat.tiltX,
              tiltY: copiedFormat.tiltY,
              scaleCard: copiedFormat.scaleCard ?? c.scaleCard ?? 1,
              cardWidth: copiedFormat.cardWidth ?? null,
              cardHeight: copiedFormat.cardHeight ?? null,
              cardRadius: copiedFormat.cardRadius ?? 12,
              corners: {
                tl: { ...copiedFormat.corners.tl },
                tr: { ...copiedFormat.corners.tr },
                br: { ...copiedFormat.corners.br },
                bl: { ...copiedFormat.corners.bl },
              },
            },
            page
          );
        })
      );
      showToast("Format diterapkan.");
    },
    [copiedFormat, isV2, page, showToast]
  );

  // Scoped Ctrl/Cmd+C and Ctrl/Cmd+V shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.shiftKey || e.altKey) return;
      const active = document.activeElement;
      if (
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable)
      ) {
        return;
      }
      if (window.getSelection?.()?.toString()) return;

      const key = e.key.toLowerCase();
      if (key === "c" && selectedCardId) {
        const target = cards.find((c) => c.id === selectedCardId);
        if (target) {
          e.preventDefault();
          handleCopyFormat(target);
        }
      } else if (key === "v" && selectedCardId && copiedFormat) {
        e.preventDefault();
        handlePasteFormat(selectedCardId);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cards, copiedFormat, handleCopyFormat, handlePasteFormat, selectedCardId]);

  const handleChangeRatio = (nextRatio) => {
    if (nextRatio === ratio) return;
    setRatio(nextRatio);

    const { width, height } = photoSizeRef.current;
    if (width > 0 && height > 0 && !isPhotoLocked) {
      const nextCoverScale = getContainCoverScale(width, height, nextRatio);
      setPhotoTransform((prev) =>
        prev.scale < nextCoverScale ? { ...prev, scale: nextCoverScale } : prev
      );
    }

    setCards((prev) =>
      prev.map((card) => {
        const scale = isV2 ? card.scaleSquare ?? 0.84 : card.scaleCard ?? 1;
        const padX = clamp(12 * scale, 10, 30);
        const padY =
          nextRatio === "1:1" ? clamp(12 * scale, 10, 30) : clamp(7 * scale, 6, 22);
        return normalizeCardForFormat(
          {
            ...card,
            x: Math.round(clamp(card.x, padX, 100 - padX) * 10) / 10,
            y: Math.round(clamp(card.y, padY, 100 - padY) * 10) / 10,
          },
          page
        );
      })
    );
    showToast(`Rasio diubah ke ${nextRatio}.`);
  };

  const handleApplyPreset = (presetKey) => {
    if (presetKey === "present2") {
      setRatio("9:16");
      applyPresetPhoto(PRESENT_2_PHOTO_URL, "9:16");
      const present2Cards = createPresent2Cards().map((c) => normalizeCardForFormat(c, page));
      setCards(present2Cards);
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast("Present 2 diterapkan.");
      return;
    }

    if (presetKey === "present3") {
      setRatio("1:1");
      const { width, height } = photoSizeRef.current;
      if (width > 0 && height > 0) {
        const nextCoverScale = getContainCoverScale(width, height, "1:1");
        setPhotoTransform((prev) =>
          prev.scale < nextCoverScale ? { ...prev, scale: nextCoverScale } : prev
        );
      }
      const defaults = (
        isV2 ? createV2SampleCards("1:1") : createV1SampleCards("1:1")
      ).map((c) => normalizeCardForFormat(c, page));
      setCards(defaults);
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast("Present 3 diterapkan.");
      return;
    }

    if (presetKey === "present4") {
      setRatio("1:1");
      applyPresetPhoto(PRESENT_4_PHOTO_URL, "1:1");
      const present4Cards = createPresent4Cards().map((c) => normalizeCardForFormat(c, page));
      setCards(present4Cards);
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast("Present 4 diterapkan.");
      return;
    }

    if (presetKey === "present5") {
      setRatio("9:16");
      applyPresetPhoto(PRESENT_5_PHOTO_URL, "9:16");
      const present5Cards = createPresent5Cards().map((c) => normalizeCardForFormat(c, page));
      setCards(present5Cards);
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast("Present 5 diterapkan.");
      return;
    }

    setRatio("9:16");
    applyPresetPhoto(PRESENT_1_PHOTO_URL, "9:16");
    const defaults = (
      isV2 ? createV2SampleCards("9:16") : createV1SampleCards("9:16")
    ).map((c) => normalizeCardForFormat(c, page));
    setCards(defaults);
    setSelectedCardId(null);
    setPerspectiveCardId(null);
    setNewCardIds([]);
    showToast("Present 1 diterapkan.");
  };

  const handleDownloadLayout = () => {
    const payload = {
      page,
      ratio,
      exportedAt: new Date().toISOString(),
      cards: cards.map((c) => ({
        id: c.id,
        title: c.title,
        artist: c.artist,
        x: c.x,
        y: c.y,
        rotation: c.rotation || 0,
        tiltX: c.tiltX || 0,
        tiltY: c.tiltY || 0,
        scaleCard: c.scaleCard ?? 1,
        scaleSquare: c.scaleSquare ?? 0.84,
        cardWidth: c.cardWidth ?? null,
        cardHeight: c.cardHeight ?? null,
        cardRadius: c.cardRadius ?? 12,
        corners: c.corners || createDefaultCorners(),
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const suffix = ratio === "9:16" ? "9x16" : "1x1";
    downloadBlob(blob, `storymatcha-present-${page}-${suffix}.json`);
    showToast("Pengaturan peletakan (JSON) berhasil diunduh.");
  };

  const handleBlankCards = () => {
    if (cards.length === 0) return;
    setCards([]);
    setSelectedCardId(null);
    setPerspectiveCardId(null);
    setNewCardIds([]);
    showToast("Semua kartu lagu dikosongkan.");
  };

  const handleUploadPhoto = (file) => {
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      showToast("Gunakan file foto berformat JPG, PNG, atau WEBP.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const probe = new Image();
      probe.onload = () => {
        photoSizeRef.current = { width: probe.naturalWidth, height: probe.naturalHeight };
        needsAutoFitRef.current = false;
        const coverScale = getContainCoverScale(probe.naturalWidth, probe.naturalHeight, ratio);
        setPhotoUrl(dataUrl);
        setPhotoTransform({ x: 0, y: 0, scale: coverScale });
        showToast("Foto latar berhasil dipasang.");
      };
      probe.onerror = () => {
        needsAutoFitRef.current = true;
        setPhotoUrl(dataUrl);
        setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
        showToast("Foto latar berhasil dipasang.");
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const performSearch = useCallback(async (rawQuery) => {
    const query = rawQuery.trim();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (!query) {
      setSearchResults([]);
      setSearchStatus("");
      return;
    }

    setSearchStatus(`Mencari "${query}"...`);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const url = `${ITUNES_ENDPOINT}?term=${encodeURIComponent(
        query
      )}&media=music&entity=song&country=ID&limit=10`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error("Gagal mengambil data lagu");
      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : [];
      setSearchResults(results);
      if (results.length === 0) {
        setSearchStatus(
          `Tidak ada hasil untuk "${query}". Cek ejaan atau coba versi romaji jika mencari lagu Jepang.`
        );
      } else {
        setSearchStatus("");
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      setSearchResults([]);
      setSearchStatus("Pencarian gagal. Periksa koneksi internet lalu coba lagi.");
    }
  }, []);

  const handleSearchQueryChange = (value) => {
    setSearchQuery(value);
    clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      performSearch(value);
    }, SEARCH_DEBOUNCE_MS);
  };

  const handleSearchSubmit = (value) => {
    clearTimeout(debounceTimerRef.current);
    performSearch(value);
  };

  const handleClearSearch = () => {
    clearTimeout(debounceTimerRef.current);
    abortRef.current?.abort();
    setSearchQuery("");
    setSearchResults([]);
    setSearchStatus("");
  };

  const handleAddOrReplaceTrack = (track) => {
    const coverHiRes = track.artworkUrl100
      ? track.artworkUrl100.replace("100x100bb", "600x600bb")
      : makeCoverFallback(track.trackName);

    if (selectedCardId) {
      setCards((prev) =>
        prev.map((c) =>
          c.id === selectedCardId
            ? {
              ...c,
              title: track.trackName || "Tanpa judul",
              artist: track.artistName || "Artis tidak diketahui",
              coverUrl: coverHiRes,
            }
            : c
        )
      );
      handleClearSearch();
      showToast(`Diganti ke: ${track.trackName || "Tanpa judul"}`);
      return;
    }

    if (cards.length >= MAX_CARDS) {
      showToast(`Maksimal ${MAX_CARDS} kartu per gambar.`);
      return;
    }

    const pos = generateCardPosition();
    const newCard = normalizeCardForFormat(
      {
        id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: track.trackName || "Tanpa judul",
        artist: track.artistName || "Artis tidak diketahui",
        coverUrl: coverHiRes,
        story: "",
        x: pos.x,
        y: pos.y,
        rotation: 0,
        tiltX: 0,
        tiltY: 0,
        scaleCard: 1,
        scaleSquare: 0.84,
        cardWidth: null,
        cardHeight: null,
        cardRadius: 12,
        corners: createDefaultCorners(),
      },
      page
    );

    setCards((prev) => [...prev, newCard]);
    setNewCardIds((prev) => [...prev, newCard.id]);
    showToast(`Ditambahkan: ${newCard.title}`);
  };

  const handleMoveCard = useCallback((cardId, x, y) => {
    setCards((prev) =>
      prev.map((c) =>
        c.id === cardId ? { ...c, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } : c
      )
    );
  }, []);

  const handleMoveCorner = useCallback(
    (cardId, cornerKey, dx, dy) => {
      if (isV2) return;
      setCards((prev) =>
        prev.map((c) => {
          if (c.id !== cardId) return c;
          const corners = c.corners || createDefaultCorners();
          return {
            ...c,
            corners: {
              ...corners,
              [cornerKey]: { x: clamp(dx, -90, 90), y: clamp(dy, -90, 90) },
            },
          };
        })
      );
    },
    [isV2]
  );

  const handleSetRotation = useCallback(
    (cardId, rotation) => {
      if (isV2) return;
      setCards((prev) =>
        prev.map((c) => (c.id === cardId ? { ...c, rotation: clamp(rotation, -45, 45) } : c))
      );
    },
    [isV2]
  );

  const handleSetCardScale = useCallback(
    (cardId, nextScale) => {
      const clamped = Math.round(Math.max(0.5, nextScale) * 100) / 100;
      setCards((prev) =>
        prev.map((c) => {
          if (c.id !== cardId) return c;
          return isV2 ? { ...c, scaleSquare: clamped } : { ...c, scaleCard: clamped };
        })
      );
    },
    [isV2]
  );

  const handleSetCardStyle = useCallback((cardId, patch) => {
    setCards((prev) =>
      prev.map((c) => {
        if (c.id !== cardId) return c;
        const next = { ...c };
        if ("cardWidth" in patch) {
          next.cardWidth =
            patch.cardWidth == null ? null : Math.max(60, Math.round(Number(patch.cardWidth)));
        }
        if ("cardHeight" in patch) {
          next.cardHeight =
            patch.cardHeight == null ? null : Math.max(44, Math.round(Number(patch.cardHeight)));
        }
        if ("cardRadius" in patch) {
          next.cardRadius =
            patch.cardRadius == null ? 12 : Math.max(0, Math.round(Number(patch.cardRadius)));
        }
        return next;
      })
    );
  }, []);

  const handlePasteMirrorFormat = (cardId) => {
    if (!copiedFormat || isV2) return;
    const cf = copiedFormat;
    setCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? normalizeCardForFormat(
            {
              ...c,
              rotation: -cf.rotation,
              tiltX: cf.tiltX,
              tiltY: -cf.tiltY,
              scaleCard: cf.scaleCard ?? c.scaleCard ?? 1,
              cardWidth: cf.cardWidth ?? null,
              cardHeight: cf.cardHeight ?? null,
              cardRadius: cf.cardRadius ?? 12,
              corners: {
                tl: { x: -cf.corners.tr.x, y: cf.corners.tr.y },
                tr: { x: -cf.corners.tl.x, y: cf.corners.tl.y },
                br: { x: -cf.corners.bl.x, y: cf.corners.bl.y },
                bl: { x: -cf.corners.br.x, y: cf.corners.br.y },
              },
            },
            page
          )
          : c
      )
    );
    showToast("Format perspektif mirror diterapkan.");
  };

  const handleResetCardTransform = (cardId) => {
    setCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? {
            ...c,
            rotation: 0,
            tiltX: 0,
            tiltY: 0,
            scaleCard: 1,
            scaleSquare: 0.84,
            cardWidth: null,
            cardHeight: null,
            cardRadius: 12,
            corners: createDefaultCorners(),
          }
          : c
      )
    );
  };

  const handleDeleteCard = (cardId) => {
    const target = cards.find((c) => c.id === cardId);
    setCards((prev) => prev.filter((c) => c.id !== cardId));
    setNewCardIds((prev) => prev.filter((id) => id !== cardId));
    if (selectedCardId === cardId) setSelectedCardId(null);
    if (perspectiveCardId === cardId) setPerspectiveCardId(null);
    if (target) showToast(`Kartu "${target.title}" dihapus.`);
  };

  const handleDownload = async () => {
    setExportingAction("download");
    try {
      const blob = await renderExportPngBlob({
        ratio,
        photoUrl,
        photoTransform,
        cards,
        editorPage,
      });
      const suffix = ratio === "9:16" ? "9x16" : "1x1";
      downloadBlob(blob, `storymatcha-${page}-${suffix}.png`);
      showToast("PNG berhasil diunduh.");
    } catch (_err) {
      showToast("Gagal mengekspor PNG. Coba hapus atau ganti sampul yang bermasalah.");
    } finally {
      setExportingAction("");
    }
  };

  return (
    <main className="workspace">
      <CanvasStage
        activePage={page}
        ratio={ratio}
        photoUrl={photoUrl}
        photoTransform={photoTransform}
        isPhotoLocked={isPhotoLocked}
        cards={cards}
        selectedCardId={selectedCardId}
        perspectiveCardId={perspectiveCardId}
        newCardIds={newCardIds}
        exportingAction={exportingAction}
        onChangeRatio={handleChangeRatio}
        onUploadPhoto={handleUploadPhoto}
        onPhotoLoad={handlePhotoLoad}
        onApplyPreset={handleApplyPreset}
        onBlankCards={handleBlankCards}
        onDownloadLayout={handleDownloadLayout}
        onChangePhotoTransform={handleChangePhotoTransform}
        onSelectCard={handleSelectCard}
        onTogglePerspective={handleTogglePerspective}
        onExitPerspective={handleExitPerspective}
        onMoveCard={handleMoveCard}
        onMoveCorner={handleMoveCorner}
        onSetRotation={handleSetRotation}
        onSetCardScale={handleSetCardScale}
        onDeleteCard={handleDeleteCard}
        onDownload={handleDownload}
      />

      <EditorPanel
        activePage={page}
        cards={cards}
        selectedCardId={selectedCardId}
        isPerspectiveActive={Boolean(selectedCardId && perspectiveCardId === selectedCardId)}
        hasCopiedFormat={Boolean(copiedFormat)}
        searchQuery={searchQuery}
        searchStatus={searchStatus}
        searchResults={searchResults}
        photoUrl={photoUrl}
        photoTransform={photoTransform}
        isPhotoLocked={isPhotoLocked}
        onSearchQueryChange={handleSearchQueryChange}
        onSearchSubmit={handleSearchSubmit}
        onClearSearch={handleClearSearch}
        onAddTrack={handleAddOrReplaceTrack}
        onSelectCard={handleSelectCard}
        onTogglePerspective={handleTogglePerspective}
        onMoveCard={handleMoveCard}
        onSetRotation={handleSetRotation}
        onSetCardScale={handleSetCardScale}
        onSetCardStyle={handleSetCardStyle}
        onCopyFormat={handleCopyFormat}
        onPasteFormat={handlePasteFormat}
        onPasteMirrorFormat={handlePasteMirrorFormat}
        onResetCardTransform={handleResetCardTransform}
        onDeleteCard={handleDeleteCard}
        onChangePhotoTransform={handleChangePhotoTransform}
        onResetPhotoTransform={handleResetPhotoTransform}
        onTogglePhotoLock={handleTogglePhotoLock}
      />
    </main>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState(() => loadActivePage());
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 3200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_PAGE_KEY, activePage);
    } catch (_err) {
      // ignore
    }
  }, [activePage]);

  useEffect(() => {
    return () => clearTimeout(toastTimerRef.current);
  }, []);

  return (
    <div className="app-shell">
      <Header activePage={activePage} onSwitchPage={setActivePage} />

      <div hidden={activePage !== "v1"}>
        <WorkspaceView page="v1" showToast={showToast} />
      </div>
      <div hidden={activePage !== "v2"}>
        <WorkspaceView page="v2" showToast={showToast} />
      </div>

      <footer className="app-footer">
        <a href="https://yushamedia.netlify.app" target="_blank" rel="noreferrer">
          YushaMedia
        </a>
        <span aria-hidden="true">·</span>
        <a href="https://yushagram.netlify.app/" target="_blank" rel="noreferrer">
          YushaGram
        </a>
        <span aria-hidden="true">·</span>
        <a href="https://saweria.co/refisiku" target="_blank" rel="noreferrer">
          Support · saweria.co/refisiku
        </a>
      </footer>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}