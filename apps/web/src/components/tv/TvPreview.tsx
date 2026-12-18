import { useState, useRef, type RefObject, type MouseEvent } from "react";
import { msg, useGT, useMessages } from "gt-react";
import { MaximizeIcon, MinimizeIcon } from "lucide-react";
import { Kbd } from "../ui/kbd";
import { toastManager } from "../ui/toast";
import { collectTvItems, type TvItem } from "./TvItems";
import { stepTvIndex } from "./tvHub.logic";
import type { TvAction } from "./tvControls";

interface RailState {
  readonly forKey: string;
  readonly items: ReadonlyArray<TvItem>;
  readonly index: number;
  readonly open: boolean;
  readonly expanded?: boolean;
  readonly zoom?: number;
}

export function findScrollable(root: HTMLElement): HTMLElement | null {
  for (const element of root.querySelectorAll<HTMLElement>(
    '[data-tv="item-scroll"], .overflow-auto, .overflow-y-auto, [data-slot="scroll-area-viewport"], .file-preview-virtualizer',
  )) {
    if (element.scrollHeight <= element.clientHeight + 1) continue;
    const overflow = getComputedStyle(element).overflowY;
    if (overflow === "auto" || overflow === "scroll") return element;
  }
  return null;
}

export function useTvPreview(
  routeThreadKey: string | null,
  pageRef: RefObject<HTMLDivElement | null>,
) {
  const resolve = useMessages();
  const [rail, setRail] = useState<RailState | null>(null);
  const itemRef = useRef<HTMLDivElement>(null);
  const activeRail = rail !== null && rail.forKey === routeThreadKey ? rail : null;
  const activeItem = activeRail?.items[activeRail.index] ?? null;

  if (rail && !activeRail) setRail(null);
  const closeItems = () => setRail(null);
  const pickItem = (index: number) => {
    if (activeRail) setRail({ ...activeRail, index, open: true });
  };
  const openLink = (event: MouseEvent<HTMLDivElement>) => {
    if (
      !routeThreadKey ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.altKey ||
      event.metaKey ||
      event.shiftKey ||
      event.ctrlKey ||
      !(event.target instanceof Element)
    )
      return;
    const link = event.target.closest(".chat-markdown a[href]");
    if (!link) return;
    const items = collectTvItems(event.currentTarget, resolve);
    const index = items.findIndex((item) => item.element === link);
    if (index === -1) return;
    event.preventDefault();
    event.stopPropagation();
    setRail({ forKey: routeThreadKey, items, index, open: true });
  };
  // Tab lists what is on screen; Enter pops the picked item out into its own window.
  const itemKey = (key: string): boolean => {
    if (key === "Tab") {
      const items =
        activeRail !== null || pageRef.current === null
          ? []
          : collectTvItems(pageRef.current, resolve);
      if (!activeRail && items.length === 0)
        toastManager.add({ type: "info", title: resolve(msg("No linked items available.")) });
      setRail(
        items.length > 0 && routeThreadKey !== null
          ? { forKey: routeThreadKey, items, index: 0, open: false }
          : null,
      );
      return true;
    }
    if (activeRail === null) return false;
    const step = (delta: number) =>
      setRail({
        ...activeRail,
        zoom: 1,
        index: stepTvIndex(activeRail.index, delta, activeRail.items.length),
      });
    switch (key) {
      case "Escape":
        setRail(
          activeRail.expanded
            ? { ...activeRail, expanded: false }
            : activeRail.open
              ? { ...activeRail, open: false, zoom: 1 }
              : null,
        );
        return true;
      case "fullscreen":
        if (activeRail.open) setRail({ ...activeRail, expanded: !activeRail.expanded });
        return true;
      case "larger":
      case "smaller": {
        const direction = key === "larger" ? 1 : -1;
        if (activeItem?.kind === "pdf") {
          itemRef.current
            ?.querySelector(`[data-pdf-zoom="${direction === 1 ? "in" : "out"}"]`)
            ?.closest("button")
            ?.click();
        } else
          setRail({
            ...activeRail,
            zoom: Math.max(0.5, Math.min(4, (activeRail.zoom ?? 1) + direction * 0.25)),
          });
        return true;
      }
      case "Enter":
        if (activeRail.open) {
          const video = itemRef.current?.querySelector<HTMLMediaElement>("video,audio");
          if (video) {
            if (video.paused) void video.play().catch(() => undefined);
            else video.pause();
          } else itemKey("fullscreen");
          return true;
        }
        setRail({ ...activeRail, open: true });
        return true;
      case "ArrowUp":
      case "ArrowDown": {
        const delta = key === "ArrowDown" ? 1 : -1;
        if (!activeRail.open) step(delta);
        else {
          const scroller = itemRef.current === null ? null : findScrollable(itemRef.current);
          scroller?.scrollBy({ top: delta * scroller.clientHeight * 0.8, behavior: "smooth" });
        }
        return true;
      }
      case "ArrowLeft":
      case "ArrowRight":
        if (!activeRail.open) return false;
        if (activeRail.expanded) {
          const media = itemRef.current?.querySelector<HTMLMediaElement>("video,audio");
          if (media && Number.isFinite(media.duration)) {
            media.currentTime = Math.max(
              0,
              Math.min(media.duration, media.currentTime + (key === "ArrowRight" ? 10 : -10)),
            );
            return true;
          }
          const scroll = itemRef.current?.querySelector<HTMLElement>(
            '[data-tv="item-scroll"], .overflow-auto',
          );
          if (scroll && scroll.scrollWidth > scroll.clientWidth + 1) {
            scroll.scrollBy({ left: (key === "ArrowRight" ? 1 : -1) * scroll.clientWidth * 0.6 });
            return true;
          }
        }
        step(key === "ArrowRight" ? 1 : -1);
        return true;
      default:
        return false;
    }
  };

  return { activeRail, activeItem, itemRef, itemKey, closeItems, openLink, pickItem };
}

export function TvPreviewControls({
  activeRail,
  itemKey,
  legend,
}: {
  activeRail: RailState;
  itemKey: (key: string) => boolean;
  legend: (action: TvAction) => string;
}) {
  const gt = useGT();
  const activeItem = activeRail.items[activeRail.index];
  return (
    <>
      <button type="button" onClick={() => itemKey("Escape")}>
        <Kbd>{legend("back")}</Kbd>
        {gt`Back`}
      </button>
      <button type="button" onClick={() => itemKey(activeRail.open ? "ArrowLeft" : "ArrowUp")}>
        {legend(activeRail.open ? "left" : "up")}
      </button>
      <button type="button" onClick={() => itemKey("Enter")}>
        <Kbd>{legend("confirm")}</Kbd>
        {activeItem?.kind === "audio" || activeItem?.kind === "video" ? "▶ / Ⅱ" : null}{" "}
        {activeRail.index + 1} / {activeRail.items.length}
      </button>
      <button type="button" onClick={() => itemKey(activeRail.open ? "ArrowRight" : "ArrowDown")}>
        {legend(activeRail.open ? "right" : "down")}
      </button>
      {activeRail.open && (
        <>
          {(activeItem?.kind === "image" ||
            activeItem?.kind === "table" ||
            activeItem?.kind === "pdf") && (
            <>
              <button type="button" onClick={() => itemKey("smaller")}>
                <Kbd>{legend("smaller")}</Kbd>
                {gt`Zoom out`}
              </button>
              <button type="button" onClick={() => itemKey("larger")}>
                <Kbd>{legend("larger")}</Kbd>
                {gt`Zoom in`}
              </button>
            </>
          )}
          <button type="button" onClick={() => itemKey("fullscreen")} aria-label={gt`Full screen`}>
            <Kbd>{legend("fullscreen")}</Kbd>
            {activeRail.expanded ? <MinimizeIcon /> : <MaximizeIcon />}
          </button>
        </>
      )}
    </>
  );
}
