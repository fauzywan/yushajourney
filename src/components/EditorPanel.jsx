import { useRef } from "react";
import { MAX_CARDS, createDefaultCorners } from "../constants.js";
import { makeCoverFallback } from "../utils/artwork.js";

const CORNER_LABELS = [
  { key: "tl", label: "Kiri Atas" },
  { key: "tr", label: "Kanan Atas" },
  { key: "bl", label: "Kiri Bawah" },
  { key: "br", label: "Kanan Bawah" },
];

export default function EditorPanel({
  editorPage,
  cards,
  selectedCardId,
  replacingCardId,
  hasCopiedFormat,
  searchQuery,
  searchStatus,
  searchResults,
  onSearchQueryChange,
  onSearchSubmit,
  onClearSearch,
  onAddTrack,
  onSelectCard,
  onToggleReplace,
  onUpdateStory,
  onSetRotation,
  onSetPerspective,
  onMoveCorner,
  onCopyFormat,
  onPasteFormat,
  onPasteMirrorFormat,
  onResetCardTransform,
  onDeleteCard,
  onClearAllCards,
}) {
  const searchInputRef = useRef(null);
  const isSliderMode = editorPage === "slider";

  return (
    <aside className="editor-column" aria-label="Cari dan pilih lagu">
      <section className="panel-card">
        <div className="panel-head">
          <h2>Pencarian</h2>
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
                  disabled={!replacingCardId && cards.length >= MAX_CARDS}
                  onClick={() => onAddTrack(track)}
                >
                  {replacingCardId ? "Ganti" : "Tambah"}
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

        {cards.length > 0 && (
          <ul className="cards-list" aria-label="Daftar kartu di kanvas">
            {cards.map((card) => {
              const corners = card.corners || createDefaultCorners();

              return (
                <li
                  key={card.id}
                  className={`card-editor-item${card.id === selectedCardId ? " is-selected" : ""}`}
                >
                  <div className="card-editor-top">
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
                  </div>

                  <input
                    type="text"
                    className="input-field card-editor-story"
                    maxLength={120}
                    placeholder="Cerita singkat (opsional)..."
                    aria-label={`Cerita untuk ${card.title}`}
                    value={card.story || ""}
                    onFocus={() => onSelectCard(card.id)}
                    onChange={(e) => onUpdateStory(card.id, e.target.value)}
                  />

                  <div className="slider-group">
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

                    {isSliderMode && (
                      <>
                        <div className="slider-row">
                          <span className="slider-label">Persp. Kiri-Kanan</span>
                          <input
                            type="range"
                            className="range-slider"
                            aria-label={`Slider perspektif horizontal ${card.title}`}
                            min={-30}
                            max={30}
                            step={1}
                            value={card.tiltY || 0}
                            onChange={(e) =>
                              onSetPerspective(card.id, card.tiltX || 0, Number(e.target.value))
                            }
                          />
                          <input
                            type="number"
                            className="input-field num-input"
                            aria-label={`Angka perspektif horizontal ${card.title}`}
                            min={-30}
                            max={30}
                            step={1}
                            value={card.tiltY || 0}
                            onChange={(e) =>
                              onSetPerspective(
                                card.id,
                                card.tiltX || 0,
                                Number(e.target.value) || 0
                              )
                            }
                          />
                        </div>

                        <div className="slider-row">
                          <span className="slider-label">Persp. Atas-Bawah</span>
                          <input
                            type="range"
                            className="range-slider"
                            aria-label={`Slider perspektif vertikal ${card.title}`}
                            min={-30}
                            max={30}
                            step={1}
                            value={card.tiltX || 0}
                            onChange={(e) =>
                              onSetPerspective(card.id, Number(e.target.value), card.tiltY || 0)
                            }
                          />
                          <input
                            type="number"
                            className="input-field num-input"
                            aria-label={`Angka perspektif vertikal ${card.title}`}
                            min={-30}
                            max={30}
                            step={1}
                            value={card.tiltX || 0}
                            onChange={(e) =>
                              onSetPerspective(
                                card.id,
                                Number(e.target.value) || 0,
                                card.tiltY || 0
                              )
                            }
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {!isSliderMode && (
                    <div className="corner-inputs-grid">
                      {CORNER_LABELS.map(({ key, label }) => (
                        <div key={key} className="corner-input-box">
                          <span className="corner-input-label">{label}</span>
                          <div className="corner-xy">
                            <input
                              type="number"
                              className="input-field num-input"
                              aria-label={`${label} X`}
                              min={-90}
                              max={90}
                              value={corners[key].x}
                              onChange={(e) =>
                                onMoveCorner(card.id, key, Number(e.target.value) || 0, corners[key].y)
                              }
                            />
                            <input
                              type="number"
                              className="input-field num-input"
                              aria-label={`${label} Y`}
                              min={-90}
                              max={90}
                              value={corners[key].y}
                              onChange={(e) =>
                                onMoveCorner(card.id, key, corners[key].x, Number(e.target.value) || 0)
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="card-editor-actions">
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={() => onSelectCard(card.id)}
                    >
                      Pilih
                    </button>
                    <button
                      type="button"
                      className={`btn btn-xs ${
                        replacingCardId === card.id ? "btn-primary" : "btn-outline"
                      }`}
                      onClick={() => {
                        onToggleReplace(card.id);
                        if (replacingCardId !== card.id) {
                          searchInputRef.current?.focus();
                        }
                      }}
                    >
                      {replacingCardId === card.id ? "Batal Ganti" : "Ganti"}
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
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      disabled={!hasCopiedFormat}
                      onClick={() => onPasteMirrorFormat(card.id)}
                    >
                      Tempel Mirror
                    </button>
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
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </aside>
  );
}
