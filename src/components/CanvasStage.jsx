import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { REF_STAGE_WIDTH, clamp, createDefaultCorners } from "../constants.js";
import { SAMPLE_PHOTO_URL, makeCoverFallback } from "../utils/artwork.js";
import { cssMatrix3dFromCorners, hasCustomCorners } from "../utils/homography.js";

const CORNER_KEYS = ["tl", "tr", "br", "bl"];

function getCardScale(card, cardFormat) {
  const key = cardFormat === "square" ? "scaleSquare" : "scaleCard";
  const val = card[key];
  return typeof val === "number" ? val : 1;
}

export default function CanvasStage({
  editorPage,
  cardFormat = "card",
  ratio,
  photoUrl,
  isBlankPage = false,
  photoTransform,
  cards,
  selectedCardId,
  newCardIds,
  exportingAction,
  onChangeRatio,
  onUploadPhoto,
  onBlankPage,
  onPreset1Bg,
  onChangePhotoTransform,
  onResetPhotoTransform,
  onSelectCard,
  onMoveCard,
  onMoveCorner,
  onSetAllCorners,
  onSetRotation,
  onSetScale,
  onDeleteCard,
  onDownload,
}) {
  const stageRef = useRef(null);
  const fileInputRef = useRef(null);
  const dragRef = useRef(null);
  const cornerDragRef = useRef(null);
  const rotateDragRef = useRef(null);
  const photoDragRef = useRef(null);
  const lastCornerTapRef = useRef({ key: null, time: 0 });
  const cardElRefs = useRef({});
  const [stageScale, setStageScale] = useState(1);
  const [cardSizes, setCardSizes] = useState({});
  const [uniformLock, setUniformLock] = useState(false);

  const isSquareFormat = cardFormat === "square";
  const allowPerspective = !isSquareFormat;
  const isPreset1Active = !isBlankPage && photoUrl === SAMPLE_PHOTO_URL;

  useEffect(() => {
    if (!uniformLock) return undefined;
    const handleGlobalDown = (e) => {
      if (!e.target?.closest?.(".corner-handle")) {
        setUniformLock(false);
      }
    };
    window.addEventListener("pointerdown", handleGlobalDown, true);
    return () => window.removeEventListener("pointerdown", handleGlobalDown, true);
  }, [uniformLock]);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return undefined;

    const updateScale = () => {
      const width = stageEl.getBoundingClientRect().width;
      if (width > 0) {
        const scale = clamp(width / REF_STAGE_WIDTH, 0.7, 1.15);
        setStageScale(scale);
        stageEl.style.setProperty("--stage-scale", scale.toFixed(3));
      }
    };

    updateScale();
    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(updateScale);
      ro.observe(stageEl);
    }
    window.addEventListener("resize", updateScale);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, [ratio]);

  useLayoutEffect(() => {
    const nextSizes = {};
    let changed = false;
    for (const card of cards) {
      const el = cardElRefs.current[card.id];
      if (el) {
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        nextSizes[card.id] = { w, h };
        if (!cardSizes[card.id] || cardSizes[card.id].w !== w || cardSizes[card.id].h !== h) {
          changed = true;
        }
      }
    }
    if (changed || Object.keys(cardSizes).length !== Object.keys(nextSizes).length) {
      setCardSizes(nextSizes);
    }
  }, [cards, stageScale, editorPage, cardFormat]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadPhoto(file);
    }
    e.target.value = "";
  };

  const openPhotoPicker = () => {
    fileInputRef.current?.click();
  };

  const handleCardPointerDown = (e, card) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();
    onSelectCard(card.id);
    dragRef.current = {
      cardId: card.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: card.x,
      origY: card.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCardPointerMove = (e, card) => {
    const drag = dragRef.current;
    if (!drag || drag.cardId !== card.id || drag.pointerId !== e.pointerId) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    onMoveCard(card.id, clamp(drag.origX + dxPct, 0, 100), clamp(drag.origY + dyPct, 0, 100));
  };

  const handleCardPointerUp = (e) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (_err) {
      // ignore
    }
    dragRef.current = null;
  };

  const handleCornerPointerDown = (e, card, cornerKey) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();
    onSelectCard(card.id);

    if (isSquareFormat) {
      const stageRect = stageRef.current?.getBoundingClientRect();
      const centerX = stageRect ? stageRect.left + (card.x / 100) * stageRect.width : e.clientX;
      const centerY = stageRect ? stageRect.top + (card.y / 100) * stageRect.height : e.clientY;
      const startDist = Math.max(12, Math.hypot(e.clientX - centerX, e.clientY - centerY));

      cornerDragRef.current = {
        mode: "uniform-scale",
        cardId: card.id,
        cornerKey,
        pointerId: e.pointerId,
        centerX,
        centerY,
        startDist,
        origScale: getCardScale(card, cardFormat),
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const now = Date.now();
    if (
      lastCornerTapRef.current.key === cornerKey &&
      now - lastCornerTapRef.current.time < 320
    ) {
      setUniformLock((prev) => !prev);
      lastCornerTapRef.current = { key: null, time: 0 };
    } else {
      lastCornerTapRef.current = { key: cornerKey, time: now };
    }

    const currentCorners = card.corners || createDefaultCorners();
    cornerDragRef.current = {
      mode: "perspective",
      cardId: card.id,
      cornerKey,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origCorners: {
        tl: { ...currentCorners.tl },
        tr: { ...currentCorners.tr },
        br: { ...currentCorners.br },
        bl: { ...currentCorners.bl },
      },
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCornerPointerMove = (e, card, cornerKey) => {
    const drag = cornerDragRef.current;
    if (
      !drag ||
      drag.cardId !== card.id ||
      drag.cornerKey !== cornerKey ||
      drag.pointerId !== e.pointerId
    ) {
      return;
    }
    e.stopPropagation();

    if (drag.mode === "uniform-scale") {
      const currentDist = Math.hypot(e.clientX - drag.centerX, e.clientY - drag.centerY);
      const nextScale = clamp(drag.origScale * (currentDist / drag.startDist), 0.5, 2);
      onSetScale(card.id, nextScale);
      return;
    }

    const cardScale = getCardScale(card, cardFormat);
    const rawDx = (e.clientX - drag.startX) / (stageScale * cardScale);
    const rawDy = (e.clientY - drag.startY) / (stageScale * cardScale);

    const rad = (-(card.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = rawDx * cos - rawDy * sin;
    const dy = rawDx * sin + rawDy * cos;

    const orig = drag.origCorners;

    if ((e.shiftKey || uniformLock) && cardSizes[card.id]) {
      const hw = Math.max(20, cardSizes[card.id].w / 2 / stageScale);
      const hh = Math.max(12, cardSizes[card.id].h / 2 / stageScale);
      const signX = cornerKey === "tr" || cornerKey === "br" ? 1 : -1;
      const signY = cornerKey === "br" || cornerKey === "bl" ? 1 : -1;
      const deltaU = ((signX * dx) / hw + (signY * dy) / hh) / 2;
      const duX = Math.round(hw * deltaU);
      const duY = Math.round(hh * deltaU);
      onSetAllCorners(card.id, {
        tl: { x: clamp(orig.tl.x - duX, -90, 90), y: clamp(orig.tl.y - duY, -90, 90) },
        tr: { x: clamp(orig.tr.x + duX, -90, 90), y: clamp(orig.tr.y - duY, -90, 90) },
        br: { x: clamp(orig.br.x + duX, -90, 90), y: clamp(orig.br.y + duY, -90, 90) },
        bl: { x: clamp(orig.bl.x - duX, -90, 90), y: clamp(orig.bl.y + duY, -90, 90) },
      });
    } else {
      const nextX = clamp(Math.round(orig[cornerKey].x + dx), -90, 90);
      const nextY = clamp(Math.round(orig[cornerKey].y + dy), -90, 90);
      onMoveCorner(card.id, cornerKey, nextX, nextY);
    }
  };

  const handleRotatePointerDown = (e, card) => {
    if (isSquareFormat) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();
    onSelectCard(card.id);
    rotateDragRef.current = {
      cardId: card.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      origRotation: card.rotation || 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleRotatePointerMove = (e, card) => {
    const drag = rotateDragRef.current;
    if (isSquareFormat || !drag || drag.cardId !== card.id || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const deltaDeg = (e.clientX - drag.startX) * 0.35;
    const nextRot = Math.round(clamp(drag.origRotation + deltaDeg, -45, 45) * 2) / 2;
    onSetRotation(card.id, nextRot);
  };

  const handleRotatePointerUp = (e) => {
    const drag = rotateDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (_err) {
      // ignore
    }
    rotateDragRef.current = null;
  };

  const handleCornerPointerUp = (e) => {
    const drag = cornerDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (_err) {
      // ignore
    }
    cornerDragRef.current = null;
  };

  const handleStagePointerDown = (e) => {
    if (e.target !== e.currentTarget && !e.target.classList?.contains("cards-layer")) return;
    onSelectCard(null);
    if (!photoUrl || isBlankPage || (e.button !== 0 && e.pointerType === "mouse")) return;
    photoDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: photoTransform.x,
      origY: photoTransform.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e) => {
    const drag = photoDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    onChangePhotoTransform({
      ...photoTransform,
      x: clamp(Math.round(drag.origX + dxPct), -50, 50),
      y: clamp(Math.round(drag.origY + dyPct), -50, 50),
    });
  };

  const handleStagePointerUp = (e) => {
    const drag = photoDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (_err) {
      // ignore
    }
    photoDragRef.current = null;
  };

  const is916 = ratio === "9:16";
  const hasPhoto = Boolean(photoUrl) && !isBlankPage;
  const photoScalePct = Math.round((photoTransform.scale ?? 1) * 100);

  return (
    <section className="stage-column" aria-label="Pratinjau kanvas">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        hidden
        onChange={handleFileChange}
      />

      <div className="stage-toolbar stage-toolbar-center">
        <div className="segmented ratio-group" role="group" aria-label="Pilih rasio kanvas">
          <button
            type="button"
            className={`seg-btn${is916 ? " is-active" : ""}`}
            aria-pressed={is916}
            onClick={() => onChangeRatio("9:16")}
          >
            9:16
          </button>
          <button
            type="button"
            className={`seg-btn${!is916 ? " is-active" : ""}`}
            aria-pressed={!is916}
            onClick={() => onChangeRatio("1:1")}
          >
            1:1
          </button>
        </div>
      </div>

      <div className="stage-shell">
        <div
          ref={stageRef}
          className={`canvas-stage ${is916 ? "ratio-9-16" : "ratio-1-1"}${isBlankPage ? " is-blank-page" : hasPhoto ? " is-photo-draggable" : " is-uploadable"
            }`}
          tabIndex={0}
          aria-label="Area kanvas foto dan kartu lagu"
          onClick={(e) => {
            if (
              !hasPhoto &&
              !isBlankPage &&
              (e.target === e.currentTarget ||
                e.target.classList?.contains("cards-layer") ||
                e.target.closest?.(".stage-empty"))
            ) {
              openPhotoPicker();
            }
          }}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
        >
          {hasPhoto && (
            <img
              className="stage-photo"
              src={photoUrl}
              alt="Foto latar kanvas"
              style={{
                transform: `translate(${photoTransform.x}%, ${photoTransform.y}%) scale(${photoTransform.scale})`,
              }}
            />
          )}

          {!hasPhoto && !isBlankPage && (
            <div className="stage-empty">
              <div className="empty-icon" aria-hidden="true">
                +
              </div>
              <p className="empty-title">Unggah Foto</p>
            </div>
          )}

          <div className="cards-layer" aria-live="polite">
            {cards.map((card) => {
              const isSelected = card.id === selectedCardId;
              const isNew = Boolean(newCardIds?.has(card.id));
              const showCorners = isSelected || isNew;
              const size = cardSizes[card.id];
              const corners = isSquareFormat
                ? createDefaultCorners()
                : card.corners || createDefaultCorners();
              const rotZ = isSquareFormat ? 0 : card.rotation || 0;
              const cardScale = getCardScale(card, cardFormat);
              const radZ = (rotZ * Math.PI) / 180;
              const cosZ = Math.cos(radZ);
              const sinZ = Math.sin(radZ);
              const rotPt = (px, py) => ({
                x: px * cosZ - py * sinZ,
                y: px * sinZ + py * cosZ,
              });

              let cardStyle = {
                transform: `translate(-50%, -50%) rotate(${rotZ}deg) scale(${cardScale})`,
              };

              if (allowPerspective && size && hasCustomCorners(corners)) {
                const matrix = cssMatrix3dFromCorners(size.w, size.h, corners, stageScale);
                cardStyle = {
                  transformOrigin: "0 0",
                  transform: `rotate(${rotZ}deg) scale(${cardScale}) translate(${-size.w / 2}px, ${-size.h / 2}px) ${matrix}`,
                };
              }

              const handlePositions = size
                ? (() => {
                  const tl = rotPt(
                    (-size.w / 2 + corners.tl.x * stageScale) * cardScale,
                    (-size.h / 2 + corners.tl.y * stageScale) * cardScale
                  );
                  const tr = rotPt(
                    (size.w / 2 + corners.tr.x * stageScale) * cardScale,
                    (-size.h / 2 + corners.tr.y * stageScale) * cardScale
                  );
                  const br = rotPt(
                    (size.w / 2 + corners.br.x * stageScale) * cardScale,
                    (size.h / 2 + corners.br.y * stageScale) * cardScale
                  );
                  const bl = rotPt(
                    (-size.w / 2 + corners.bl.x * stageScale) * cardScale,
                    (size.h / 2 + corners.bl.y * stageScale) * cardScale
                  );
                  return {
                    tl: { left: `${tl.x}px`, top: `${tl.y}px` },
                    tr: { left: `${tr.x}px`, top: `${tr.y}px` },
                    br: { left: `${br.x}px`, top: `${br.y}px` },
                    bl: { left: `${bl.x}px`, top: `${bl.y}px` },
                  };
                })()
                : null;

              let deleteBtnStyle = { left: "60px", top: "-26px" };
              let rotateBtnStyle = { left: "0px", top: "-42px" };
              if (size) {
                if (allowPerspective) {
                  const tr = rotPt(
                    (size.w / 2 + corners.tr.x * stageScale) * cardScale,
                    (-size.h / 2 + corners.tr.y * stageScale) * cardScale
                  );
                  deleteBtnStyle = {
                    left: `${tr.x}px`,
                    top: `${tr.y - (showCorners ? 22 : 0)}px`,
                  };
                  const topMid = rotPt(
                    ((corners.tl.x + corners.tr.x) / 2) * stageScale * cardScale,
                    (-size.h / 2 + ((corners.tl.y + corners.tr.y) / 2) * stageScale) * cardScale - 20
                  );
                  rotateBtnStyle = { left: `${topMid.x}px`, top: `${topMid.y}px` };
                } else {
                  const tr = {
                    x: (size.w / 2) * cardScale,
                    y: (-size.h / 2) * cardScale,
                  };
                  deleteBtnStyle = {
                    left: `${tr.x}px`,
                    top: `${tr.y - (showCorners ? 22 : 0)}px`,
                  };
                }
              }

              return (
                <div
                  key={card.id}
                  className={`song-card-anchor${showCorners ? " is-selected-anchor" : ""}`}
                  style={{
                    left: `${card.x}%`,
                    top: `${card.y}%`,
                  }}
                >
                  <div
                    ref={(el) => {
                      cardElRefs.current[card.id] = el;
                    }}
                    className={`song-card${isSquareFormat ? " song-card-square" : ""}${isSelected ? " is-selected" : ""
                      }${isNew && !isSelected ? " is-new" : ""}`}
                    style={cardStyle}
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => handleCardPointerDown(e, card)}
                    onPointerMove={(e) => handleCardPointerMove(e, card)}
                    onPointerUp={handleCardPointerUp}
                    onPointerCancel={handleCardPointerUp}
                  >
                    <div className="song-card-main">
                      <div className="song-card-cover-wrap">
                        <img
                          className="song-card-cover"
                          src={card.coverUrl}
                          alt={`Sampul ${card.title}`}
                          crossOrigin="anonymous"
                          draggable={false}
                          onError={(e) => {
                            e.currentTarget.src = makeCoverFallback(card.title);
                          }}
                        />
                        {!isSquareFormat && (
                          <span className="cover-eq-badge" aria-hidden="true">
                            <span />
                            <span />
                            <span />
                          </span>
                        )}
                      </div>

                      <div className="song-card-meta">
                        <p className="song-card-title">{card.title}</p>
                        <p className="song-card-artist">{card.artist}</p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="song-card-delete"
                    style={deleteBtnStyle}
                    title="Hapus kartu"
                    aria-label={`Hapus ${card.title}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCard(card.id);
                    }}
                  >
                    ×
                  </button>

                  {allowPerspective && isSelected && (
                    <button
                      type="button"
                      className="rotate-handle"
                      style={rotateBtnStyle}
                      title="Geser kiri/kanan untuk memutar kartu"
                      aria-label={`Putar ${card.title}`}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => handleRotatePointerDown(e, card)}
                      onPointerMove={(e) => handleRotatePointerMove(e, card)}
                      onPointerUp={handleRotatePointerUp}
                      onPointerCancel={handleRotatePointerUp}
                    >
                      ↻
                    </button>
                  )}

                  {showCorners &&
                    handlePositions &&
                    CORNER_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        className={`corner-handle${isNew && !isSelected
                            ? " is-new"
                            : isSquareFormat || uniformLock
                              ? " is-uniform"
                              : ""
                          }`}
                        style={handlePositions[key]}
                        aria-label={
                          isSquareFormat
                            ? `Tarik untuk ubah ukuran ${card.title}`
                            : `Tarik sudut ${key.toUpperCase()}`
                        }
                        title={
                          isSquareFormat
                            ? "Tarik untuk memperbesar/memperkecil semua sisi rata"
                            : "Tarik untuk atur perspektif sudut"
                        }
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => handleCornerPointerDown(e, card, key)}
                        onPointerMove={(e) => handleCornerPointerMove(e, card, key)}
                        onPointerUp={handleCornerPointerUp}
                        onPointerCancel={handleCornerPointerUp}
                      />
                    ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="export-bar export-bar-bg" role="group" aria-label="Aksi foto dan unduh">
        <button type="button" className="btn btn-outline btn-sm" onClick={openPhotoPicker}>
          Unggah Foto
        </button>
        <button
          type="button"
          className={`btn btn-sm ${isPreset1Active ? "btn-primary" : "btn-outline"}`}
          onClick={onPreset1Bg}
        >
          Preset 1
        </button>
        <button
          type="button"
          className={`btn btn-sm ${isBlankPage ? "btn-primary" : "btn-outline"}`}
          onClick={onBlankPage}
        >
          Blank Page
        </button>
        <button
          type="button"
          className="btn btn-dark btn-sm btn-icon"
          disabled={Boolean(exportingAction)}
          onClick={onDownload}
          aria-label="Unduh PNG"
          title="Unduh PNG"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </button>
      </div>

      <div className="photo-transform-card">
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
      </div>
    </section>
  );
}