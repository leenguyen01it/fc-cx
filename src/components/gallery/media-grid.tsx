/* eslint-disable @next/next/no-img-element -- ảnh nằm trên R2, không qua bộ tối ưu ảnh của Vercel */
"use client";

import { ChevronLeft, ChevronRight, Download, Play, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { MediaItem } from "@/lib/gallery";
import { formatDateTime } from "@/lib/text";
import { Avatar, ConfirmButton, cx, toast } from "../ui";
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

/** Ảnh nhỏ: nền lấp lánh khi đang tải, tải xong thì hiện dần từ mờ → rõ. */
function Thumb({ item }: { item: MediaItem }) {
  const [loaded, setLoaded] = useState(false);
  const done = () => setLoaded(true);
  const cls = "photo-img size-full object-cover";
  return (
    <span className={cx("block size-full overflow-hidden", !loaded && "photo-shimmer")}>
      {item.thumb || item.kind === "image" ? (
        <img
          // Ảnh đã có trong bộ nhớ đệm có thể tải xong trước khi React gắn onLoad
          ref={(el) => {
            if (el?.complete && el.naturalWidth) done();
          }}
          src={item.thumb ?? item.url}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={done}
          onError={done}
          data-loaded={loaded || undefined}
          className={cls}
        />
      ) : (
        // Video không có ảnh nhỏ: để trình duyệt tự lấy khung hình
        <video
          src={`${item.url}#t=0.5`}
          preload="metadata"
          muted
          playsInline
          onLoadedData={done}
          onError={done}
          data-loaded={loaded || undefined}
          className={cls}
        />
      )}
    </span>
  );
}

export function MediaGrid({ items, admin, limit }: { items: MediaItem[]; admin: boolean; limit?: number }) {
  const [open, setOpen] = useState<number | null>(null);
  const shown = limit ? items.slice(0, limit) : items;
  const more = items.length - shown.length;

  return (
    <>
      <ul className={cx("grid grid-cols-3 gap-1 overflow-hidden rounded-2xl", !limit && "sm:grid-cols-4")}>
        {shown.map((it, i) => (
          <li key={it.id} className="photo-in relative aspect-square bg-card-2" style={{ "--i": i } as CSSProperties}>
            <button
              type="button"
              className="photo-tile block size-full overflow-hidden transition-transform duration-150 active:scale-[0.94]"
              onClick={() => setOpen(i)}
              aria-label="Xem"
            >
              <Thumb item={it} />
              <span className="absolute bottom-1.5 left-1.5 rounded-full ring-2 ring-white/80" title={it.by}>
                <Avatar name={it.by} id={it.byId} size="xs" />
              </span>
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
  /** Hiệu ứng của ảnh đang hiện: phóng ra khi mở, trượt theo hướng khi chuyển. */
  const [anim, setAnim] = useState<"lb-zoom" | "lb-next" | "lb-prev">("lb-zoom");
  const touch = useRef<{ x: number; y: number } | null>(null);
  const count = items.length;
  const idx = Math.min(i, count - 1);
  const it = items[idx];

  const go = useCallback(
    (d: number) => {
      setAnim(d > 0 ? "lb-next" : "lb-prev");
      setI((v) => (Math.min(v, count - 1) + d + count) % count);
    },
    [count],
  );

  // Mờ dần rồi mới đóng hẳn
  const closing = useRef(false);
  const close = useCallback(() => {
    const d = ref.current;
    if (!d || closing.current) return;
    closing.current = true;
    d.removeAttribute("data-shown");
    setTimeout(onClose, 220);
  }, [onClose]);

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    const raf = requestAnimationFrame(() => d.setAttribute("data-shown", ""));
    document.documentElement.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(raf);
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
      className="lightbox m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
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
        else if (dy > 100 && Math.abs(dy) > Math.abs(dx) * 1.5) close();
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 px-3 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2">
          <button type="button" onClick={close} aria-label="Đóng" className="flex size-10 items-center justify-center rounded-full bg-white/10">
            <X className="size-5" />
          </button>
          <div className="min-w-0 flex-1 text-center text-xs">
            <p className="flex items-center justify-center gap-1.5 truncate font-semibold">
              <Avatar name={it.by} id={it.byId} size="xs" />
              {it.by}
            </p>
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
              className={cx(anim, "max-h-full max-w-full object-contain select-none")}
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
              className={cx(anim, "max-h-full max-w-full")}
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
