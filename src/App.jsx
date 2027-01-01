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
import { SAMPLE_PHOTO_URL, createSampleCards, makeCoverFallback } from "./utils/artwork.js";
import { downloadBlob, renderExportPngBlob } from "./utils/exportPng.js";

const DEFAULT_PHOTO_TRANSFORM = { x: 0, y: 0, scale: 1 };

export default function App() {
  const [editorPage, setEditorPage] = useState("slider"); // "slider" (v1) | "corner" (v2)
  const [ratio, setRatio] = useState("9:16");
  const [photoUrl, setPhotoUrl] = useState(SAMPLE_PHOTO_URL);
  const [photoTransform, setPhotoTransform] = useState(DEFAULT_PHOTO_TRANSFORM);
  const [cards, setCards] = useState(() => createSampleCards());
  const [selectedCardId, setSelectedCardId] = useState("sample-1");
  const [replacingCardId, setReplacingCardId] = useState(null);
  const [copiedFormat, setCopiedFormat] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchStatus, setSearchStatus] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [exportingAction, setExportingAction] = useState("");
  const [toast, setToast] = useState("");

  const toastTimerRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const abortRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 3200);
  }, []);

  useEffect(() => {
    return () => {
      clearTimeout(toastTimerRef.current);
      clearTimeout(debounceTimerRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const handleUploadPhoto = (file) => {
    if (!/^image\/(jpeg|png)$/i.test(file.type)) {
      showToast("Gunakan file foto berformat JPG atau PNG.");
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

  const handleRemovePhoto = () => {
    setPhotoUrl("");
    setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
    showToast("Foto latar dihapus.");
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

  const handleAddTrack = (track) => {
    const coverHiRes = track.artworkUrl100
      ? track.artworkUrl100.replace("100x100bb", "600x600bb")
      : makeCoverFallback(track.trackName);

    if (replacingCardId) {
      setCards((prev) =>
        prev.map((c) =>
          c.id === replacingCardId
            ? {
                ...c,
                title: track.trackName || "Tanpa judul",
                artist: track.artistName || "Artis tidak diketahui",
                coverUrl: coverHiRes,
              }
            : c
        )
      );
      setSelectedCardId(replacingCardId);
      setReplacingCardId(null);
      showToast(`Diganti ke: ${track.trackName || "Tanpa judul"}`);
      return;
    }

    if (cards.length >= MAX_CARDS) {
      showToast(`Maksimal ${MAX_CARDS} kartu per gambar.`);
      return;
    }

    const pos = generateCardPosition();
    const newCard = {
      id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: track.trackName || "Tanpa judul",
      artist: track.artistName || "Artis tidak diketahui",
      coverUrl: coverHiRes,
      story: "",
      x: pos.x,
      y: pos.y,
      rotation: pos.rotation,
      tiltX: pos.tiltX,
      tiltY: pos.tiltY,
      corners: pos.corners,
    };

    setCards((prev) => [...prev, newCard]);
    setSelectedCardId(newCard.id);
    showToast(`Ditambahkan: ${newCard.title}`);
  };

  const handleMoveCard = useCallback((cardId, x, y) => {
    setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, x, y } : c)));
  }, []);

  const handleMoveCorner = useCallback((cardId, cornerKey, dx, dy) => {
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
  }, []);

  const handleSetAllCorners = useCallback((cardId, nextCorners) => {
    setCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, corners: nextCorners } : c))
    );
  }, []);

  const handleUpdateStory = (cardId, story) => {
    setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, story } : c)));
  };

  const handleSetRotation = (cardId, rotation) => {
    setCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, rotation: clamp(rotation, -45, 45) } : c))
    );
  };

  const handleSetPerspective = (cardId, tiltX, tiltY) => {
    setCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? { ...c, tiltX: clamp(tiltX, -30, 30), tiltY: clamp(tiltY, -30, 30) }
          : c
      )
    );
  };

  const handleCopyFormat = (card) => {
    const corners = card.corners || createDefaultCorners();
    setCopiedFormat({
      rotation: card.rotation || 0,
      tiltX: card.tiltX || 0,
      tiltY: card.tiltY || 0,
      corners: {
        tl: { ...corners.tl },
        tr: { ...corners.tr },
        br: { ...corners.br },
        bl: { ...corners.bl },
      },
    });
    showToast(`Format dari "${card.title}" disalin.`);
  };

  const handlePasteFormat = (cardId) => {
    if (!copiedFormat) return;
    setCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? {
              ...c,
              rotation: copiedFormat.rotation,
              tiltX: copiedFormat.tiltX,
              tiltY: copiedFormat.tiltY,
              corners: {
                tl: { ...copiedFormat.corners.tl },
                tr: { ...copiedFormat.corners.tr },
                br: { ...copiedFormat.corners.br },
                bl: { ...copiedFormat.corners.bl },
              },
            }
          : c
      )
    );
    showToast("Format perspektif diterapkan.");
  };

  const handlePasteMirrorFormat = (cardId) => {
    if (!copiedFormat) return;
    const cf = copiedFormat;
    setCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? {
              ...c,
              rotation: -cf.rotation,
              tiltX: cf.tiltX,
              tiltY: -cf.tiltY,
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

  const handleResetCardTransform = (cardId) => {
    setCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? { ...c, rotation: 0, tiltX: 0, tiltY: 0, corners: createDefaultCorners() }
          : c
      )
    );
  };

  const handleDeleteCard = (cardId) => {
    const target = cards.find((c) => c.id === cardId);
    const nextCards = cards.filter((c) => c.id !== cardId);
    setCards(nextCards);
    if (selectedCardId === cardId) {
      setSelectedCardId(nextCards[0]?.id || null);
    }
    if (replacingCardId === cardId) {
      setReplacingCardId(null);
    }
    if (target) showToast(`Kartu "${target.title}" dihapus.`);
  };

  const handleClearAllCards = () => {
    if (cards.length === 0) return;
    if (!window.confirm("Hapus semua kartu dari kanvas?")) return;
    setCards([]);
    setSelectedCardId(null);
    setReplacingCardId(null);
    showToast("Semua kartu dihapus.");
  };

  const handleShuffle = () => {
    setCards((prev) => prev.map((card) => ({ ...card, ...generateCardPosition() })));
    showToast("Posisi kartu diacak.");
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
      downloadBlob(blob, `song-card-${suffix}.png`);
      showToast("PNG berhasil diunduh.");
    } catch (_err) {
      showToast("Gagal mengekspor PNG. Coba hapus atau ganti sampul yang bermasalah.");
    } finally {
      setExportingAction("");
    }
  };

  const handleShare = async () => {
    setExportingAction("share");
    try {
      const blob = await renderExportPngBlob({
        ratio,
        photoUrl,
        photoTransform,
        cards,
        editorPage,
      });
      const suffix = ratio === "9:16" ? "9x16" : "1x1";
      const file = new File([blob], `song-card-${suffix}.png`, { type: "image/png" });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "Song Card",
        });
        showToast("Berhasil membuka menu berbagi.");
      } else {
        downloadBlob(blob, `song-card-${suffix}.png`);
        showToast("Browser ini belum mendukung berbagi langsung. PNG otomatis diunduh.");
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        showToast("Gagal membagikan gambar. Coba gunakan tombol Unduh PNG.");
      }
    } finally {
      setExportingAction("");
    }
  };

  return (
    <>
      <Header editorPage={editorPage} onSwitchEditorPage={setEditorPage} />

      <main className="workspace">
        <CanvasStage
          editorPage={editorPage}
          ratio={ratio}
          photoUrl={photoUrl}
          photoTransform={photoTransform}
          cards={cards}
          selectedCardId={selectedCardId}
          exportingAction={exportingAction}
          onChangeRatio={setRatio}
          onShuffle={handleShuffle}
          onUploadPhoto={handleUploadPhoto}
          onRemovePhoto={handleRemovePhoto}
          onChangePhotoTransform={setPhotoTransform}
          onResetPhotoTransform={() => setPhotoTransform(DEFAULT_PHOTO_TRANSFORM)}
          onSelectCard={setSelectedCardId}
          onMoveCard={handleMoveCard}
          onMoveCorner={handleMoveCorner}
          onSetAllCorners={handleSetAllCorners}
          onSetRotation={handleSetRotation}
          onDeleteCard={handleDeleteCard}
          onShare={handleShare}
          onDownload={handleDownload}
        />

        <EditorPanel
          editorPage={editorPage}
          cards={cards}
          selectedCardId={selectedCardId}
          replacingCardId={replacingCardId}
          hasCopiedFormat={Boolean(copiedFormat)}
          searchQuery={searchQuery}
          searchStatus={searchStatus}
          searchResults={searchResults}
          onSearchQueryChange={handleSearchQueryChange}
          onSearchSubmit={handleSearchSubmit}
          onClearSearch={handleClearSearch}
          onAddTrack={handleAddTrack}
          onSelectCard={setSelectedCardId}
          onToggleReplace={(cardId) => {
            setReplacingCardId((prev) => (prev === cardId ? null : cardId));
            setSelectedCardId(cardId);
          }}
          onUpdateStory={handleUpdateStory}
          onSetRotation={handleSetRotation}
          onSetPerspective={handleSetPerspective}
          onMoveCorner={handleMoveCorner}
          onCopyFormat={handleCopyFormat}
          onPasteFormat={handlePasteFormat}
          onPasteMirrorFormat={handlePasteMirrorFormat}
          onResetCardTransform={handleResetCardTransform}
          onDeleteCard={handleDeleteCard}
          onClearAllCards={handleClearAllCards}
        />
      </main>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}
