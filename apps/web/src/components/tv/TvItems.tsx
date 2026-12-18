import { T, Var, msg, useGT } from "gt-react";
import type { MessageResolver } from "../../i18n/messages";
import type { EnvironmentId, ScopedThreadRef } from "@t3tools/contracts";
import {
  isWorkspaceAudioPreviewPath,
  isWorkspaceImagePreviewPath,
  isWorkspaceVideoPreviewPath,
} from "@t3tools/shared/filePreview";
import { lazy, Suspense } from "react";

import { resolveMarkdownFileLinkMeta } from "../../markdown-links";
import { isTvPdfHref, labelTvItems, type TvItemKind } from "./tvItems.logic";
import { TvWindow } from "./TvWindow";

const TvFileItem = lazy(() => import("./TvFileItem"));

const MIN_IMAGE_PX = 96;

export interface TvItem {
  readonly key: string;
  readonly kind: TvItemKind;
  readonly label: string;
  readonly detail: string;
  readonly element: HTMLElement;
}

/**
 * The tables, images, videos and file links rendered in the open thread, in reading order. The timeline
 * only mounts rows near the viewport, so this is what is on screen, not the whole history.
 */
export function collectTvItems(root: ParentNode, resolve: MessageResolver): TvItem[] {
  const found: Array<{
    kind: TvItemKind;
    name: string | null;
    detail: string;
    element: HTMLElement;
  }> = [];
  for (const element of root.querySelectorAll<HTMLElement>(
    ".chat-markdown table, img, video, audio, .chat-markdown a[href]",
  )) {
    if (element.closest('[contenteditable="true"]')) continue;
    if (element instanceof HTMLTableElement) {
      const columns = element.rows[0]?.cells.length ?? 0;
      found.push({
        kind: "table",
        name: null,
        detail: resolve(
          msg`${{ rows: Math.max(0, element.rows.length - 1) }} rows, ${{ columns }} columns`,
        ),
        element,
      });
    } else if (element instanceof HTMLImageElement) {
      if (element.naturalWidth < MIN_IMAGE_PX || element.naturalHeight < MIN_IMAGE_PX) continue;
      found.push({
        kind: "image",
        name: element.alt,
        detail: `${element.naturalWidth} × ${element.naturalHeight}`,
        element,
      });
    } else if (element instanceof HTMLAudioElement) {
      found.push({ kind: "audio", name: element.title, detail: "♫", element });
    } else if (element instanceof HTMLVideoElement) {
      found.push({ kind: "video", name: element.title, detail: "▶", element });
    } else {
      const href = element.getAttribute("href");
      if (!href || element.querySelector("img,video,audio")) continue;
      const path = href.split(/[?#]/)[0] ?? "";
      const kind = isTvPdfHref(href)
        ? "pdf"
        : isWorkspaceAudioPreviewPath(path)
          ? "audio"
          : isWorkspaceVideoPreviewPath(path)
            ? "video"
            : isWorkspaceImagePreviewPath(path)
              ? "image"
              : null;
      if (kind)
        found.push({ kind, name: element.textContent, detail: kind.toUpperCase(), element });
    }
  }
  const labels = labelTvItems(found);
  return found.map((item, index) => ({
    key: `${item.kind}:${index}`,
    kind: item.kind,
    label: labels[index] ?? item.kind,
    detail: item.detail,
    element: item.element,
  }));
}

export function TvItemRail({
  items,
  index,
  onPick,
}: {
  readonly items: ReadonlyArray<TvItem>;
  readonly index: number;
  readonly onPick: (index: number) => void;
}) {
  const gt = useGT();
  return (
    <div data-tv="rail">
      <TvWindow title={gt`On screen`}>
        <ul>
          {items.map((item, position) => (
            <li key={item.key}>
              <button
                type="button"
                data-tv="rail-item"
                ref={
                  position === index
                    ? (node) => node?.scrollIntoView({ block: "nearest" })
                    : undefined
                }
                data-focused={position === index ? "" : undefined}
                onClick={() => onPick(position)}
              >
                <span>{item.label}</span>
                <small>{item.detail}</small>
              </button>
            </li>
          ))}
        </ul>
      </TvWindow>
    </div>
  );
}

export interface TvItemThread {
  readonly environmentId: EnvironmentId;
  readonly threadRef: ScopedThreadRef;
  readonly cwd: string;
  readonly workspaceRoot: string;
}

export function TvItemBody({
  item,
  thread,
  zoom,
}: {
  readonly item: TvItem;
  readonly thread: TvItemThread | null;
  readonly zoom: number;
}) {
  if (item.kind === "table")
    return (
      <div
        data-tv="item-scroll"
        className="chat-markdown"
        style={{ fontSize: `${zoom}rem` }}
        ref={(node) => node?.replaceChildren(item.element.cloneNode(true))}
      />
    );
  const element = item.element;
  const inline = element instanceof HTMLMediaElement || element instanceof HTMLImageElement;
  const external =
    element instanceof HTMLAnchorElement &&
    /^https?:\/\//i.test(element.getAttribute("href") ?? "");
  const src = inline ? element.currentSrc || element.src : external ? element.href : null;
  const meta =
    thread === null || src
      ? null
      : resolveMarkdownFileLinkMeta(element.getAttribute("href") ?? undefined, thread.cwd);
  const source = src ? { src } : thread && meta ? { thread, absolutePath: meta.filePath } : null;
  return (
    <>
      {external && item.kind === "pdf" && (
        <a
          className="self-end px-4 text-xs text-primary"
          href={element.href}
          target="_blank"
          rel="noreferrer"
        >
          {item.label} ↗
        </a>
      )}
      <Suspense
        fallback={
          <p data-tv="item-note">
            <T>
              Opening <Var>{item.label}</Var>…
            </T>
          </p>
        }
      >
        {source ? (
          <TvFileItem source={source} item={item} zoom={zoom} />
        ) : (
          <p data-tv="item-note">
            <T>No preview for this file</T>
          </p>
        )}
      </Suspense>
    </>
  );
}
