"use client";

import { CircleAlert, CircleCheck, ImagePlus, LoaderCircle, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { IMAGE_MAX, MB, VIDEO_MAX } from "@/lib/media";
import { setMe, useMe } from "../use-me";
import { btn, cx, Select, Sheet, toast } from "../ui";
import { uploadOne, type UploadTarget } from "./upload";

interface Job {
  name: string;
  progress: number;
  error: string | null;
  done: boolean;
}

const ACCEPT = "image/*,video/mp4,video/quicktime,video/webm,.heic,.heif,.mov";

/** Nút thêm ảnh/video: chọn tên (nếu chưa chọn) → chọn file → upload song song 2 file một lúc. */
export function UploadButton({
  target,
  members,
  admin,
  className,
  children,
}: {
  target: UploadTarget;
  members: { id: number; name: string }[];
  admin: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const me = useMe();
  const known = members.some((m) => m.id === me);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const running = jobs.some((j) => !j.done);

  // Đang upload mà đóng trang thì hỏi lại
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const run = async (files: File[]) => {
    if (!files.length) return;
    const uploader = known ? me : null;
    setJobs(files.map((f) => ({ name: f.name, progress: 0, error: null, done: false })));
    const set = (i: number, patch: Partial<Job>) =>
      setJobs((js) => js.map((j, k) => (k === i ? { ...j, ...patch } : j)));

    let next = 0;
    let ok = 0;
    const worker = async () => {
      while (next < files.length) {
        const i = next++;
        const error = await uploadOne(files[i], target, uploader, (r) => set(i, { progress: r })).catch(
          () => "Upload lỗi – thử lại",
        );
        if (!error) ok++;
        set(i, { error, done: true, progress: error ? 0 : 1 });
      }
    };
    await Promise.all([worker(), worker()]);
    router.refresh();
    if (ok === files.length) {
      toast.success(`Đã thêm ${ok} file`);
      setJobs([]);
    } else if (ok > 0) toast.info(`Đã thêm ${ok}/${files.length} file`);
    else toast.error("Không upload được file nào");
  };

  const pick = () => input.current?.click();

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          run(files);
        }}
      />
      <button
        type="button"
        disabled={running}
        className={className ?? cx(btn.soft, "w-full")}
        onClick={() => (known || admin ? pick() : setAsking(true))}
      >
        {running ? <LoaderCircle className="animate-spin" /> : <ImagePlus />}
        {running ? "Đang upload…" : (children ?? "Thêm ảnh, video")}
      </button>

      <Sheet open={asking} onClose={() => setAsking(false)} title="Bạn là ai?" icon={<UserRound />}>
        <Select
          value=""
          onChange={(v) => {
            setMe(Number(v));
            setAsking(false);
            // Chọn tên xong là mở luôn thư viện ảnh (vẫn trong cùng thao tác bấm của người dùng)
            pick();
          }}
          title="Bạn là ai?"
          placeholder="Chọn tên của bạn"
          icon={<UserRound />}
          searchable
          options={members.map((m) => ({ value: String(m.id), label: m.name }))}
        />
      </Sheet>

      <Sheet
        open={jobs.length > 0}
        onClose={() => !running && setJobs([])}
        title={running ? "Đang upload" : "Upload xong"}
        description={`Ảnh tối đa ${IMAGE_MAX / MB}MB · video tối đa ${VIDEO_MAX / MB}MB`}
        icon={<ImagePlus />}
      >
        <ul className="space-y-2 pb-2">
          {jobs.map((j, i) => (
            <li key={i} className="rounded-2xl bg-card-2 p-3">
              <div className="flex items-center gap-2 text-sm">
                {j.error ? (
                  <CircleAlert className="size-4 shrink-0 text-team-a" />
                ) : j.done ? (
                  <CircleCheck className="size-4 shrink-0 text-paid" />
                ) : (
                  <LoaderCircle className="size-4 shrink-0 animate-spin text-muted" />
                )}
                <span className="min-w-0 flex-1 truncate font-medium">{j.name}</span>
                {!j.done && <span className="tabular text-xs text-muted">{Math.round(j.progress * 100)}%</span>}
              </div>
              {j.error ? (
                <p className="mt-1 text-xs text-team-a">{j.error}</p>
              ) : (
                !j.done && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${j.progress * 100}%` }} />
                  </div>
                )
              )}
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
