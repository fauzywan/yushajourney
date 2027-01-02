import { useRef } from "react";
import { MAX_CARDS, clamp } from "../constants.js";
import { makeCoverFallback } from "../utils/artwork.js";

export default function EditorPanel({
  activePage,
  cards,
  selectedCardId,
  isPerspectiveActive,
  hasCopiedFormat,
  searchQuery,
  searchStatus,
  searchResults,
  photoUrl,
  photoTransform,
  isPhotoLocked = false,
  onSearchQueryChange,
  onSearchSubmit,
  onClearSearch,
  onAddTrack,
  onSelectCard,
  onTogglePerspective,
  onMoveCard,
  onSetRotation,
  onSetCardScale,
  onSetCardStyle,
  onCopyFormat,
  onPasteFormat,
  onPasteMirrorFormat,
  onResetCardTransform,
  onDeleteCard,
  onChangePhotoTransform,
  onResetPhotoTransform,
  onTogglePhotoLock,
}) {
  const searchInputRef = useRef(null);
  const isV2 = activePage === "v2";
  const selectedCard = cards.find((c) => c.id === selectedCardId) || null;
  const photoScalePct = Math.round((photoTransform.scale ?? 1) * 100);
  const photoScaleSliderMax = Math.max(300, Math.ceil(photoScalePct / 50) * 50);

  const scalePct = selectedCard
    ? Math.round((isV2 ? selectedCard.scaleSquare ?? 0.84 : selectedCard.scaleCard ?? 1) * 100)
    : 100;
  const cardScaleSliderMax = Math.max(250, Math.ceil(scalePct / 50) * 50);

  const defaultWidth = isV2 ? 108 : 190;
  const defaultHeight = isV2 ? 108 : 58;
  const cardWidthVal = selectedCard?.cardWidth ?? defaultWidth;
  const cardHeightVal = selectedCard?.cardHeight ?? defaultHeight;
  const cardRadiusVal = selectedCard?.cardRadius ?? 12;

  return (
    <aside className="editor-column" aria-label="Cari dan atur kartu lagu">
      <section className="panel-card search-panel">
        <div className="panel-head">
          <h2>Pencarian</h2>
          <span className="muted-note">
            {cards.length}/{MAX_CARDS}
          </span>
        </div>

        <form
          className="search-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit(searchQuery);
          }}
        >
          <label className="sr-only" htmlFor={`searchInput-${activePage}`}>
            Cari judul atau artis
          </label>
          <input
            ref={searchInputRef}
            id={`searchInput-${activePage}`}
            type="search"
            className="input-field"
            placeholder="Cari judul atau artis..."
            autoComplete="off"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
          />
          <div className="button-row">
            <button type="submit" className="btn btn-primary btn-sm">
              Cari
            </button>
            {searchQuery.length > 0 && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  onClearSearch();
                  searchInputRef.current?.focus();
                }}
              >
                Bersihkan
              </button>
            )}
            {selectedCardId && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onSelectCard(null)}
              >
                Batal Pilih
              </button>
            )}
          </div>
        </form>

        {searchStatus && (
          <div className="muted-note" role="status" aria-live="polite">
            {searchStatus}
          </div>
        )}

        {searchResults.length > 0 && (
          <ul className="search-results" aria-label="Hasil pencarian">
            {searchResults.map((track) => (
              <li
                key={track.trackId || `${track.trackName}-${track.artistName}`}
                className="result-item"
              >
                <img
                  className="result-cover"
                  src={track.artworkUrl100 || makeCoverFallback(track.trackName)}
                  alt={track.trackName || "Sampul"}
                  loading="lazy"
                />
                <div className="result-meta">
                  <p className="result-title">{track.trackName || "Tanpa judul"}</p>
                  <p className="result-artist">{track.artistName || "Artis tidak diketahui"}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={!selectedCardId && cards.length >= MAX_CARDS}
                  onClick={() => onAddTrack(track)}
                >
                  {selectedCardId ? "Ganti" : "Tambah"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel-card cards-panel">
        <div className="panel-head">
          <h2>Kartu</h2>
          <div className="button-row">
            <button
              type="button"
              className="btn btn-outline btn-xs"
              disabled={!selectedCard}
              onClick={() => selectedCard && onResetCardTransform(selectedCard.id)}
            >
              Reset
            </button>
            <button
              type="button"
              className="btn btn-danger-outline btn-xs"
              disabled={!selectedCard}
              onClick={() => selectedCard && onDeleteCard(selectedCard.id)}
            >
              Hapus
            </button>
          </div>
        </div>

        {!selectedCard ? (
          <p className="muted-note">
            Pilih kartu di kanvas untuk mengatur posisi, ukuran{isV2 ? "" : ", rotasi, dan perspektif"}.
          </p>
        ) : (
          <div className={`card-editor-item is-selected${isPerspectiveActive ? " is-perspective" : ""}`}>
            <div className="card-editor-top">
              <img
                className="card-editor-cover"
                src={selectedCard.coverUrl}
                alt={selectedCard.title}
                onError={(e) => {
                  e.currentTarget.src = makeCoverFallback(selectedCard.title);
                }}
              />
              <div className="card-editor-meta">
                <p className="card-editor-title">{selectedCard.title}</p>
                <p className="card-editor-artist">{selectedCard.artist}</p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                aria-label="Tutup pengaturan kartu"
                onClick={() => onSelectCard(null)}
              >
                ×
              </button>
            </div>

            <div className="slider-group">
              <div className="slider-row">
                <span className="slider-label">Posisi X (%)</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`Slider posisi X ${selectedCard.title}`}
                  min={0}
                  max={100}
                  step={0.5}
                  value={selectedCard.x}
                  onChange={(e) => onMoveCard(selectedCard.id, Number(e.target.value), selectedCard.y)}
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`Angka posisi X ${selectedCard.title}`}
                  min={0}
                  max={100}
                  step={0.5}
                  value={selectedCard.x}
                  onChange={(e) =>
                    onMoveCard(
                      selectedCard.id,
                      clamp(Number(e.target.value) || 0, 0, 100),
                      selectedCard.y
                    )
                  }
                />
              </div>

              <div className="slider-row">
                <span className="slider-label">Posisi Y (%)</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`Slider posisi Y ${selectedCard.title}`}
                  min={0}
                  max={100}
                  step={0.5}
                  value={selectedCard.y}
                  onChange={(e) => onMoveCard(selectedCard.id, selectedCard.x, Number(e.target.value))}
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`Angka posisi Y ${selectedCard.title}`}
                  min={0}
                  max={100}
                  step={0.5}
                  value={selectedCard.y}
                  onChange={(e) =>
                    onMoveCard(
                      selectedCard.id,
                      selectedCard.x,
                      clamp(Number(e.target.value) || 0, 0, 100)
                    )
                  }
                />
              </div>

              {!isV2 && (
                <div className="slider-row">
                  <span className="slider-label">Rotasi</span>
                  <input
                    type="range"
                    className="range-slider"
                    aria-label={`Slider rotasi ${selectedCard.title}`}
                    min={-45}
                    max={45}
                    step={0.5}
                    value={selectedCard.rotation || 0}
                    onChange={(e) => onSetRotation(selectedCard.id, Number(e.target.value))}
                  />
                  <input
                    type="number"
                    className="input-field num-input"
                    aria-label={`Angka rotasi ${selectedCard.title}`}
                    min={-45}
                    max={45}
                    step={0.5}
                    value={selectedCard.rotation || 0}
                    onChange={(e) => onSetRotation(selectedCard.id, Number(e.target.value) || 0)}
                  />
                </div>
              )}

              <div className="slider-row">
                <span className="slider-label">Ukuran (%)</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`Slider ukuran ${selectedCard.title}`}
                  min={50}
                  max={cardScaleSliderMax}
                  step={1}
                  value={scalePct}
                  onChange={(e) => onSetCardScale(selectedCard.id, Number(e.target.value) / 100)}
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`Angka ukuran ${selectedCard.title}`}
                  min={50}
                  step={1}
                  value={scalePct}
                  onChange={(e) =>
                    onSetCardScale(selectedCard.id, (Number(e.target.value) || 100) / 100)
                  }
                />
              </div>

              <div className="slider-row">
                <span className="slider-label">Lebar (px)</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`Slider lebar ${selectedCard.title}`}
                  min={60}
                  max={Math.max(360, cardWidthVal)}
                  step={1}
                  value={cardWidthVal}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, { cardWidth: Number(e.target.value) })
                  }
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`Angka lebar ${selectedCard.title}`}
                  min={60}
                  step={1}
                  value={cardWidthVal}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, {
                      cardWidth: Math.max(60, Number(e.target.value) || defaultWidth),
                    })
                  }
                />
              </div>

              <div className="slider-row">
                <span className="slider-label">Panjang (px)</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`Slider panjang ${selectedCard.title}`}
                  min={44}
                  max={Math.max(240, cardHeightVal)}
                  step={1}
                  value={cardHeightVal}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, { cardHeight: Number(e.target.value) })
                  }
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`Angka panjang ${selectedCard.title}`}
                  min={44}
                  step={1}
                  value={cardHeightVal}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, {
                      cardHeight: Math.max(44, Number(e.target.value) || defaultHeight),
                    })
                  }
                />
              </div>

              <div className="slider-row">
                <span className="slider-label">Rounded (px)</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`Slider rounded ${selectedCard.title}`}
                  min={0}
                  max={Math.max(60, cardRadiusVal)}
                  step={1}
                  value={cardRadiusVal}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, { cardRadius: Number(e.target.value) })
                  }
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`Angka rounded ${selectedCard.title}`}
                  min={0}
                  step={1}
                  value={cardRadiusVal}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, {
                      cardRadius: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
            </div>

            {!isV2 && (
              <div className="perspective-control-box">
                <button
                  type="button"
                  className={`btn btn-sm ${isPerspectiveActive ? "btn-perspective-active" : "btn-outline"}`}
                  aria-pressed={isPerspectiveActive}
                  onClick={() => onTogglePerspective(selectedCard.id)}
                >
                  {isPerspectiveActive ? "Keluar Perspektif" : "Perspektif"}
                </button>
                <p className="muted-note perspective-hint">
                  {isPerspectiveActive
                    ? "Mode perspektif aktif. Geser tiap sudut bebas, atau klik area kosong kanvas untuk keluar."
                    : "Tekan dua kali pada kartu untuk mengatur perspektif."}
                </p>
              </div>
            )}

            <div className="card-editor-actions">
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => onCopyFormat(selectedCard)}
              >
                Salin Format
              </button>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                disabled={!hasCopiedFormat}
                onClick={() => onPasteFormat(selectedCard.id)}
              >
                Tempel Format
              </button>
              {!isV2 && (
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  disabled={!hasCopiedFormat}
                  onClick={() => onPasteMirrorFormat(selectedCard.id)}
                >
                  Tempel Mirror
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="panel-card photo-transform-card">
        <div className="panel-head">
          <h2>Atur Foto</h2>
          <div className="button-row">
            <button
              type="button"
              className={`btn btn-xs ${isPhotoLocked ? "btn-primary" : "btn-outline"}`}
              aria-pressed={isPhotoLocked}
              disabled={!photoUrl}
              onClick={onTogglePhotoLock}
            >
              {isPhotoLocked ? "Buka Kunci" : "Kunci Foto"}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              disabled={!photoUrl || isPhotoLocked}
              onClick={onResetPhotoTransform}
            >
              Reset Foto
            </button>
          </div>
        </div>

        <div className="slider-group">
          <div className="slider-row">
            <label className="slider-label" htmlFor={`photoScaleRange-${activePage}`}>
              Ukuran Foto
            </label>
            <input
              id={`photoScaleRange-${activePage}`}
              type="range"
              className="range-slider"
              min={50}
              max={photoScaleSliderMax}
              step={5}
              disabled={!photoUrl || isPhotoLocked}
              value={photoScalePct}
              onChange={(e) =>
                onChangePhotoTransform({
                  ...photoTransform,
                  scale: Math.max(0.5, Number(e.target.value) / 100),
                })
              }
            />
            <input
              type="number"
              className="input-field num-input"
              aria-label="Ukuran foto persen"
              min={50}
              step={5}
              disabled={!photoUrl || isPhotoLocked}
              value={photoScalePct}
              onChange={(e) =>
                onChangePhotoTransform({
                  ...photoTransform,
                  scale: Math.max(0.5, (Number(e.target.value) || 100) / 100),
                })
              }
            />
          </div>

          <div className="slider-row">
            <label className="slider-label" htmlFor={`photoXRange-${activePage}`}>
              Posisi X
            </label>
            <input
              id={`photoXRange-${activePage}`}
              type="range"
              className="range-slider"
              min={-50}
              max={50}
              step={1}
              disabled={!photoUrl || isPhotoLocked}
              value={photoTransform.x}
              onChange={(e) =>
                onChangePhotoTransform({
                  ...photoTransform,
                  x: clamp(Number(e.target.value), -50, 50),
                })
              }
            />
            <input
              type="number"
              className="input-field num-input"
              aria-label="Posisi X foto"
              min={-50}
              max={50}
              step={1}
              disabled={!photoUrl || isPhotoLocked}
              value={photoTransform.x}
              onChange={(e) =>
                onChangePhotoTransform({
                  ...photoTransform,
                  x: clamp(Number(e.target.value) || 0, -50, 50),
                })
              }
            />
          </div>

          <div className="slider-row">
            <label className="slider-label" htmlFor={`photoYRange-${activePage}`}>
              Posisi Y
            </label>
            <input
              id={`photoYRange-${activePage}`}
              type="range"
              className="range-slider"
              min={-50}
              max={50}
              step={1}
              disabled={!photoUrl || isPhotoLocked}
              value={photoTransform.y}
              onChange={(e) =>
                onChangePhotoTransform({
                  ...photoTransform,
                  y: clamp(Number(e.target.value), -50, 50),
                })
              }
            />
            <input
              type="number"
              className="input-field num-input"
              aria-label="Posisi Y foto"
              min={-50}
              max={50}
              step={1}
              disabled={!photoUrl || isPhotoLocked}
              value={photoTransform.y}
              onChange={(e) =>
                onChangePhotoTransform({
                  ...photoTransform,
                  y: clamp(Number(e.target.value) || 0, -50, 50),
                })
              }
            />
          </div>
        </div>
      </section>
    </aside>
  );
}