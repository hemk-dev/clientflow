"use client";
import { Download, Eye, File as FileIcon, FileArchive, FileImage, FileText, Lock, Trash2, Upload, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ACCEPT, isPreviewable, MAX_FILE_BYTES, typeForName } from "@/lib/files";
import { ago, bytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteFile, finishUpload, setFileShared, startUpload } from "@/server/actions/workspace";
import { ActionButton, ConfirmButton } from "../forms/actions";
import { displayName } from "./bits";

export type FileRow = { id: string; name: string; contentType: string; sizeBytes: number; createdAt: Date; visibility: "INTERNAL" | "SHARED"; uploadedById?: string | null; uploadedBy: { name: string | null; email: string } | null; note?: string; fixed?: boolean };

function Glyph({ type }: { type: string }) {
  const I = type.startsWith("image/") ? FileImage : type === "application/zip" ? FileArchive : type === "application/pdf" || type.startsWith("text/") ? FileText : FileIcon;
  return <I className="size-5 shrink-0 text-primary" strokeWidth={1.7} aria-hidden />;
}

export function Files({ org, files, manage, me, controls = true }: { org: string; files: FileRow[]; /** May delete any file and change who sees it. */ manage: boolean; me: string; controls?: boolean }) {
  const [open, setOpen] = useState<FileRow | null>(null);
  const src = (f: FileRow, preview = false) => `/api/orgs/${org}/files/${f.id}${preview ? "?preview" : ""}`;
  return (
    <>
      <ul className="divide-y">{files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 px-5 py-3">
          <Glyph type={f.contentType} />
          <div className="min-w-0 flex-1">
            {isPreviewable(f.contentType) ? <button type="button" onClick={() => setOpen(f)} className="block max-w-full truncate text-left font-medium hover:underline">{f.name}</button> : <a href={src(f)} className="block truncate font-medium hover:underline">{f.name}</a>}
            <p suppressHydrationWarning className="truncate text-sm text-muted-foreground">{[bytes(f.sizeBytes), f.note, `${displayName(f.uploadedBy)}, ${ago(f.createdAt)}`].filter(Boolean).join(" · ")}</p>
          </div>
          {controls && manage && (f.fixed ? f.visibility === "INTERNAL" && <Lock className="size-4 text-muted-foreground" aria-label="Team only" /> :
            <ActionButton action={setFileShared.bind(null, org, { id: f.id, shared: f.visibility === "INTERNAL" })} success={f.visibility === "INTERNAL" ? "Shared with the client" : "Hidden from the client"} variant="ghost" size="sm" aria-label={f.visibility === "SHARED" ? `Stop sharing ${f.name}` : `Share ${f.name} with the client`}>{f.visibility === "SHARED" ? <Users /> : <Lock />}<span className="hidden sm:inline">{f.visibility === "SHARED" ? "Shared" : "Team only"}</span></ActionButton>)}
          {isPreviewable(f.contentType) && <Button variant="ghost" size="icon-sm" className="hidden sm:inline-flex" aria-label={`Preview ${f.name}`} onClick={() => setOpen(f)}><Eye /></Button>}
          <Button asChild variant="ghost" size="icon-sm"><a href={src(f)} aria-label={`Download ${f.name}`}><Download /></a></Button>
          {(manage || f.uploadedById === me) && <ConfirmButton action={deleteFile.bind(null, org, { id: f.id })} success="File deleted" variant="ghost" size="icon-sm" aria-label={`Delete ${f.name}`} title="Delete this file?" description={`${f.name} will be permanently deleted.`} confirm="Delete file"><Trash2 /></ConfirmButton>}
        </li>
      ))}</ul>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent aria-describedby={undefined} className="sm:max-w-4xl">
          <DialogHeader><DialogTitle className="truncate pr-8 text-left leading-normal">{open?.name}</DialogTitle></DialogHeader>
          {open && (open.contentType === "application/pdf" ? <iframe src={src(open, true)} title={open.name} className="h-[70dvh] w-full rounded-md border" />
            // eslint-disable-next-line @next/next/no-img-element -- private file behind a permission check, never cached by the optimizer
            : <img src={src(open, true)} alt={open.name} className="mx-auto max-h-[70dvh] rounded-md object-contain" />)}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Asks the server for a place to put the file, sends it there, then asks the server to check what arrived. */
export function Uploader({ org, target, shared = false, compact }: { org: string; target: { projectId: string; taskId?: string; deliverableId?: string }; shared?: boolean; compact?: boolean }) {
  const router = useRouter(), input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ name: string; pct: number } | null>(null), [over, setOver] = useState(false);

  async function one(file: File) {
    if (!typeForName(file.name)) throw new Error(`${file.name}: this file type is not supported.`);
    if (!file.size) throw new Error(`${file.name} is empty.`);
    if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name}: files can be up to ${bytes(MAX_FILE_BYTES)}.`);
    setProgress({ name: file.name, pct: 0 });
    const start = await startUpload(org, { ...target, name: file.name, size: file.size, shared });
    if (!start.ok) throw new Error(start.error);
    await new Promise<void>((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("PUT", start.data.url); x.setRequestHeader("content-type", start.data.contentType);
      x.upload.onprogress = (e) => e.lengthComputable && setProgress({ name: file.name, pct: Math.round((e.loaded / e.total) * 100) });
      x.onload = () => (x.status < 300 ? resolve() : reject(new Error(`${file.name} could not be uploaded.`)));
      x.onerror = () => reject(new Error(`${file.name} could not be uploaded. Check your connection.`));
      x.send(file);
    });
    const done = await finishUpload(org, { id: start.data.id });
    if (!done.ok) throw new Error(done.error);
  }
  async function all(list: FileList | null) {
    const files = [...(list ?? [])];
    let ok = 0;
    for (const f of files) { try { await one(f); ok++; } catch (e) { toast.error(e instanceof Error ? e.message : "The upload failed."); } }
    setProgress(null);
    if (input.current) input.current.value = "";
    if (ok) { toast.success(ok === 1 ? "File uploaded" : `${ok} files uploaded`); router.refresh(); }
  }
  const busy = !!progress;
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) void all(e.dataTransfer.files); }}
      className={cn(compact ? "" : "rounded-lg border border-dashed border-input p-5 text-center", over && "border-primary bg-good-bg")}>
      <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label="Choose files" onChange={(e) => void all(e.target.files)} />
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}><Upload />{busy ? `Uploading ${progress.pct}%` : "Upload files"}</Button>
      {!compact && <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">{busy ? progress.name : `Or drop them here. Images, PDFs, Office files and ZIPs up to ${bytes(MAX_FILE_BYTES)}.`}</p>}
    </div>
  );
}
