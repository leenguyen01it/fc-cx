"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteAlbum, renameAlbum } from "@/app/gallery-actions";
import { todayVN } from "@/lib/text";
import { btn, ConfirmButton, cx, DateField, Sheet, TextInput, toast } from "../ui";
import { UploadButton } from "./upload-button";

type Members = { id: number; name: string }[];

/** Thêm ảnh cho một ngày bất kỳ (ngày có trận thì tự vào album của trận). */
export function DateUpload({ members, admin }: { members: Members; admin: boolean }) {
  const [date, setDate] = useState(todayVN());
  return (
    <div className="space-y-2">
      <DateField value={date} onChange={setDate} title="Ảnh ngày nào?" />
      <UploadButton target={{ date }} members={members} admin={admin} className={cx(btn.primary, "w-full")} />
    </div>
  );
}

/** Admin: đổi tên / xoá album. */
export function AlbumAdmin({ id, title }: { id: number; title: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(title);
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <button type="button" className={btn.icon} aria-label="Đổi tên album" onClick={() => setOpen(true)}>
        <Pencil />
      </button>
      <ConfirmButton
        ariaLabel="Xoá album"
        className={btn.icon}
        title="Xoá cả album?"
        description="Toàn bộ ảnh, video trong album sẽ bị xoá."
        confirmLabel="Xoá album"
        onConfirm={async () => {
          const r = await deleteAlbum(id);
          if (!r.ok) return toast.error(r.error);
          toast.success("Đã xoá album");
          router.push("/?tab=anh");
        }}
      >
        <Trash2 />
      </ConfirmButton>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Tên album"
        icon={<Pencil />}
        footer={
          <button
            type="button"
            disabled={pending}
            className={cx(btn.primary, "w-full")}
            onClick={() =>
              start(async () => {
                const r = await renameAlbum({ id, title: value });
                if (!r.ok) return void toast.error(r.error);
                toast.success("Đã lưu");
                setOpen(false);
                router.refresh();
              })
            }
          >
            Lưu
          </button>
        }
      >
        <TextInput value={value} onChange={(e) => setValue(e.target.value)} maxLength={80} placeholder="VD: Liên hoan cuối năm" />
      </Sheet>
    </div>
  );
}
