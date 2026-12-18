import { lazy } from "react";
import { T } from "gt-react";
import { useAssetUrlState } from "../../assets/assetUrls";
import { workspaceAssetResource } from "../files/filePreviewMode";
import { FileSurfaceLoading } from "../files/fileSurfaceChrome";
import type { TvItem, TvItemThread } from "./TvItems";

const PdfViewer = lazy(() => import("../files/PdfViewer"));

export default function TvFileItem({
  source,
  item,
  zoom,
}: {
  source: { src: string } | { thread: TvItemThread; absolutePath: string };
  item: TvItem;
  zoom: number;
}) {
  return "src" in source ? (
    <TvMedia item={item} zoom={zoom} src={source.src} />
  ) : (
    <WorkspaceMedia {...source} item={item} zoom={zoom} />
  );
}

function WorkspaceMedia({
  thread,
  absolutePath,
  item,
  zoom,
}: {
  thread: TvItemThread;
  absolutePath: string;
  item: TvItem;
  zoom: number;
}) {
  const resource = workspaceAssetResource({
    kind: "media-file",
    draft: false,
    threadRef: thread.threadRef,
    workspaceRoot: thread.workspaceRoot,
    absolutePath,
  });
  const asset = useAssetUrlState(thread.environmentId, resource);
  if (asset._tag === "Failure")
    return (
      <p data-tv="item-note">
        <T>No preview for this file</T>
      </p>
    );
  if (asset._tag !== "Success") return <FileSurfaceLoading />;
  return <TvMedia item={item} src={asset.url} zoom={zoom} />;
}

function TvMedia({ item, src, zoom }: { item: TvItem; src: string; zoom: number }) {
  if (item.kind === "audio") return <audio className="m-auto w-3/4" controls src={src} />;
  if (item.kind === "video")
    return <video className="min-h-0 flex-1" playsInline controls src={src} />;
  if (item.kind === "pdf") return <PdfViewer src={src} title={item.label} />;
  return (
    <div data-tv="item-scroll">
      <img
        data-tv="item-image"
        referrerPolicy="no-referrer"
        src={src}
        alt={item.label}
        style={{
          width: `${zoom * 100}%`,
          height: `${zoom * 100}%`,
        }}
      />
    </div>
  );
}
