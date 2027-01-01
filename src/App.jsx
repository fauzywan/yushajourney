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
  SAMPLE_PHOTO_URL,
  V1_PRESET_LAYOUTS,
  V2_PRESET_LAYOUTS,
  createV1SampleCards,
  createV2SampleCards,
  makeCoverFallback,
} from "./utils/artwork.js";
import { downloadBlob, renderExportPngBlob } from "./utils/exportPng.js";

const DEFAULT_PHOTO_TRANSFORM = { x: 0, y: 0, scale: 1 };
const STORAGE_PAGE_KEY = "storymatcha:activePage";
const STORAGE_WORKSPACE_PREFIX = "storymatcha:workspace:";

function getScaleKey(cardFormat) {
  return cardFormat === "square" ? "scaleSquare" : "scaleCard";
}

function getCardScale(card, cardFormat) {
  const key = getScaleKey(cardFormat);
  const val = card[key];
  return typeof val === "number" ? val : 1;
}

function normalizeCardForFormat(card, cardFormat) {
  if (cardFormat === "square") {
    return {
      ...card,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      corners: createDefaultCorners(),
    };
  }
  return {
    ...card,
    corners: card.corners || createDefaultCorners(),
  };
}

function loadActivePage() {
  try {
    const saved = window.localStorage.getItem(STORAGE_PAGE_KEY);
    return saved === "v1" || saved === "v2" ? saved : "v1";
  } catch (_err) {
    return "v1";
  }
}

function loadWorkspaceState(workspaceKey, cardFormat) {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_WORKSPACE_PREFIX}${workspaceKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const ratio = parsed.ratio === "1:1" ? "1:1" : "9:16";
    const defaultCards =
      cardFormat === "square" ? createV2SampleCards(ratio) : createV1SampleCards(ratio);
    const rawCards = Array.isArray(parsed.cards) ? parsed.cards : defaultCards;
    return {
      ratio,
      photoUrl: typeof parsed.photoUrl === "string" ? parsed.photoUrl : SAMPLE_PHOTO_URL,
      photoTransform:
        parsed.photoTransform && typeof parsed.photoTransform === "object"
          ? {
            x: clamp(Number(parsed.photoTransform.x) || 0, -50, 50),
            y: clamp(Number(parsed.photoTransform.y) || 0, -50, 50),
            scale: clamp(Number(parsed.photoTransform.scale) || 1, 0.5, 2.5),
          }
          : DEFAULT_PHOTO_TRANSFORM,
      cards: rawCards.map((c) => normalizeCardForFormat(c, cardFormat)),
      isBlankPage: Boolean(parsed.isBlankPage),
    };
  } catch (_err) {
    return null;
  }
}

function saveWorkspaceState(workspaceKey, payload) {
  const storageKey = `${STORAGE_WORKSPACE_PREFIX}${workspaceKey}`;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch (_err) {
    try {
      const { photoUrl: _omit, ...rest } = payload;
      window.localStorage.setItem(storageKey, JSON.stringify(rest));
    } catch (_err2) {
      // Abaikan jika browser memblokir storage
    }
  }
}

function WorkspaceView({ workspaceKey, cardFormat, isActive, showToast }) {
  const isSquareFormat = cardFormat === "square";
  const initialRef = useRef(null);
  if (initialRef.current === null) {
    initialRef.current = loadWorkspaceState(workspaceKey, cardFormat) || {
      ratio: "9:16",
      photoUrl: SAMPLE_PHOTO_URL,
      photoTransform: DEFAULT_PHOTO_TRANSFORM,
      cards: isSquareFormat ? createV2SampleCards("9:16") : createV1SampleCards("9:16"),
      isBlankPage: false,
    };
  }

  const [ratio, setRatio] = useState(initialRef.current.ratio);
  const [photoUrl, setPhotoUrl] = useState(initialRef.current.photoUrl);
  const [isBlankPage, setIsBlankPage] = useState(initialRef.current.isBlankPage);
  const [photoTransform, setPhotoTransform] = useState(initialRef.current.photoTransform);
  const [cards, setCards] = useState(initialRef.current.cards);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [newCardIds, setNewCardIds] = useState(() => new Set());
  const [copiedFormat, setCopiedFormat] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchStatus, setSearchStatus] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [exportingAction, setExportingAction] = useState("");

  const debounceTimerRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    saveWorkspaceState(workspaceKey, {
      ratio,
      photoUrl,
      isBlankPage,
      photoTransform,
      cards: cards.map((c) => normalizeCardForFormat(c, cardFormat)),
    });
  }, [workspaceKey, cardFormat, ratio, photoUrl, isBlankPage, photoTransform, cards]);

  useEffect(() => {
    return () => {
      clearTimeout(debounceTimerRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const handleSelectCard = useCallback((cardId) => {
    setSelectedCardId(cardId);
    if (cardId) {
      setNewCardIds((prev) => {
        if (!prev.has(cardId)) return prev;
        const next = new Set(prev);
        next.delete(cardId);
        return next;
      });
    }
  }, []);

  useEffect(() => {
    if (!isActive || !selectedCardId) return undefined;

    const handleGlobalPointerDown = (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;
      const insideInteractive = target.closest(
        [
          ".song-card-anchor",
          ".corner-handle",
          ".rotate-handle",
          ".song-card-delete",
          ".editor-column",
          ".app-header",
          ".stage-toolbar",
          ".export-bar",
          ".photo-transform-card",
          ".toast",
          ".app-footer",
        ].join(",")
      );
      if (!insideInteractive) {
        setSelectedCardId(null);
      }
    };

    window.addEventListener("pointerdown", handleGlobalPointerDown);
    return () => window.removeEventListener("pointerdown", handleGlobalPointerDown);
  }, [isActive, selectedCardId]);

  const handleChangeRatio = (nextRatio) => {
    if (nextRatio === ratio) return;
    const keyRatio = nextRatio === "1:1" ? "1:1" : "9:16";
    setRatio(keyRatio);

    if (isSquareFormat) {
      const preset = V2_PRESET_LAYOUTS[keyRatio];
      setCards((prev) =>
        prev.map((card, index) => {
          const slot = preset[index];
          if (!slot) return normalizeCardForFormat(card, cardFormat);
          return normalizeCardForFormat(
            {
              ...card,
              x: slot.x,
              y: slot.y,
              scaleSquare: slot.scaleSquare,
            },
            cardFormat
          );
        })
      );
    } else {
      const preset = V1_PRESET_LAYOUTS[keyRatio];
      setCards((prev) =>
        prev.map((card, index) => {
          const slot = preset[index];
          if (!slot) return card;
          return {
            ...card,
            x: slot.x,
            y: slot.y,
            rotation: slot.rotation,
            tiltX: 0,
            tiltY: 0,
            scaleCard: slot.scaleCard,
            corners: {
              tl: { ...slot.corners.tl },
              tr: { ...slot.corners.tr },
              bl: { ...slot.corners.bl },
              br: { ...slot.corners.br },
            },
          };
        })
      );
    }
  };

  const handleUploadPhoto = (file) => {
    if (!/^image\/(jpeg|png)$/i.test(file.type)) {
      showToast("Gunakan file foto berformat JPG atau PNG.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoUrl(String(reader.result));
      setIsBlankPage(false);
      setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
      showToast("Foto latar berhasil dipasang.");
    };
    reader.readAsDataURL(file);
  };

  const handleBlankPage = () => {
    setPhotoUrl("");
    setIsBlankPage(true);
    setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
    showToast("Latar diubah ke Blank Page.");
  };

  const handlePreset1Bg = () => {
    setPhotoUrl(SAMPLE_PHOTO_URL);
    setIsBlankPage(false);
    setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
    showToast("Latar diubah ke Preset 1.");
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
            ? normalizeCardForFormat(
              {
                ...c,
                title: track.trackName || "Tanpa judul",
                artist: track.artistName || "Artis tidak diketahui",
                coverUrl: coverHiRes,
              },
              cardFormat
            )
            : c
        )
      );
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
        rotation: isSquareFormat ? 0 : pos.rotation,
        tiltX: isSquareFormat ? 0 : pos.tiltX,
        tiltY: isSquareFormat ? 0 : pos.tiltY,
        scaleCard: 1,
        scaleSquare: 1,
        corners: isSquareFormat ? createDefaultCorners() : pos.corners,
      },
      cardFormat
    );

    setCards((prev) => [...prev, newCard]);
    setNewCardIds((prev) => {
      const next = new Set(prev);
      next.add(newCard.id);
      return next;
    });
    showToast(`Ditambahkan: ${newCard.title}`);
  };

  const handleMoveCard = useCallback((cardId, x, y) => {
    setCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? {
            ...c,
            x: clamp(Math.round(x * 10) / 10, 0, 100),
            y: clamp(Math.round(y * 10) / 10, 0, 100),
          }
          : c
      )
    );
  }, []);

  const handleMoveCorner = useCallback(
    (cardId, cornerKey, dx, dy) => {
      if (isSquareFormat) return;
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
    [isSquareFormat]
  );

  const handleSetAllCorners = useCallback(
    (cardId, nextCorners) => {
      if (isSquareFormat) return;
      setCards((prev) =>
        prev.map((c) => (c.id === cardId ? { ...c, corners: nextCorners } : c))
      );
    },
    [isSquareFormat]
  );

  const handleSetRotation = useCallback(
    (cardId, rotation) => {
      if (isSquareFormat) return;
      setCards((prev) =>
        prev.map((c) => (c.id === cardId ? { ...c, rotation: clamp(rotation, -45, 45) } : c))
      );
    },
    [isSquareFormat]
  );

  const handleSetScale = useCallback(
    (cardId, scale) => {
      const key = getScaleKey(cardFormat);
      setCards((prev) =>
        prev.map((c) =>
          c.id === cardId
            ? { ...c, [key]: Math.round(clamp(scale, 0.5, 2) * 100) / 100 }
            : c
        )
      );
    },
    [cardFormat]
  );

  const handleCopyFormat = useCallback(
    (card) => {
      const corners = isSquareFormat
        ? createDefaultCorners()
        : card.corners || createDefaultCorners();
      setCopiedFormat({
        rotation: isSquareFormat ? 0 : card.rotation || 0,
        tiltX: isSquareFormat ? 0 : card.tiltX || 0,
        tiltY: isSquareFormat ? 0 : card.tiltY || 0,
        scale: getCardScale(card, cardFormat),
        corners: {
          tl: { ...corners.tl },
          tr: { ...corners.tr },
          br: { ...corners.br },
          bl: { ...corners.bl },
        },
      });
      showToast(`Format dari "${card.title}" disalin.`);
    },
    [cardFormat, isSquareFormat, showToast]
  );

  const handlePasteFormat = useCallback(
    (cardId) => {
      if (!copiedFormat) return;
      const key = getScaleKey(cardFormat);
      setCards((prev) =>
        prev.map((c) =>
          c.id === cardId
            ? normalizeCardForFormat(
              {
                ...c,
                rotation: isSquareFormat ? 0 : copiedFormat.rotation,
                tiltX: isSquareFormat ? 0 : copiedFormat.tiltX,
                tiltY: isSquareFormat ? 0 : copiedFormat.tiltY,
                [key]: copiedFormat.scale ?? 1,
                corners: isSquareFormat
                  ? createDefaultCorners()
                  : {
                    tl: { ...copiedFormat.corners.tl },
                    tr: { ...copiedFormat.corners.tr },
                    br: { ...copiedFormat.corners.br },
                    bl: { ...copiedFormat.corners.bl },
                  },
              },
              cardFormat
            )
            : c
        )
      );
      showToast(isSquareFormat ? "Ukuran berhasil diterapkan." : "Format perspektif diterapkan.");
    },
    [cardFormat, isSquareFormat, copiedFormat, showToast]
  );

  const handlePasteMirrorFormat = (cardId) => {
    if (isSquareFormat || !copiedFormat) return;
    const cf = copiedFormat;
    const key = getScaleKey(cardFormat);
    setCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? {
            ...c,
            rotation: -cf.rotation,
            tiltX: cf.tiltX,
            tiltY: -cf.tiltY,
            [key]: cf.scale ?? 1,
            corners: {
              tl: { x: -cf.corners.tr.x, y: cf.corners.tr.y },
              tr: { x: -cf.corners.tl.x, y: cf.corners.tl.y },
              br: { x: -cf.corners.bl.x, y: cf.corners.bl.y },
              bl: { x: -cf.corners.br.x, y: cf.corners.br.y },
            },
          }
          : c
      )
    );
    showToast("Format perspektif mirror diterapkan.");
  };

  useEffect(() => {
    if (!isActive) return undefined;

    const handleKeyDown = (e) => {
      const target = e.target;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;

      const sel = window.getSelection?.();
      if (sel && sel.toString().length > 0) return;

      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;

      const key = e.key.toLowerCase();
      if (key === "c" && selectedCardId) {
        const card = cards.find((c) => c.id === selectedCardId);
        if (card) {
          e.preventDefault();
          handleCopyFormat(card);
        }
      } else if (key === "v" && selectedCardId && copiedFormat) {
        e.preventDefault();
        handlePasteFormat(selectedCardId);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isActive, selectedCardId, cards, copiedFormat, handleCopyFormat, handlePasteFormat]);

  const handleResetCardTransform = (cardId) => {
    const key = getScaleKey(cardFormat);
    setCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? {
            ...c,
            rotation: 0,
            tiltX: 0,
            tiltY: 0,
            [key]: 1,
            corners: createDefaultCorners(),
          }
          : c
      )
    );
  };

  const handleDeleteCard = (cardId) => {
    const target = cards.find((c) => c.id === cardId);
    const nextCards = cards.filter((c) => c.id !== cardId);
    setCards(nextCards);
    if (selectedCardId === cardId) {
      setSelectedCardId(null);
    }
    setNewCardIds((prev) => {
      if (!prev.has(cardId)) return prev;
      const next = new Set(prev);
      next.delete(cardId);
      return next;
    });
    if (target) showToast(`Kartu "${target.title}" dihapus.`);
  };

  const handleClearAllCards = () => {
    if (cards.length === 0) return;
    if (!window.confirm("Hapus semua kartu dari kanvas?")) return;
    setCards([]);
    setSelectedCardId(null);
    setNewCardIds(new Set());
    showToast("Semua kartu dihapus.");
  };

  const handleDownload = async () => {
    setExportingAction("download");
    try {
      const normalizedCards = cards.map((c) => normalizeCardForFormat(c, cardFormat));
      const blob = await renderExportPngBlob({
        ratio,
        photoUrl: isBlankPage ? "" : photoUrl,
        photoTransform,
        cards: normalizedCards,
        editorPage: "corner",
        cardFormat,
      });
      const suffix = ratio === "9:16" ? "9x16" : "1x1";
      downloadBlob(blob, `storymatcha-${workspaceKey}-${suffix}.png`);
      showToast("PNG berhasil diunduh.");
    } catch (_err) {
      showToast("Gagal mengekspor PNG. Coba hapus atau ganti sampul yang bermasalah.");
    } finally {
      setExportingAction("");
    }
  };

  const hasPhoto = Boolean(photoUrl) && !isBlankPage;

  return (
    <main className="workspace" style={isActive ? undefined : { display: "none" }}>
      <CanvasStage
        editorPage="corner"
        cardFormat={cardFormat}
        ratio={ratio}
        photoUrl={photoUrl}
        isBlankPage={isBlankPage}
        photoTransform={photoTransform}
        cards={cards}
        selectedCardId={selectedCardId}
        newCardIds={newCardIds}
        exportingAction={exportingAction}
        onChangeRatio={handleChangeRatio}
        onUploadPhoto={handleUploadPhoto}
        onBlankPage={handleBlankPage}
        onPreset1Bg={handlePreset1Bg}
        onChangePhotoTransform={setPhotoTransform}
        onSelectCard={handleSelectCard}
        onMoveCard={handleMoveCard}
        onMoveCorner={handleMoveCorner}
        onSetAllCorners={handleSetAllCorners}
        onSetRotation={handleSetRotation}
        onSetScale={handleSetScale}
        onDeleteCard={handleDeleteCard}
        onDownload={handleDownload}
      />

      <EditorPanel
        cardFormat={cardFormat}
        cards={cards}
        selectedCardId={selectedCardId}
        hasCopiedFormat={Boolean(copiedFormat)}
        hasPhoto={hasPhoto}
        photoTransform={photoTransform}
        searchQuery={searchQuery}
        searchStatus={searchStatus}
        searchResults={searchResults}
        onSearchQueryChange={handleSearchQueryChange}
        onSearchSubmit={handleSearchSubmit}
        onClearSearch={handleClearSearch}
        onAddTrack={handleAddOrReplaceTrack}
        onSelectCard={handleSelectCard}
        onMoveCard={handleMoveCard}
        onSetRotation={handleSetRotation}
        onSetScale={handleSetScale}
        onChangePhotoTransform={setPhotoTransform}
        onResetPhotoTransform={() => setPhotoTransform(DEFAULT_PHOTO_TRANSFORM)}
        onCopyFormat={handleCopyFormat}
        onPasteFormat={handlePasteFormat}
        onPasteMirrorFormat={handlePasteMirrorFormat}
        onResetCardTransform={handleResetCardTransform}
        onDeleteCard={handleDeleteCard}
        onClearAllCards={handleClearAllCards}
      />
    </main>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState(() => loadActivePage());
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PAGE_KEY, activePage);
    } catch (_err) {
      // Abaikan jika storage tidak tersedia
    }
  }, [activePage]);

  const showToast = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 3200);
  }, []);

  useEffect(() => {
    return () => clearTimeout(toastTimerRef.current);
  }, []);

  return (
    <>
      <Header activePage={activePage} onSwitchPage={setActivePage} />

      <WorkspaceView
        workspaceKey="v1"
        cardFormat="card"
        isActive={activePage === "v1"}
        showToast={showToast}
      />

      <WorkspaceView
        workspaceKey="v2"
        cardFormat="square"
        isActive={activePage === "v2"}
        showToast={showToast}
      />

      <footer className="app-footer">
        <a
          href="https://yushamedia.netlify.app"
          target="_blank"
          rel="noopener noreferrer"
          className="footer-link"
        >
          YushaMedia
        </a>
        <span className="footer-sep" aria-hidden="true">·</span>
        <a
          href="https://yushagram.netlify.app/"
          target="_blank"
          rel="noopener noreferrer"
          className="footer-link"
        >
          YushaGram
        </a>
        <span className="footer-sep" aria-hidden="true">·</span>
        <a
          href="https://saweria.co/refisiku"
          target="_blank"
          rel="noopener noreferrer"
          className="footer-link footer-support"
        >
          Support · saweria.co/refisiku
        </a>
      </footer>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}