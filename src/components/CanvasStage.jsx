import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { REF_STAGE_WIDTH, clamp, createDefaultCorners } from "../constants.js";
import { makeCoverFallback } from "../utils/artwork.js";
import { cssMatrix3dFromCorners, hasCustomCorners } from "../utils/homography.js";

const CORNER_KEYS = ["tl", "tr", "br", "bl"];

function getPointerDistance(points) {
  if (points.length < 2) return 0;
  return Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
}

export default function CanvasStage({
  activePage,
  t,
  ratio,
  photoUrl,
  photoTransform,
  isPhotoLocked,
  cards,
  selectedCardId,
  perspectiveCardId,
  newCardIds,
  exportingAction,
  onChangeRatio,
  onUploadPhoto,
  onPhotoLoad,
  onApplyPreset,
  onBlankCards,
  // onDownloadLayout,
  onChangePhotoTransform,
  onSelectCard,
  onTogglePerspective,
  onExitPerspective,
  onMoveCard,
  onMoveCorner,
  onSetRotation,
  onSetCardScale,
  onDeleteCard,
  onDownload,
}) {
  const isV2 = activePage === "v2";
  const isV3 = activePage === "v3";
  const stageRef = useRef(null);
  const fileInputRef = useRef(null);
  const dragRef = useRef(null);
  const cornerDragRef = useRef(null);
  const rotateDragRef = useRef(null);
  const photoDragRef = useRef(null);
  const stagePointersRef = useRef(new Map());
  const photoPinchRef = useRef(null);
  const cardPointersRef = useRef(new Map());
  const cardPinchRef = useRef(null);
  const lastCardTapRef = useRef({ id: null, time: 0 });
  const cardElRefs = useRef({});
  const [stageScale, setStageScale] = useState(1);
  const [cardSizes, setCardSizes] = useState({});

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return undefined;

    const updateScale = () => {
      const width = stageEl.getBoundingClientRect().width;
      if (width > 0) {
        const scale = clamp(width / REF_STAGE_WIDTH, 0.55, 1.15);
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
  }, [cards, stageScale, activePage]);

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

    cardPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const isCardInPerspective = !isV2 && perspectiveCardId === card.id;

    if (cardPointersRef.current.size === 2 && !isCardInPerspective) {
      const pts = Array.from(cardPointersRef.current.values());
      const startDist = getPointerDistance(pts);
      if (startDist > 10) {
        dragRef.current = null;
        lastCardTapRef.current = { id: null, time: 0 };
        cardPinchRef.current = {
          cardId: card.id,
          startDist,
          origScale: isV2 ? card.scaleSquare ?? 0.84 : card.scaleCard ?? 1,
        };
        onSelectCard(card.id);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    const now = Date.now();
    const isDoubleTap =
      !isV2 &&
      lastCardTapRef.current.id === card.id &&
      now - lastCardTapRef.current.time < 320;

    if (isDoubleTap) {
      lastCardTapRef.current = { id: null, time: 0 };
      onTogglePerspective(card.id);
      return;
    }

    lastCardTapRef.current = { id: card.id, time: now };

    if (isCardInPerspective) {
      dragRef.current = null;
      return;
    }

    onSelectCard(card.id);
    dragRef.current = {
      cardId: card.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: card.x,
      origY: card.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCardPointerMove = (e, card) => {
    if (cardPointersRef.current.has(e.pointerId)) {
      cardPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const pinch = cardPinchRef.current;
    if (pinch && pinch.cardId === card.id && cardPointersRef.current.size >= 2) {
      const pts = Array.from(cardPointersRef.current.values());
      const dist = getPointerDistance(pts);
      if (dist > 0 && pinch.startDist > 0) {
        onSetCardScale(card.id, Math.max(0.5, pinch.origScale * (dist / pinch.startDist)));
      }
      return;
    }

    if (!isV2 && perspectiveCardId === card.id) return;
    const drag = dragRef.current;
    if (!drag || drag.cardId !== card.id || drag.pointerId !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    if (dist > 6 && !drag.moved) {
      drag.moved = true;
      lastCardTapRef.current = { id: null, time: 0 };
    }
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    onMoveCard(card.id, clamp(drag.origX + dxPct, 0, 100), clamp(drag.origY + dyPct, 0, 100));
  };

  const handleCardPointerUp = (e) => {
    cardPointersRef.current.delete(e.pointerId);
    if (cardPointersRef.current.size < 2) {
      cardPinchRef.current = null;
    }
    const drag = dragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      dragRef.current = null;
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (_err) {
      // ignore
    }
  };

  const handleCornerPointerDown = (e, card, cornerKey) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();
    const isCardInPerspective = !isV2 && perspectiveCardId === card.id;
    if (!isCardInPerspective) {
      onSelectCard(card.id);
    }

    const currentCorners = card.corners || createDefaultCorners();
    cornerDragRef.current = {
      cardId: card.id,
      cornerKey,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      isPerspective: isCardInPerspective,
      origScale: isV2 ? card.scaleSquare ?? 0.84 : card.scaleCard ?? 1,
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

    if (!drag.isPerspective) {
      const signX = cornerKey === "tr" || cornerKey === "br" ? 1 : -1;
      const signY = cornerKey === "br" || cornerKey === "bl" ? 1 : -1;
      const delta = (signX * rawDx + signY * rawDy) / 140;
      onSetCardScale(card.id, Math.max(0.5, drag.origScale + delta));
      return;
    }

    const cardScale = card.scaleCard ?? 1;
    const rad = (-(card.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = (rawDx * cos - rawDy * sin) / cardScale;
    const dy = (rawDx * sin + rawDy * cos) / cardScale;
    const orig = drag.origCorners;

    const nextX = clamp(Math.round(orig[cornerKey].x + dx), -90, 90);
    const nextY = clamp(Math.round(orig[cornerKey].y + dy), -90, 90);
    onMoveCorner(card.id, cornerKey, nextX, nextY);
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

  const handleRotatePointerDown = (e, card) => {
    if (isV2 || (e.button !== 0 && e.pointerType === "mouse")) return;
    e.stopPropagation();
    if (perspectiveCardId !== card.id) {
      onSelectCard(card.id);
    }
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
    if (isV2 || !drag || drag.cardId !== card.id || drag.pointerId !== e.pointerId) return;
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

  const handleStagePointerDown = (e) => {
    if (e.target !== e.currentTarget && !e.target.classList?.contains("cards-layer")) return;

    if (!isV2 && perspectiveCardId) {
      onExitPerspective();
      onSelectCard(null);
      photoDragRef.current = null;
      photoPinchRef.current = null;
      stagePointersRef.current.clear();
      return;
    }

    onSelectCard(null);
    if (!photoUrl || isPhotoLocked || (e.button !== 0 && e.pointerType === "mouse")) return;

    stagePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (stagePointersRef.current.size === 2) {
      const pts = Array.from(stagePointersRef.current.values());
      const startDist = getPointerDistance(pts);
      if (startDist > 10) {
        photoDragRef.current = null;
        photoPinchRef.current = {
          startDist,
          origScale: photoTransform.scale ?? 1,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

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
    if ((!isV2 && perspectiveCardId) || isPhotoLocked) return;

    if (stagePointersRef.current.has(e.pointerId)) {
      stagePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const pinch = photoPinchRef.current;
    if (pinch && stagePointersRef.current.size >= 2) {
      const pts = Array.from(stagePointersRef.current.values());
      const dist = getPointerDistance(pts);
      if (dist > 0 && pinch.startDist > 0) {
        const nextScale =
          Math.round(Math.max(0.5, pinch.origScale * (dist / pinch.startDist)) * 100) / 100;
        onChangePhotoTransform({
          ...photoTransform,
          scale: nextScale,
        });
      }
      return;
    }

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
    stagePointersRef.current.delete(e.pointerId);
    if (stagePointersRef.current.size < 2) {
      photoPinchRef.current = null;
    }
    const drag = photoDragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      photoDragRef.current = null;
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (_err) {
      // ignore
    }
  };

  const is916 = ratio === "9:16";
  const canClickStageToUpload = !photoUrl;
  const isBlankCards = cards.length === 0;
  const isAnyPerspectiveActive = !isV2 && Boolean(perspectiveCardId);

  return (
    <section className="stage-column" aria-label={t.canvasPreviewLabel}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={handleFileChange}
      />

      <div className="stage-toolbar stage-toolbar-center">
        <div className="segmented ratio-group" role="group" aria-label={t.ratioToggleLabel}>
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
          className={`canvas-stage ${is916 ? "ratio-9-16" : "ratio-1-1"}${canClickStageToUpload
              ? " is-uploadable"
              : isAnyPerspectiveActive || isPhotoLocked
                ? " is-perspective-locked"
                : " is-photo-draggable"
            }`}
          tabIndex={0}
          aria-label={t.canvasAreaLabel}
          onClick={(e) => {
            if (
              canClickStageToUpload &&
              !isAnyPerspectiveActive &&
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
              alt={t.photoAlt}
              onLoad={(e) => {
                if (onPhotoLoad) {
                  onPhotoLoad(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight);
                }
              }}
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
              <p className="empty-title">{t.uploadPhoto}</p>
            </div>
          )}

          <div className="cards-layer" aria-live="polite">
            {cards.map((card) => {
              const isSelected = card.id === selectedCardId;
              const isPerspective = !isV2 && isSelected && perspectiveCardId === card.id;
              const isNew = !isSelected && newCardIds.includes(card.id);
              const size = cardSizes[card.id];
              const corners = isV2 ? createDefaultCorners() : card.corners || createDefaultCorners();
              const rotZ = isV2 ? 0 : card.rotation || 0;
              const cardScale = isV2 ? card.scaleSquare ?? 0.84 : card.scaleCard ?? 1;
              const radZ = (rotZ * Math.PI) / 180;
              const cosZ = Math.cos(radZ);
              const sinZ = Math.sin(radZ);
              const rotPt = (px, py) => ({
                x: px * cosZ - py * sinZ,
                y: px * sinZ + py * cosZ,
              });

              const customStyle = {};
              if (card.cardWidth) {
                customStyle.width = `${card.cardWidth * stageScale}px`;
                customStyle.minWidth = `${card.cardWidth * stageScale}px`;
                customStyle.maxWidth = `${card.cardWidth * stageScale}px`;
              }
              if (card.cardHeight) {
                customStyle.height = `${card.cardHeight * stageScale}px`;
              }
              if (typeof card.cardRadius === "number" && !isV2) {
                customStyle.borderRadius = `${card.cardRadius * stageScale}px`;
              }

              let cardStyle = {
                ...customStyle,
                transform: `translate(-50%, -50%) scale(${cardScale})`,
              };

              if (!isV2) {
                if (size && hasCustomCorners(corners)) {
                  const matrix = cssMatrix3dFromCorners(size.w, size.h, corners, stageScale);
                  cardStyle = {
                    ...customStyle,
                    transformOrigin: "0 0",
                    transform: `rotate(${rotZ}deg) scale(${cardScale}) translate(${-size.w / 2}px, ${-size.h / 2}px) ${matrix}`,
                  };
                } else {
                  cardStyle = {
                    ...customStyle,
                    transform: `translate(-50%, -50%) rotate(${rotZ}deg) scale(${cardScale})`,
                  };
                }
              }

              const scaledHalfW = size ? (size.w * cardScale) / 2 : 0;
              const scaledHalfH = size ? (size.h * cardScale) / 2 : 0;

              const handlePositions = size
                ? (() => {
                  if (isV2) {
                    return {
                      tl: { left: `${-scaledHalfW}px`, top: `${-scaledHalfH}px` },
                      tr: { left: `${scaledHalfW}px`, top: `${-scaledHalfH}px` },
                      br: { left: `${scaledHalfW}px`, top: `${scaledHalfH}px` },
                      bl: { left: `${-scaledHalfW}px`, top: `${scaledHalfH}px` },
                    };
                  }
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
                if (isV2) {
                  deleteBtnStyle = {
                    left: `${scaledHalfW}px`,
                    top: `${-scaledHalfH - (isSelected ? 22 : 0)}px`,
                  };
                } else {
                  const tr = rotPt(
                    (size.w / 2 + corners.tr.x * stageScale) * cardScale,
                    (-size.h / 2 + corners.tr.y * stageScale) * cardScale
                  );
                  deleteBtnStyle = {
                    left: `${tr.x}px`,
                    top: `${tr.y - (isSelected ? 22 : 0)}px`,
                  };
                  const topMid = rotPt(
                    ((corners.tl.x + corners.tr.x) / 2) * stageScale * cardScale,
                    (-size.h / 2 + ((corners.tl.y + corners.tr.y) / 2) * stageScale) * cardScale -
                    20
                  );
                  rotateBtnStyle = { left: `${topMid.x}px`, top: `${topMid.y}px` };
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
                    className={`song-card${isV2 ? " is-square" : ""}${isV3 ? " is-p5" : ""}${isSelected ? " is-selected" : ""
                      }${isPerspective ? " is-perspective" : ""}${isNew ? " is-new" : ""}`}
                    style={cardStyle}
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => handleCardPointerDown(e, card)}
                    onPointerMove={(e) => handleCardPointerMove(e, card)}
                    onPointerUp={handleCardPointerUp}
                    onPointerCancel={handleCardPointerUp}
                  >
                    {isV2 ? (
                      <div className="song-card-square-wrap">
                        <div
                          className="song-card-square-img-box"
                          style={
                            typeof card.cardRadius === "number"
                              ? { borderRadius: `${card.cardRadius * stageScale}px` }
                              : undefined
                          }
                        >
                          <img
                            className="song-card-square-cover"
                            src={card.coverUrl}
                            alt={`${t.coverAlt} ${card.title}`}
                            crossOrigin="anonymous"
                            draggable={false}
                            onError={(e) => {
                              e.currentTarget.src = makeCoverFallback(card.title);
                            }}
                          />
                        </div>
                        <p className="song-card-square-title">{card.title}</p>
                        <p className="song-card-square-artist">{card.artist}</p>
                      </div>
                    ) : isV3 ? (
                      <div className="song-card-p5-inner">
                        <div className="song-card-p5-cover-wrap">
                          <img
                            className="song-card-p5-cover"
                            src={card.coverUrl}
                            alt={`${t.coverAlt} ${card.title}`}
                            crossOrigin="anonymous"
                            draggable={false}
                            onError={(e) => {
                              e.currentTarget.src = makeCoverFallback(card.title);
                            }}
                          />
                          <span className="p5-eq-badge" aria-hidden="true">
                            <span />
                            <span />
                            <span />
                          </span>
                        </div>
                        <div className="song-card-p5-meta">
                          <p className="song-card-p5-title">{card.title}</p>
                          <span className="song-card-p5-artist">{card.artist}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="song-card-main">
                        <div className="song-card-cover-wrap">
                          <img
                            className="song-card-cover"
                            src={card.coverUrl}
                            alt={`${t.coverAlt} ${card.title}`}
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
                    )}
                  </div>

                  {isSelected && (
                    <button
                      type="button"
                      className="song-card-delete"
                      style={deleteBtnStyle}
                      title={t.deleteCardTitle}
                      aria-label={t.deleteCardAria(card.title)}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCard(card.id);
                      }}
                    >
                      ×
                    </button>
                  )}

                  {isSelected && !isV2 && (
                    <button
                      type="button"
                      className="rotate-handle"
                      style={rotateBtnStyle}
                      title={t.rotateCardTitle}
                      aria-label={t.rotateCardAria(card.title)}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => handleRotatePointerDown(e, card)}
                      onPointerMove={(e) => handleRotatePointerMove(e, card)}
                      onPointerUp={handleRotatePointerUp}
                      onPointerCancel={handleRotatePointerUp}
                    >
                      ↻
                    </button>
                  )}

                  {(isSelected || isNew) &&
                    handlePositions &&
                    CORNER_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        className={`corner-handle${isNew ? " is-new" : ""}${isPerspective ? " is-perspective" : ""
                          }`}
                        style={handlePositions[key]}
                        aria-label={
                          isPerspective
                            ? t.cornerPerspectiveAria(key)
                            : t.cornerResizeAria(key)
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

      <div className="export-bar export-bar-bg" role="group" aria-label={t.canvasActionsLabel}>
        <button type="button" className="btn btn-outline" onClick={openPhotoPicker}>
          {t.uploadPhoto}
        </button>
        <select
          className="btn btn-outline"
          aria-label={t.present}
          value=""
          onChange={(e) => {
            if (e.target.value) {
              onApplyPreset(e.target.value);
            }
          }}
        >
          <option value="" disabled>
            {t.present}
          </option>
          <option value="present1">{t.presentOption(1, "9:16")}</option>
          <option value="present2">{t.presentOption(2, "9:16")}</option>
          <option value="present3">{t.presentOption(3, "1:1")}</option>
          <option value="present4">{t.presentOption(4, "1:1")}</option>
          <option value="present5">{t.presentOption(5, "9:16")}</option>
        </select>
        <button
          type="button"
          className={`btn btn-outline${isBlankCards ? " is-active-btn" : ""}`}
          aria-pressed={isBlankCards}
          onClick={onBlankCards}
        >
          {t.blank}
        </button>
        {/*
        <button
          type="button"
          className="btn btn-outline"
          title={t.downloadLayoutTitle}
          onClick={onDownloadLayout}
        >
          {t.downloadLayout}
        </button>
        */}
        <button
          type="button"
          className="btn btn-dark btn-icon"
          disabled={Boolean(exportingAction)}
          aria-label={t.downloadPng}
          title={t.downloadPng}
          onClick={onDownload}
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
    </section>
  );
}