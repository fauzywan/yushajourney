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
const STORAGE_ACTIVE_PAGE_KEY = "storymatcha:activePage";
const STORAGE_WORKSPACE_KEYS = {
  v1: "storymatcha:workspace:v1",
  v2: "storymatcha:workspace:v2",
};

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
  if (isV2) {
    return {
      ...card,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      corners: createDefaultCorners(),
      scaleSquare: Math.max(0.5, Number(card.scaleSquare ?? 0.84) || 0.84),
      scaleCard: Math.max(0.5, Number(card.scaleCard ?? 1) || 1),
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
  };

  function createInitialWorkspace(page) {
    const ratio = "9:16";
    const cards = (page === "v2" ? createV2SampleCards(ratio) : createV1SampleCards(ratio)).map(
      (c) => normalizeCardForFormat(c, page)
    );
    return {
      ratio,
      photoUrl: SAMPLE_PHOTO_URL,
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
      return () => {
        clearTimeout(debounceTimerRef.current);
        abortRef.current?.abort();
      };
    }, []);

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
      const presetList = isV2 ? V2_PRESET_LAYOUTS[nextRatio] : V1_PRESET_LAYOUTS[nextRatio];
      if (Array.isArray(presetList)) {
        const presetById = new Map(presetList.map((item) => [item.id, item]));
        setCards((prev) =>
          prev.map((card) => {
            const layout = presetById.get(card.id);
            if (!layout) return card;
            return normalizeCardForFormat(
              {
                ...card,
                x: layout.x,
                y: layout.y,
                rotation: layout.rotation ?? card.rotation,
                scaleCard: layout.scaleCard ?? card.scaleCard,
                scaleSquare: layout.scaleSquare ?? card.scaleSquare,
                corners: layout.corners
                  ? {
                    tl: { ...layout.corners.tl },
                    tr: { ...layout.corners.tr },
                    bl: { ...layout.corners.bl },
                    br: { ...layout.corners.br },
                  }
                  : card.corners,
              },
              page
            );
          })
        );
      }
      showToast(`Rasio diubah ke ${nextRatio}.`);
    };

    const handlePreset1Cards = () => {
      const defaults = (isV2 ? createV2SampleCards(ratio) : createV1SampleCards(ratio)).map((c) =>
        normalizeCardForFormat(c, page)
      );
      setCards(defaults);
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast("Preset 1 diterapkan.");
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
        setPhotoUrl(String(reader.result));
        setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
        showToast("Foto latar berhasil dipasang.");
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
        const clamped = Math.round(Math.max(0.5, Number(nextScale) || 0.5) * 100) / 100;
        setCards((prev) =>
          prev.map((c) => {
            if (c.id !== cardId) return c;
            return isV2 ? { ...c, scaleSquare: clamped } : { ...c, scaleCard: clamped };
          })
        );
      },
      [isV2]
    );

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

    const handleClearAllCards = () => {
      if (cards.length === 0) return;
      if (!window.confirm("Hapus semua kartu dari kanvas?")) return;
      setCards([]);
      setSelectedCardId(null);
      setPerspectiveCardId(null);
      setNewCardIds([]);
      showToast("Semua kartu dihapus.");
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
          cards={cards}
          selectedCardId={selectedCardId}
          perspectiveCardId={perspectiveCardId}
          newCardIds={newCardIds}
          exportingAction={exportingAction}
          onChangeRatio={handleChangeRatio}
          onUploadPhoto={handleUploadPhoto}
          onPreset1Cards={handlePreset1Cards}
          onBlankCards={handleBlankCards}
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
          cards={cards}
          selectedCardId={selectedCardId}
          isPerspectiveActive={Boolean(selectedCardId && perspectiveCardId === selectedCardId)}
          hasCopiedFormat={Boolean(copiedFormat)}
          searchQuery={searchQuery}
          searchStatus={searchStatus}
          searchResults={searchResults}
          photoUrl={photoUrl}
          photoTransform={photoTransform}
          onSearchQueryChange={handleSearchQueryChange}
          onSearchSubmit={handleSearchSubmit}
          onClearSearch={handleClearSearch}
          onAddTrack={handleAddOrReplaceTrack}
          onSelectCard={handleSelectCard}
          onTogglePerspective={handleTogglePerspective}
          onMoveCard={handleMoveCard}
          onSetRotation={handleSetRotation}
          onSetCardScale={handleSetCardScale}
          onCopyFormat={handleCopyFormat}
          onPasteFormat={handlePasteFormat}
          onPasteMirrorFormat={handlePasteMirrorFormat}
          onResetCardTransform={handleResetCardTransform}
          onDeleteCard={handleDeleteCard}
          onClearAllCards={handleClearAllCards}
          onChangePhotoTransform={setPhotoTransform}
          onResetPhotoTransform={() => setPhotoTransform(DEFAULT_PHOTO_TRANSFORM)}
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