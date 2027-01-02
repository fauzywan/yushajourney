import { useRef } from "react";
import { MAX_CARDS, clamp } from "../constants.js";
import { makeCoverFallback } from "../utils/artwork.js";

export default function EditorPanel({
  activePage,
  t,
  cards,
  selectedCardId,
  isPerspectiveActive,
  hasCopiedFormat,
  searchQuery,
  searchStatus,
  searchResults,
  photoUrl,
  photoTransform,
  isPhotoLocked,
  onTogglePhotoLock,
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
}) {
  const searchInputRef = useRef(null);
  const isV2 = activePage === "v2";
  const selectedCard = cards.find((c) => c.id === selectedCardId) || null;
  const photoScalePct = Math.round((photoTransform.scale ?? 1) * 100);
  const photoScaleSliderMax = Math.max(250, photoScalePct + 50);
  const scalePct = selectedCard
    ? Math.round((isV2 ? selectedCard.scaleSquare ?? 0.84 : selectedCard.scaleCard ?? 1) * 100)
    : 100;
  const cardScaleSliderMax = Math.max(200, scalePct + 50);

  return (
    <aside className="editor-column" aria-label={t.editorAsideLabel}>
      <section className="panel-card search-panel">
        <div className="panel-head">
          <h2>{t.searchHeading}</h2>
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
            {t.searchLabel}
          </label>
          <input
            ref={searchInputRef}
            id={`searchInput-${activePage}`}
            type="search"
            className="input-field"
            placeholder={t.searchPlaceholder}
            autoComplete="off"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
          />
          <div className="button-row">
            <button type="submit" className="btn btn-primary btn-sm">
              {t.searchBtn}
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
                {t.clearBtn}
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
          <ul className="search-results" aria-label={t.searchResultsLabel}>
            {searchResults.map((track) => (
              <li
                key={track.trackId || `${track.trackName}-${track.artistName}`}
                className="result-item"
              >
                <img
                  className="result-cover"
                  src={track.artworkUrl100 || makeCoverFallback(track.trackName)}
                  alt={track.trackName || t.coverAlt}
                  loading="lazy"
                />
                <div className="result-meta">
                  <p className="result-title">{track.trackName || t.untitled}</p>
                  <p className="result-artist">{track.artistName || t.unknownArtist}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={!selectedCardId && cards.length >= MAX_CARDS}
                  onClick={() => onAddTrack(track)}
                >
                  {selectedCardId ? t.replaceBtn : t.addBtn}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel-card cards-panel">
        <div className="panel-head">
          <h2>{t.cardHeading}</h2>
          <div className="button-row">
            <button
              type="button"
              className="btn btn-outline btn-xs"
              disabled={!selectedCard}
              onClick={() => selectedCard && onResetCardTransform(selectedCard.id)}
            >
              {t.resetBtn}
            </button>
            <button
              type="button"
              className="btn btn-danger-outline btn-xs"
              disabled={!selectedCard}
              onClick={() => selectedCard && onDeleteCard(selectedCard.id)}
            >
              {t.deleteBtn}
            </button>
          </div>
        </div>

        {!selectedCard ? (
          <p className="muted-note">{isV2 ? t.emptyCardHintV2 : t.emptyCardHint}</p>
        ) : (
          <div
            className={`card-editor-item is-selected${isPerspectiveActive ? " is-perspective" : ""}`}
          >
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
                onClick={() => onSelectCard(null)}
              >
                {t.deselectBtn}
              </button>
            </div>

            <div className="slider-group">
              <div className="slider-row">
                <span className="slider-label">{t.posX}</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`${t.posX} ${selectedCard.title}`}
                  min={0}
                  max={100}
                  step={0.5}
                  value={selectedCard.x}
                  onChange={(e) => onMoveCard(selectedCard.id, Number(e.target.value), selectedCard.y)}
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`${t.posX} ${selectedCard.title}`}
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
                <span className="slider-label">{t.posY}</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`${t.posY} ${selectedCard.title}`}
                  min={0}
                  max={100}
                  step={0.5}
                  value={selectedCard.y}
                  onChange={(e) => onMoveCard(selectedCard.id, selectedCard.x, Number(e.target.value))}
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`${t.posY} ${selectedCard.title}`}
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
                  <span className="slider-label">{t.rotation}</span>
                  <input
                    type="range"
                    className="range-slider"
                    aria-label={`${t.rotation} ${selectedCard.title}`}
                    min={-45}
                    max={45}
                    step={0.5}
                    value={selectedCard.rotation || 0}
                    onChange={(e) => onSetRotation(selectedCard.id, Number(e.target.value))}
                  />
                  <input
                    type="number"
                    className="input-field num-input"
                    aria-label={`${t.rotation} ${selectedCard.title}`}
                    min={-45}
                    max={45}
                    step={0.5}
                    value={selectedCard.rotation || 0}
                    onChange={(e) => onSetRotation(selectedCard.id, Number(e.target.value) || 0)}
                  />
                </div>
              )}

              <div className="slider-row">
                <span className="slider-label">{t.cardScale}</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`${t.cardScale} ${selectedCard.title}`}
                  min={50}
                  max={cardScaleSliderMax}
                  step={1}
                  value={scalePct}
                  onChange={(e) => onSetCardScale(selectedCard.id, Number(e.target.value) / 100)}
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`${t.cardScale} ${selectedCard.title}`}
                  min={50}
                  step={1}
                  value={scalePct}
                  onChange={(e) =>
                    onSetCardScale(selectedCard.id, (Number(e.target.value) || 100) / 100)
                  }
                />
              </div>

              <div className="slider-row">
                <span className="slider-label">{t.cardWidth}</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`${t.cardWidth} ${selectedCard.title}`}
                  min={60}
                  max={360}
                  step={1}
                  value={selectedCard.cardWidth ?? 180}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, { cardWidth: Number(e.target.value) })
                  }
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`${t.cardWidth} ${selectedCard.title}`}
                  min={60}
                  step={1}
                  placeholder={t.autoPlaceholder}
                  value={selectedCard.cardWidth ?? ""}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, {
                      cardWidth: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </div>

              <div className="slider-row">
                <span className="slider-label">{t.cardHeight}</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`${t.cardHeight} ${selectedCard.title}`}
                  min={44}
                  max={360}
                  step={1}
                  value={selectedCard.cardHeight ?? (isV2 ? 108 : 58)}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, { cardHeight: Number(e.target.value) })
                  }
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`${t.cardHeight} ${selectedCard.title}`}
                  min={44}
                  step={1}
                  placeholder={t.autoPlaceholder}
                  value={selectedCard.cardHeight ?? ""}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, {
                      cardHeight: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </div>

              <div className="slider-row">
                <span className="slider-label">{t.cardRadius}</span>
                <input
                  type="range"
                  className="range-slider"
                  aria-label={`${t.cardRadius} ${selectedCard.title}`}
                  min={0}
                  max={60}
                  step={1}
                  value={selectedCard.cardRadius ?? 12}
                  onChange={(e) =>
                    onSetCardStyle(selectedCard.id, { cardRadius: Number(e.target.value) })
                  }
                />
                <input
                  type="number"
                  className="input-field num-input"
                  aria-label={`${t.cardRadius} ${selectedCard.title}`}
                  min={0}
                  step={1}
                  value={selectedCard.cardRadius ?? 12}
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
                  {isPerspectiveActive ? t.exitPerspectiveBtn : t.perspectiveBtn}
                </button>
                <p className="muted-note perspective-hint">
                  {isPerspectiveActive ? t.perspectiveHintActive : t.perspectiveHintIdle}
                </p>
              </div>
            )}

            <div className="card-editor-actions">
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => onCopyFormat(selectedCard)}
              >
                {t.copyFormat}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                disabled={!hasCopiedFormat}
                onClick={() => onPasteFormat(selectedCard.id)}
              >
                {t.pasteFormat}
              </button>
              {!isV2 && (
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  disabled={!hasCopiedFormat}
                  onClick={() => onPasteMirrorFormat(selectedCard.id)}
                >
                  {t.pasteMirror}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="panel-card photo-transform-card">
        <div className="panel-head">
          <h2>{t.photoHeading}</h2>
          <div className="button-row">
            <button
              type="button"
              className={`btn btn-xs ${isPhotoLocked ? "btn-primary" : "btn-outline"}`}
              aria-pressed={isPhotoLocked}
              disabled={!photoUrl}
              onClick={onTogglePhotoLock}
            >
              {isPhotoLocked ? t.unlockPhoto : t.lockPhoto}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              disabled={!photoUrl || isPhotoLocked}
              onClick={onResetPhotoTransform}
            >
              {t.resetPhoto}
            </button>
          </div>
        </div>

        <div className="slider-group">
          <div className="slider-row">
            <label className="slider-label" htmlFor={`photoScaleRange-${activePage}`}>
              {t.photoScale}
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
              aria-label={t.photoScaleAria}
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
              {t.photoX}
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
              aria-label={t.photoXAria}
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
              {t.photoY}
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
              aria-label={t.photoYAria}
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