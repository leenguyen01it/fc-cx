/* eslint-disable @next/next/no-img-element -- ảnh nằm trên R2, không qua bộ tối ưu ảnh của Vercel */
"use client";

import { ChevronLeft, ChevronRight, Download, Play, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { MediaItem } from "@/lib/gallery";
import { formatDateTime } from "@/lib/text";
import { ConfirmButton, cx, toast } from "../ui";
import { myTokens, removeMine, subscribeTokens } from "./upload";

const EMPTY = "{}";
/** Các file máy này đã upload (để hiện nút xoá). */
function useMine(): Set<number> {
  const raw = useSyncExternalStore(
    subscribeTokens,
    () => JSON.stringify(myTokens()),
    () => EMPTY,
  );
  return new Set(Object.keys(JSON.parse(raw)).map(Number));
}

function Thumb({ item }: { item: MediaItem }) {
  if (item.thumb || item.kind === "image")
    return <img src={item.thumb ?? item.url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />;
  // Video không có ảnh nhỏ: để trình duyệt tự lấy khung hình
  return <video src={`${item.url}#t=0.5`} preload="metadata" muted playsInline className="size-full object-cover" />;
}

export function MediaGrid({ items, admin, limit }: { items: MediaItem[]; admin: boolean; limit?: number }) {
  const [open, setOpen] = useState<number | null>(null);
  const shown = limit ? items.slice(0, limit) : items;
  const more = items.length - shown.length;

  return (
    <>
      <ul className={cx("grid grid-cols-3 gap-1 overflow-hidden rounded-2xl", !limit && "sm:grid-cols-4")}>
        {shown.map((it, i) => (
          <li key={it.id} className="relative aspect-square bg-card-2">
            <button type="button" className="block size-full" onClick={() => setOpen(i)} aria-label="Xem">
              <Thumb item={it} />
              {it.kind === "video" && (
                <span className="absolute right-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-full bg-black/55 text-white">
                  <Play className="size-3.5 fill-current" />
                </span>
              )}
              {more > 0 && i === shown.length - 1 && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-xl font-bold text-white">
                  +{more + 1}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {open != null && <Lightbox items={items} start={open} admin={admin} onClose={() => setOpen(null)} />}
    </>
  );
}

function Lightbox({
  items,
  start,
  admin,
  onClose,
}: {
  items: MediaItem[];
  start: number;
  admin: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const mine = useMine();
  const [i, setI] = useState(start);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const count = items.length;
  const idx = Math.min(i, count - 1);
  const it = items[idx];

  const go = useCallback((d: number) => setI((v) => (Math.min(v, count - 1) + d + count) % count), [count]);

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go]);

  // Xoá hết thì đóng
  useEffect(() => {
    if (count === 0) onClose();
  }, [count, onClose]);
  if (!it) return null;

  const canDelete = admin || mine.has(it.id);

  return (
    <dialog
      ref={ref}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black"
      onClose={onClose}
      onTouchStart={(e) => {
        // Kéo thanh tua của video thì không chuyển ảnh
        touch.current = (e.target as HTMLElement).tagName === "VIDEO" ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const s = touch.current;
        touch.current = null;
        if (!s) return;
        const dx = e.changedTouches[0].clientX - s.x;
        const dy = e.changedTouches[0].clientY - s.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
        else if (dy > 100 && Math.abs(dy) > Math.abs(dx) * 1.5) onClose();
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 px-3 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2">
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex size-10 items-center justify-center rounded-full bg-white/10">
            <X className="size-5" />
          </button>
          <div className="min-w-0 flex-1 text-center text-xs">
            <p className="truncate font-semibold">{it.by}</p>
            <p className="tabular text-white/60">
              {idx + 1}/{count} · {formatDateTime(new Date(it.createdAt))}
            </p>
          </div>
          <a
            href={it.url}
            target="_blank"
            rel="noopener"
            aria-label="Mở bản gốc"
            className="flex size-10 items-center justify-center rounded-full bg-white/10"
          >
            <Download className="size-5" />
          </a>
          {canDelete && (
            <ConfirmButton
              ariaLabel="Xoá"
              className="flex size-10 items-center justify-center rounded-full bg-white/10"
              title={it.kind === "video" ? "Xoá video này?" : "Xoá ảnh này?"}
              confirmLabel="Xoá"
              onConfirm={async () => {
                const r = await removeMine(it.id);
                if (!r.ok) return toast.error(r.error);
                toast.success("Đã xoá");
                router.refresh();
              }}
            >
              <Trash2 className="size-5" />
            </ConfirmButton>
          )}
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center">
          {it.kind === "image" ? (
            <img
              key={it.id}
              src={it.url}
              alt=""
              width={it.width ?? undefined}
              height={it.height ?? undefined}
              className="max-h-full max-w-full object-contain select-none"
              style={it.thumb ? { backgroundImage: `url(${it.thumb})`, backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center" } : undefined}
            />
          ) : (
            <video
              key={it.id}
              src={it.url}
              poster={it.thumb ?? undefined}
              controls
              autoPlay
              playsInline
              className="max-h-full max-w-full"
            />
          )}
          {count > 1 && (
            <>
              <NavBtn side="left" onClick={() => go(-1)} />
              <NavBtn side="right" onClick={() => go(1)} />
            </>
          )}
        </div>
        <div className="pb-[max(env(safe-area-inset-bottom),0.75rem)]" />
      </div>
    </dialog>
  );
}

function NavBtn({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Trước" : "Sau"}
      className={cx(
        "absolute top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 backdrop-blur sm:flex",
        side === "left" ? "left-3" : "right-3",
      )}
    >
      <Icon className="size-6" />
    </button>
  );
}
