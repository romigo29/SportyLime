import { Children, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import styles from "./CardCarousel.module.css";

const edgeTolerance = 1;
const dragThreshold = 6;

function scrollEdges(viewport) {
  return {
    previous: viewport.scrollLeft > edgeTolerance,
    next: viewport.scrollWidth - viewport.clientWidth - viewport.scrollLeft > edgeTolerance
  };
}

function CarouselArrow({ direction, controls, onClick }) {
  const previous = direction < 0;
  return <button className={styles.arrow + " " + (previous ? styles.previous : styles.next)}
    type="button" aria-label={previous ? "Листать влево" : "Листать вправо"} aria-controls={controls} onClick={onClick}>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={previous ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  </button>;
}

export function CardCarousel({ label, resetKey, children }) {
  const viewportRef = useRef(null);
  const pointer = useRef(null);
  const suppressClick = useRef(false);
  const viewportId = useId();
  const [edges, setEdges] = useState({ previous: false, next: false });
  const [dragging, setDragging] = useState(false);
  const count = Children.count(children);

  const updateEdges = useCallback(() => {
    const next = scrollEdges(viewportRef.current);
    setEdges((current) => current.previous === next.previous && current.next === next.next ? current : next);
  }, []);

  useLayoutEffect(() => {
    viewportRef.current.scrollLeft = 0;
    updateEdges();
  }, [resetKey, updateEdges]);

  useLayoutEffect(updateEdges, [count, updateEdges]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const resize = new ResizeObserver(updateEdges);
    resize.observe(viewport);

    function wheel(event) {
      if (event.ctrlKey || !event.cancelable) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      const { previous, next } = scrollEdges(viewport);
      if (!delta || (delta < 0 ? !previous : !next)) return;

      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientWidth : 1;
      event.preventDefault();
      viewport.scrollLeft += delta * unit;
    }

    viewport.addEventListener("wheel", wheel, { passive: false });
    return () => {
      resize.disconnect();
      viewport.removeEventListener("wheel", wheel);
    };
  }, [updateEdges]);

  const scrollable = edges.previous || edges.next;

  function scrollCard(direction) {
    const viewport = viewportRef.current;
    const [first, second] = viewport.children;
    if (!second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    viewport.scrollBy({
      left: direction * step,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  }

  function startDrag(event) {
    suppressClick.current = false;
    if (!scrollable || event.pointerType !== "mouse" || event.button !== 0 ||
        event.target.closest?.("input, select, textarea, video, audio")) return;
    pointer.current = { id: event.pointerId, startX: event.clientX, startScroll: event.currentTarget.scrollLeft, active: false };
  }

  function moveDrag(event) {
    const drag = pointer.current;
    if (drag?.id !== event.pointerId) return;
    const distance = event.clientX - drag.startX;
    if (!drag.active) {
      if (Math.abs(distance) < dragThreshold) return;
      drag.active = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    event.preventDefault();
    event.currentTarget.scrollLeft = drag.startScroll - distance;
  }

  function endDrag(event) {
    if (pointer.current?.id !== event.pointerId) return;
    pointer.current = null;
    setDragging(false);
  }

  return <div className={styles.carousel}>
    <div ref={viewportRef} id={viewportId} className={styles.viewport} role="region" aria-label={label}
      tabIndex={scrollable ? 0 : undefined} data-scrollable={scrollable} data-dragging={dragging}
      onScroll={updateEdges} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
      onLostPointerCapture={endDrag} onPointerCancel={endDrag} onPointerLeave={(event) => {
        if (!pointer.current?.active) endDrag(event);
      }}
      onDragStart={(event) => { if (scrollable) event.preventDefault(); }}
      onClickCapture={(event) => {
        if (!suppressClick.current || event.detail === 0) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}>
      {children}
    </div>
    {edges.previous && <CarouselArrow direction={-1} controls={viewportId} onClick={() => scrollCard(-1)} />}
    {edges.next && <CarouselArrow direction={1} controls={viewportId} onClick={() => scrollCard(1)} />}
  </div>;
}
