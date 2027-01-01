import { useRef } from "react";
import { MAX_CARDS, clamp } from "../constants.js";
import { makeCoverFallback } from "../utils/artwork.js";

function getCardScale(card, cardFormat) {
  const key = cardFormat === "square" ? "scaleSquare" : "scaleCard";
  const val = card[key];
  return typeof val === "number" ? val : 1;
}

export default function EditorPanel({
  cardFormat = "card",
  cards,
  selectedCardId,
  hasCopiedFormat,
  hasPhoto = false,
  photoTransform = { x: 0, y: 0, scale: 1 },
  searchQuery,
  searchStatus,
  searchResults,
  onSearchQueryChange,
  onSearchSubmit,
  onClearSearch,
  onAddTrack,
  onSelectCard,
  onMoveCard,
  onSetRotation,
  onSetScale,
  onChangePhotoTransform,
  onResetPhotoTransform,
  onCopyFormat,
  onPasteFormat,
  onPasteMirrorFormat,
  onResetCardTransform,
  onDeleteCard,
  onClearAllCards,
}) {
  const searchInputRef = useRef(null);
  const allowPerspective = cardFormat !== "square";
  const hasSelection = Boolean(selectedCardId);
  const photoScalePct = Math.round((photoTransform.scale ?? 1) * 100);

  // Urutkan tampilan agar kartu yang sedang dipilih selalu di posisi paling atas
  const orderedCards = selectedCardId
    ? [...cards].sort((a, b) =>
      a.id === selectedCardId ? -1 : b.id === selectedCardId ? 1 : 0
    )
    : cards;

  return (
    <aside className="editor-column" aria-label="Cari dan pilih lagu">
      <section className="panel-card">
        <div className="panel-head">
          <h2>Pencarian</h2>
          {hasSelection && (
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={() => onSelectCard(null)}
            >
              Batal Pilih
            </button>
          )}
        </div>

        <form
          className="search-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit(searchQuery);
          }}
        >
          <label className="sr-only" htmlFor="searchInput">
            Cari judul atau artis
          </label>
          <input
            ref={searchInputRef}
            id="searchInput"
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
                  disabled={!hasSelection && cards.length >= MAX_CARDS}
                  onClick={() => onAddTrack(track)}
                >
                  {hasSelection ? "Ganti" : "Tambah"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h2>Kartu</h2>
          <button
            type="button"
            className="btn btn-danger-outline btn-xs"
            disabled={cards.length === 0}
            onClick={onClearAllCards}
          >
            Hapus Semua
          </button>
        </div>

        {orderedCards.length > 0 && (
          <ul className="cards-list" aria-label="Daftar kartu di kanvas">
            {orderedCards.map((card) => {
              const isSelected = card.id === selectedCardId;
              const scalePct = Math.round(getCardScale(card, cardFormat) * 100);
              const posX = Math.round((card.x ?? 50) * 10) / 10;
              const posY = Math.round((card.y ?? 50) * 10) / 10;

              return (
                <li
                  key={card.id}
                  className={`card-editor-item${isSelected ? " is-selected" : ""}`}
                >
                  <button
                    type="button"
                    className="card-editor-header"
                    aria-expanded={isSelected}
                    onClick={() => onSelectCard(isSelected ? null : card.id)}
                  >
                    <img
                      className="card-editor-cover"
                      src={card.coverUrl}
                      alt={card.title}
                      onError={(e) => {
                        e.currentTarget.src = makeCoverFallback(card.title);
                      }}
                    />
                    <div className="card-editor-meta">
                      <p className="card-editor-title">{card.title}</p>
                      <p className="card-editor-artist">{card.artist}</p>
                    </div>
                    <span className="muted-note" aria-hidden="true">
                      {isSelected ? "▾" : "▸"}
                    </span>
                  </button>

                  {isSelected && (
                    <>
                      <div className="slider-group">
                        <div className="slider-row">
                          <span className="slider-label">Posisi X (%)</span>
                          <input
                            type="range"
                            className="range-slider"
                            aria-label={`Slider posisi X ${card.title}`}
                            min={0}
                            max={100}
                            step={0.5}
                            value={posX}
                            onChange={(e) => onMoveCard(card.id, Number(e.target.value), posY)}
                          />
                          <input
                            type="number"
                            className="input-field num-input"
                            aria-label={`Angka posisi X ${card.title}`}
                            min={0}
                            max={100}
                            step={0.5}
                            value={posX}
                            onChange={(e) => onMoveCard(card.id, Number(e.target.value) || 0, posY)}
                          />
                        </div>

                        <div className="slider-row">
                          <span className="slider-label">Posisi Y (%)</span>
                          <input
                            type="range"
                            className="range-slider"
                            aria-label={`Slider posisi Y ${card.title}`}
                            min={0}
                            max={100}
                            step={0.5}
                            value={posY}
                            onChange={(e) => onMoveCard(card.id, posX, Number(e.target.value))}
                          />
                          <input
                            type="number"
                            className="input-field num-input"
                            aria-label={`Angka posisi Y ${card.title}`}
                            min={0}
                            max={100}
                            step={0.5}
                            value={posY}
                            onChange={(e) => onMoveCard(card.id, posX, Number(e.target.value) || 0)}
                          />
                        </div>

                        {allowPerspective && (
                          <div className="slider-row">
                            <span className="slider-label">Rotasi</span>
                            <input
                              type="range"
                              className="range-slider"
                              aria-label={`Slider rotasi ${card.title}`}
                              min={-45}
                              max={45}
                              step={0.5}
                              value={card.rotation || 0}
                              onChange={(e) => onSetRotation(card.id, Number(e.target.value))}
                            />
                            <input
                              type="number"
                              className="input-field num-input"
                              aria-label={`Angka rotasi ${card.title}`}
                              min={-45}
                              max={45}
                              step={0.5}
                              value={card.rotation || 0}
                              onChange={(e) => onSetRotation(card.id, Number(e.target.value) || 0)}
                            />
                          </div>
                        )}

                        <div className="slider-row">
                          <span className="slider-label">Ukuran (%)</span>
                          <input
                            type="range"
                            className="range-slider"
                            aria-label={`Slider ukuran ${card.title}`}
                            min={50}
                            max={200}
                            step={5}
                            value={scalePct}
                            onChange={(e) => onSetScale(card.id, Number(e.target.value) / 100)}
                          />
                          <input
                            type="number"
                            className="input-field num-input"
                            aria-label={`Angka ukuran ${card.title}`}
                            min={50}
                            max={200}
                            step={5}
                            value={scalePct}
                            onChange={(e) =>
                              onSetScale(card.id, (Number(e.target.value) || 100) / 100)
                            }
                          />
                        </div>
                      </div>

                      <div className="card-editor-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => searchInputRef.current?.focus()}
                        >
                          Ganti
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() => onCopyFormat(card)}
                        >
                          Salin Format
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          disabled={!hasCopiedFormat}
                          onClick={() => onPasteFormat(card.id)}
                        >
                          Tempel Format
                        </button>
                        {allowPerspective && (
                          <button
                            type="button"
                            className="btn btn-outline btn-xs"
                            disabled={!hasCopiedFormat}
                            onClick={() => onPasteMirrorFormat(card.id)}
                          >
                            Tempel Mirror
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => onResetCardTransform(card.id)}
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-xs"
                          onClick={() => onDeleteCard(card.id)}
                        >
                          Hapus
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="panel-card photo-transform-card">
        <div className="panel-head">
          <h2>Atur Foto</h2>
          <button
            type="button"
            className="btn btn-outline btn-xs"
            disabled={!hasPhoto}
            onClick={onResetPhotoTransform}
          >
            Reset Foto
          </button>
        </div>

        <div className="slider-group">
          <div className="slider-row">
            <label className="slider-label" htmlFor="photoScaleRange">
              Ukuran Foto
            </label>
            <input
              id="photoScaleRange"
              type="range"
              className="range-slider"
              min={50}
              max={250}
              step={5}
              disabled={!hasPhoto}
              value={photoScalePct}
              onChange={(e) =>
                onChangePhotoTransform({
                  ...photoTransform,
                  scale: clamp(Number(e.target.value) / 100, 0.5, 2.5),
                })
              }
            />
            <input
              type="number"
              className="input-field num-input"
              aria-label="Ukuran foto persen"
              min={50}
              max={250}
              step={5}
              disabled={!hasPhoto}
              value={photoScalePct}
              onChange={(e) =>
                onChangePhotoTransform({
                  ...photoTransform,
                  scale: clamp((Number(e.target.value) || 100) / 100, 0.5, 2.5),
                })
              }
            />
          </div>

          <div className="slider-row">
            <label className="slider-label" htmlFor="photoXRange">
              Posisi X
            </label>
            <input
              id="photoXRange"
              type="range"
              className="range-slider"
              min={-50}
              max={50}
              step={1}
              disabled={!hasPhoto}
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
              disabled={!hasPhoto}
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
            <label className="slider-label" htmlFor="photoYRange">
              Posisi Y
            </label>
            <input
              id="photoYRange"
              type="range"
              className="range-slider"
              min={-50}
              max={50}
              step={1}
              disabled={!hasPhoto}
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
              disabled={!hasPhoto}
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