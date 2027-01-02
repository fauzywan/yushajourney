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
import { TRANSLATIONS } from "./utils/i18n.js";

const DEFAULT_PHOTO_TRANSFORM = { x: 0, y: 0, scale: 1 };
const STORAGE_ACTIVE_PAGE_KEY = "storymatcha:activePage";
const STORAGE_LANG_KEY = "storymatcha:lang";
const STORAGE_WORKSPACE_KEYS = {
  v1: "storymatcha:workspace:v1",
  v2: "storymatcha:workspace:v2",
  v3: "storymatcha:workspace:v3",
};
const STORAGE_PHOTO_LOCK_KEYS = {
  v1: "storymatcha:photoLocked:v1",
  v2: "storymatcha:photoLocked:v2",
  v3: "storymatcha:photoLocked:v3",
};

function loadActivePage() {
  try {
    const saved = localStorage.getItem(STORAGE_ACTIVE_PAGE_KEY);
    if (saved === "v2" || saved === "v3") return saved;
    return "v1";
  } catch (_err) {
    return "v1";
  }
}

function loadLang() {
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    return saved === "id" ? "id" : "en";
  } catch (_err) {
    return "en";
  }
}

function loadPhotoLocked(page) {
  try {
    return localStorage.getItem(STORAGE_PHOTO_LOCK_KEYS[page]) === "1";
  } catch (_err) {
    return false;
  }
}

function getContainCoverScale(imgW, imgH, ratio) {
  if (!imgW || !imgH) return 1;
  const boxRatio = ratio === "1:1" ? 1 : 9 / 16;
  const imgRatio = imgW / imgH;
  const needed = imgRatio > boxRatio ? imgRatio / boxRatio : boxRatio / imgRatio;
  return Math.max(1, Math.round(needed * 100) / 100);
}

function normalizeCardForFormat(card, page) {
  const isV2 = page === "v2";
  const rawWidth = Number(card.cardWidth);
  const rawHeight = Number(card.cardHeight);
  const rawRadius = Number(card.cardRadius);
  const defaultRadius = page === "v3" ? 0 : 12;
  const cardWidth = Number.isFinite(rawWidth) && rawWidth > 0 ? Math.max(60, Math.round(rawWidth)) : null;
  const cardHeight =
    Number.isFinite(rawHeight) && rawHeight > 0 ? Math.max(44, Math.round(rawHeight)) : null;
  const cardRadius =
    Number.isFinite(rawRadius) && rawRadius >= 0 ? Math.round(rawRadius) : defaultRadius;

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
  const cards = (page === "v2" ? createV2SampleCards(ratio) : createV1SampleCards(ratio)).map((c) =>
    normalizeCardForFormat(c, page)
  );
  return {
    ratio,
    photoUrl: PRESENT_1_PHOTO_URL,
    photoTransform: DEFAULT_PHOTO_TRANSFORM,
    cards,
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
    return {
      ratio,
      photoUrl: typeof parsed.photoUrl === "string" ? parsed.photoUrl : fallback.photoUrl,
      photoTransform: parsed.photoTransform || DEFAULT_PHOTO_TRANSFORM,
      cards,
    };
  } catch (_err) {
    return fallback;
  }
}

function WorkspaceView({ page, showToast, t }) {
  const isV2 = page === "v2";
  const isV3 = page === "v3";
  const editorPage = isV2 ? "corner" : isV3 ? "p5" : "slider";
  const initialRef = useRef(null);
  if (!initialRef.current) {
    initialRef.current = loadWorkspace(page);
  }

  const [ratio, setRatio] = useState(initialRef.current.ratio);
  const [photoUrl, setPhotoUrl] = useState(initialRef.current.photoUrl);
  const [photoTransform, setPhotoTransform] = useState(initialRef.current.photoTransform);
  const [isPhotoLocked, setIsPhotoLocked] = useState(() => loadPhotoLocked(page));
  const [cards, setCards] = useState(initialRef.current.cards);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [perspectiveCardId, setPerspectiveCardId] = useState(null);
  const [newCardIds, setNewCardIds] = useState([]);
  const [copiedFormat, setCopiedFormat] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchStatus, setSearchStatus] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [exportingAction, setExportingAction] = useState("");

  const debounceTimerRef = useRef(null);
  const abortRef = useRef(null);
  const photoNaturalRef = useRef({ width: 0, height: 0 });
  const needsAutoFitRef = useRef(
    (initialRef.current.photoTransform?.scale ?? 1) === 1 &&
    (initialRef.current.photoTransform?.x ?? 0) === 0 &&
    (initialRef.current.photoTransform?.y ?? 0) === 0
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_WORKSPACE_KEYS[page],
        JSON.stringify({ ratio, photoUrl, photoTransform, cards })
      );
    } catch (_err) {
      // ignore quota errors
    }
  }, [page, ratio, photoUrl, photoTransform, cards]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PHOTO_LOCK_KEYS[page], isPhotoLocked ? "1" : "0");
    } catch (_err) {
      // ignore
    }
  }, [page, isPhotoLocked]);

  useEffect(() => {
    return () => {
      clearTimeout(debounceTimerRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const handlePhotoLoad = useCallback(
    (imgW, imgH) => {
      photoNaturalRef.current = { width: imgW, height: imgH };
      if (needsAutoFitRef.current && !isPhotoLocked) {
        needsAutoFitRef.current = false;
        const fitScale = getContainCoverScale(imgW, imgH, ratio);
        setPhotoTransform({ x: 0, y: 0, scale: fitScale });
      }
    },
    [ratio, isPhotoLocked]
  );

  const handleTogglePhotoLock = useCallback(() => {
    setIsPhotoLocked((prev) => {
      const next = !prev;
      showToast(next ? t.toastPhotoLocked : t.toastPhotoUnlocked);
      return next;
    });
  }, [showToast, t]);

  const handleResetPhotoTransform = useCallback(() => {
    if (isPhotoLocked) return;
    const { width, height } = photoNaturalRef.current;
    const fitScale = getContainCoverScale(width, height, ratio);
    setPhotoTransform({ x: 0, y: 0, scale: fitScale });
  }, [ratio, isPhotoLocked]);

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
        cardRadius: card.cardRadius ?? (isV3 ? 0 : 12),
        corners: isV2
          ? createDefaultCorners()
          : {
            tl: { ...corners.tl },
            tr: { ...corners.tr },
            br: { ...corners.br },
            bl: { ...corners.bl },
          },
      });
      showToast(t.toastFormatCopied(card.title));
    },
    [isV2, isV3, showToast, t]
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
                cardWidth: copiedFormat.cardWidth ?? c.cardWidth ?? null,
                cardHeight: copiedFormat.cardHeight ?? c.cardHeight ?? null,
                cardRadius: copiedFormat.cardRadius ?? c.cardRadius ?? 12,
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
              cardWidth: copiedFormat.cardWidth ?? c.cardWidth ?? null,
              cardHeight: copiedFormat.cardHeight ?? c.cardHeight ?? null,
              cardRadius: copiedFormat.cardRadius ?? c.cardRadius ?? (isV3 ? 0 : 12),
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
      showToast(t.toastFormatApplied);
    },
    [copiedFormat, isV2, isV3, page, showToast, t]
  );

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

    if (!isPhotoLocked && photoNaturalRef.current.width > 0 && photoNaturalRef.current.height > 0) {
      const fitScale = getContainCoverScale(
        photoNaturalRef.current.width,
        photoNaturalRef.current.height,
        nextRatio
      );
      setPhotoTransform((prev) => ({
        ...prev,
        scale: Math.max(prev.scale ?? 1, fitScale),
      }));
    }

    setCards((prev) =>
      prev.map((card) => {
        const scale = isV2 ? card.scaleSquare ?? 0.84 : card.scaleCard ?? 1;
        const padX = clamp(12 * scale, 10, 30);
        const padY = nextRatio === "1:1" ? clamp(12 * scale, 10, 30) : clamp(7 * scale, 6, 22);
        return {
          ...card,
          x: Math.round(clamp(card.x, padX, 100 - padX) * 10) / 10,
          y: Math.round(clamp(card.y, padY, 100 - padY) * 10) / 10,
        };
      })
    );
    showToast(t.toastRatioChanged(nextRatio));
  };

  const handleApplyPreset = (presetKey) => {
    if (presetKey === "present1") {
      const nextRatio = "9:16";
      const defaults = (
        isV2 ? createV2SampleCards(nextRatio) : createV1SampleCards(nextRatio)
      ).map((c) => normalizeCardForFormat(c, page));
      setRatio(nextRatio);
      setCards(defaults);
      if (!isPhotoLocked) {
        needsAutoFitRef.current = true;
        setPhotoUrl(PRESENT_1_PHOTO_URL);
        setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
      }
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast(t.toastPresentApplied(1));
      return;
    }

    if (presetKey === "present2") {
      const nextRatio = "9:16";
      const defaults = createPresent2Cards(page).map((c) => normalizeCardForFormat(c, page));
      setRatio(nextRatio);
      setCards(defaults);
      if (!isPhotoLocked) {
        needsAutoFitRef.current = true;
        setPhotoUrl(PRESENT_2_PHOTO_URL);
        setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
      }
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast(t.toastPresentApplied(2));
      return;
    }

    if (presetKey === "present3") {
      const nextRatio = "1:1";
      const defaults = (
        isV2 ? createV2SampleCards(nextRatio) : createV1SampleCards(nextRatio)
      ).map((c) => normalizeCardForFormat(c, page));
      setRatio(nextRatio);
      setCards(defaults);
      if (!isPhotoLocked && photoNaturalRef.current.width > 0 && photoNaturalRef.current.height > 0) {
        const fitScale = getContainCoverScale(
          photoNaturalRef.current.width,
          photoNaturalRef.current.height,
          nextRatio
        );
        setPhotoTransform((prev) => ({
          ...prev,
          scale: Math.max(prev.scale ?? 1, fitScale),
        }));
      }
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast(t.toastPresentApplied(3));
      return;
    }

    if (presetKey === "present4") {
      const nextRatio = "1:1";
      const defaults = createPresent4Cards(page).map((c) => normalizeCardForFormat(c, page));
      setRatio(nextRatio);
      setCards(defaults);
      if (!isPhotoLocked) {
        needsAutoFitRef.current = true;
        setPhotoUrl(PRESENT_4_PHOTO_URL);
        setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
      }
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast(t.toastPresentApplied(4));
      return;
    }

    if (presetKey === "present5") {
      const nextRatio = "9:16";
      const defaults = createPresent5Cards(page).map((c) => normalizeCardForFormat(c, page));
      setRatio(nextRatio);
      setCards(defaults);
      if (!isPhotoLocked) {
        needsAutoFitRef.current = true;
        setPhotoUrl(PRESENT_5_PHOTO_URL);
        setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
      }
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast(t.toastPresentApplied(5));
    }
  };

  const handleBlankCards = () => {
    if (cards.length === 0) return;
    setCards([]);
    setSelectedCardId(null);
    setPerspectiveCardId(null);
    setNewCardIds([]);
    showToast(t.toastCardsCleared);
  };

  const handleUploadPhoto = (file) => {
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      showToast(t.toastInvalidImage);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      needsAutoFitRef.current = true;
      setPhotoUrl(String(reader.result));
      setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
      showToast(t.toastPhotoUploaded);
    };
    reader.readAsDataURL(file);
  };

  const performSearch = useCallback(
    async (rawQuery) => {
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

      setSearchStatus(t.searchingStatus(query));
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const url = `${ITUNES_ENDPOINT}?term=${encodeURIComponent(
          query
        )}&media=music&entity=song&country=ID&limit=10`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error("Failed to fetch songs");
        const data = await res.json();
        const results = Array.isArray(data.results) ? data.results : [];
        setSearchResults(results);
        if (results.length === 0) {
          setSearchStatus(t.noResultsStatus(query));
        } else {
          setSearchStatus("");
        }
      } catch (err) {
        if (err.name === "AbortError") return;
        setSearchResults([]);
        setSearchStatus(t.searchFailedStatus);
      }
    },
    [t]
  );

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
              title: track.trackName || t.untitled,
              artist: track.artistName || t.unknownArtist,
              coverUrl: coverHiRes,
            }
            : c
        )
      );
      handleClearSearch();
      showToast(t.toastReplacedTrack(track.trackName || t.untitled));
      return;
    }

    if (cards.length >= MAX_CARDS) {
      showToast(t.toastMaxCards(MAX_CARDS));
      return;
    }

    const pos = generateCardPosition();
    const newCard = normalizeCardForFormat(
      {
        id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: track.trackName || t.untitled,
        artist: track.artistName || t.unknownArtist,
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
        cardRadius: isV3 ? 0 : 12,
        corners: createDefaultCorners(),
      },
      page
    );

    setCards((prev) => [...prev, newCard]);
    setNewCardIds((prev) => [...prev, newCard.id]);
    showToast(t.toastAddedTrack(newCard.title));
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
      const clamped = Math.round(Math.max(0.5, Number(nextScale) || 1) * 100) / 100;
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
          const val = Number(patch.cardWidth);
          next.cardWidth = Number.isFinite(val) && val > 0 ? Math.max(60, Math.round(val)) : null;
        }
        if ("cardHeight" in patch) {
          const val = Number(patch.cardHeight);
          next.cardHeight = Number.isFinite(val) && val > 0 ? Math.max(44, Math.round(val)) : null;
        }
        if ("cardRadius" in patch) {
          const val = Number(patch.cardRadius);
          next.cardRadius = Number.isFinite(val) && val >= 0 ? Math.round(val) : 0;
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
              cardWidth: cf.cardWidth ?? c.cardWidth ?? null,
              cardHeight: cf.cardHeight ?? c.cardHeight ?? null,
              cardRadius: cf.cardRadius ?? c.cardRadius ?? (isV3 ? 0 : 12),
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
    showToast(t.toastMirrorApplied);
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
            cardRadius: isV3 ? 0 : 12,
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
    if (target) showToast(t.toastCardDeleted(target.title));
  };

  /*
  const handleDownloadLayout = () => {
    const payload = {
      version: page,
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
        cardRadius: c.cardRadius ?? (isV3 ? 0 : 12),
        corners: c.corners || createDefaultCorners(),
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const suffix = ratio === "9:16" ? "9x16" : "1x1";
    downloadBlob(blob, `storymatcha-present-${page}-${suffix}.json`);
    showToast(t.toastLayoutDownloaded);
  };
  */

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
      showToast(t.toastPngDownloaded);
    } catch (_err) {
      showToast(t.toastPngFailed);
    } finally {
      setExportingAction("");
    }
  };

  return (
    <main className="workspace">
      <CanvasStage
        activePage={page}
        t={t}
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
        /* onDownloadLayout={handleDownloadLayout} */
        onChangePhotoTransform={setPhotoTransform}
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
        t={t}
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
        onTogglePhotoLock={handleTogglePhotoLock}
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
        onChangePhotoTransform={setPhotoTransform}
        onResetPhotoTransform={handleResetPhotoTransform}
      />
    </main>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState(() => loadActivePage());
  const [lang, setLang] = useState(() => loadLang());
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef(null);
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;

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
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
      document.documentElement.lang = lang;
    } catch (_err) {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    return () => clearTimeout(toastTimerRef.current);
  }, []);

  return (
    <div className="app-shell">
      <Header
        activePage={activePage}
        onSwitchPage={setActivePage}
        lang={lang}
        onSwitchLang={setLang}
        t={t}
      />

      <div hidden={activePage !== "v1"}>
        <WorkspaceView page="v1" showToast={showToast} t={t} />
      </div>
      <div hidden={activePage !== "v2"}>
        <WorkspaceView page="v2" showToast={showToast} t={t} />
      </div>
      <div hidden={activePage !== "v3"}>
        <WorkspaceView page="v3" showToast={showToast} t={t} />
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