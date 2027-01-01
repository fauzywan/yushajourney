import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { REF_STAGE_WIDTH, clamp, createDefaultCorners } from "../constants.js";
import { makeCoverFallback } from "../utils/artwork.js";
import { cssMatrix3dFromCorners, hasCustomCorners, project3DPoint } from "../utils/homography.js";

const CORNER_KEYS = ["tl", "tr", "br", "bl"];

export default function CanvasStage({
  editorPage,
  ratio,
  photoUrl,
  photoTransform,
  cards,
  selectedCardId,
  exportingAction,
  onChangeRatio,
  onShuffle,
  onUploadPhoto,
  onRemovePhoto,
  onChangePhotoTransform,
  onResetPhotoTransform,
  onSelectCard,
  onMoveCard,
  onMoveCorner,
  onSetAllCorners,
  onSetRotation,
  onDeleteCard,
  onShare,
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

  // Cancel red uniform-scale mode when tapping/clicking anywhere outside corner handles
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
  }, [cards, stageScale, editorPage]);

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
    onMoveCard(card.id, clamp(drag.origX + dxPct, 12, 88), clamp(drag.origY + dyPct, 10, 88));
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
    const rawDx = (e.clientX - drag.startX) / stageScale;
    const rawDy = (e.clientY - drag.startY) / stageScale;

    // Un-rotate screen delta into local card space when rotated
    const rad = (-(card.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = rawDx * cos - rawDy * sin;
    const dy = rawDx * sin + rawDy * cos;

    const orig = drag.origCorners;

    if ((e.shiftKey || uniformLock) && cardSizes[card.id]) {
      // Relative scaling: preserve existing corner differences and add/subtract uniform delta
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
    if (!drag || drag.cardId !== card.id || drag.pointerId !== e.pointerId) return;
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

  // Dragging background photo directly on the canvas
  const handleStagePointerDown = (e) => {
    if (e.target !== e.currentTarget && !e.target.classList?.contains("cards-layer")) return;
    onSelectCard(null);
    if (!photoUrl || (e.button !== 0 && e.pointerType === "mouse")) return;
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
  const canClickStageToUpload = !photoUrl;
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

      <div className="stage-toolbar">
        <div className="segmented ratio-group" role="group" aria-label="Pilih rasio kanvas">
          <button
            type="button"
            className={`seg-btn${is916 ? " is-active" : ""}`}
            aria-pressed={is916}
            onClick={() => onChangeRatio("9:16")}
          >
            9:16 Story
          </button>
          <button
            type="button"
            className={`seg-btn${!is916 ? " is-active" : ""}`}
            aria-pressed={!is916}
            onClick={() => onChangeRatio("1:1")}
          >
            1:1 Persegi
          </button>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={cards.length === 0}
          onClick={onShuffle}
        >
          Acak Posisi
        </button>
      </div>

      <div className="stage-shell">
        <div
          ref={stageRef}
          className={`canvas-stage ${is916 ? "ratio-9-16" : "ratio-1-1"}${
            canClickStageToUpload ? " is-uploadable" : " is-photo-draggable"
          }`}
          tabIndex={0}
          aria-label="Area kanvas foto dan kartu lagu"
          onClick={(e) => {
            if (
              canClickStageToUpload &&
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
          {photoUrl && (
            <img
              className="stage-photo"
              src={photoUrl}
              alt="Foto latar kanvas"
              style={{
                transform: `translate(${photoTransform.x}%, ${photoTransform.y}%) scale(${photoTransform.scale})`,
              }}
            />
          )}

          {!photoUrl && (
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
              const size = cardSizes[card.id];
              const corners = card.corners || createDefaultCorners();
              const isCornerMode = editorPage === "corner";
              const rotZ = card.rotation || 0;
              const radZ = (rotZ * Math.PI) / 180;
              const cosZ = Math.cos(radZ);
              const sinZ = Math.sin(radZ);
              const rotPt = (px, py) => ({
                x: px * cosZ - py * sinZ,
                y: px * sinZ + py * cosZ,
              });

              let cardStyle = {
                transform: `translate(-50%, -50%) perspective(calc(600px * var(--stage-scale))) rotateX(${
                  card.tiltX || 0
                }deg) rotateY(${card.tiltY || 0}deg) rotateZ(${rotZ}deg)`,
              };

              if (isCornerMode && size && hasCustomCorners(corners)) {
                const matrix = cssMatrix3dFromCorners(size.w, size.h, corners, stageScale);
                cardStyle = {
                  transformOrigin: "0 0",
                  transform: `rotate(${rotZ}deg) translate(${-size.w / 2}px, ${-size.h / 2}px) ${matrix}`,
                };
              } else if (isCornerMode) {
                cardStyle = {
                  transform: `translate(-50%, -50%) rotate(${rotZ}deg)`,
                };
              }

              const handlePositions = size
                ? (() => {
                    const tl = rotPt(-size.w / 2 + corners.tl.x * stageScale, -size.h / 2 + corners.tl.y * stageScale);
                    const tr = rotPt(size.w / 2 + corners.tr.x * stageScale, -size.h / 2 + corners.tr.y * stageScale);
                    const br = rotPt(size.w / 2 + corners.br.x * stageScale, size.h / 2 + corners.br.y * stageScale);
                    const bl = rotPt(-size.w / 2 + corners.bl.x * stageScale, size.h / 2 + corners.bl.y * stageScale);
                    return {
                      tl: { left: `${tl.x}px`, top: `${tl.y}px` },
                      tr: { left: `${tr.x}px`, top: `${tr.y}px` },
                      br: { left: `${br.x}px`, top: `${br.y}px` },
                      bl: { left: `${bl.x}px`, top: `${bl.y}px` },
                    };
                  })()
                : null;

              // Position upright delete button ("×") & top-center rotate handle ("↻") outside card transform
              let deleteBtnStyle = { left: "60px", top: "-26px" };
              let rotateBtnStyle = { left: "0px", top: "-42px" };
              if (size) {
                if (isCornerMode) {
                  const tr = rotPt(
                    size.w / 2 + corners.tr.x * stageScale,
                    -size.h / 2 + corners.tr.y * stageScale
                  );
                  deleteBtnStyle = {
                    left: `${tr.x}px`,
                    top: `${tr.y - (isSelected ? 22 : 0)}px`,
                  };
                  const topMid = rotPt(
                    ((corners.tl.x + corners.tr.x) / 2) * stageScale,
                    -size.h / 2 + ((corners.tl.y + corners.tr.y) / 2) * stageScale - 20
                  );
                  rotateBtnStyle = { left: `${topMid.x}px`, top: `${topMid.y}px` };
                } else {
                  const pt = project3DPoint(
                    size.w / 2,
                    -size.h / 2,
                    card.tiltX || 0,
                    card.tiltY || 0,
                    rotZ,
                    600 * stageScale
                  );
                  deleteBtnStyle = {
                    left: `${pt.x}px`,
                    top: `${pt.y}px`,
                  };
                  const topPt = project3DPoint(
                    0,
                    -size.h / 2,
                    card.tiltX || 0,
                    card.tiltY || 0,
                    rotZ,
                    600 * stageScale
                  );
                  rotateBtnStyle = {
                    left: `${topPt.x + sinZ * 20}px`,
                    top: `${topPt.y - cosZ * 20}px`,
                  };
                }
              }

              return (
                <div
                  key={card.id}
                  className={`song-card-anchor${isSelected ? " is-selected-anchor" : ""}`}
                  style={{
                    left: `${card.x}%`,
                    top: `${card.y}%`,
                  }}
                >
                  <div
                    ref={(el) => {
                      cardElRefs.current[card.id] = el;
                    }}
                    className={`song-card${isSelected ? " is-selected" : ""}`}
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
                        <span className="cover-eq-badge" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </span>
                      </div>

                      <div className="song-card-meta">
                        <p className="song-card-title">{card.title}</p>
                        <p className="song-card-artist">{card.artist}</p>
                      </div>
                    </div>

                    {card.story?.trim() && <p className="song-card-story">{card.story.trim()}</p>}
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

                  {isSelected && (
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

                  {isCornerMode &&
                    isSelected &&
                    handlePositions &&
                    CORNER_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        className={`corner-handle${uniformLock ? " is-uniform" : ""}`}
                        style={handlePositions[key]}
                        aria-label={`Tarik sudut ${key.toUpperCase()}`}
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

      <div className="export-bar" role="group" aria-label="Aksi foto, bagikan, dan unduh">
        <button type="button" className="btn btn-outline" onClick={openPhotoPicker}>
          Unggah Foto
        </button>
        <button
          type="button"
          className="btn btn-outline"
          disabled={!photoUrl}
          onClick={onRemovePhoto}
        >
          Hapus Foto
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={Boolean(exportingAction)}
          onClick={onShare}
        >
          {exportingAction === "share" ? "Menyiapkan..." : "Bagikan Story"}
        </button>
        <button
          type="button"
          className="btn btn-dark"
          disabled={Boolean(exportingAction)}
          onClick={onDownload}
        >
          {exportingAction === "download" ? "Membuat PNG..." : "Unduh PNG"}
        </button>
      </div>

      <div className="photo-transform-card">
        <div className="panel-head">
          <h2>Atur Foto</h2>
          <button
            type="button"
            className="btn btn-outline btn-xs"
            disabled={!photoUrl}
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
              disabled={!photoUrl}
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
              disabled={!photoUrl}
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
              disabled={!photoUrl}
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
              disabled={!photoUrl}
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
              disabled={!photoUrl}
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
              disabled={!photoUrl}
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
