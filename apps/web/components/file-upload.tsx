"use client";

import { useState } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, X, Image as ImageIcon, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "../lib/utils";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

interface Props {
  value?: string;
  onChange: (url: string | null) => void;
  projectId?: string;
  kind?:
    | "CHARACTER_REFERENCE"
    | "STYLE_REFERENCE"
    | "STORYBOARD_REFERENCE"
    | "IMAGE";
  label?: string;
  className?: string;
}

export function FileUpload({
  value,
  onChange,
  projectId,
  kind = "IMAGE",
  label = "Reference image",
  className,
}: Props) {
  const [busy, setBusy] = useState(false);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { "image/*": [] },
    multiple: false,
    onDrop: async (files) => {
      if (!files[0]) return;
      setBusy(true);
      try {
        const fd = new FormData();
        fd.append("file", files[0]);
        if (projectId) fd.append("projectId", projectId);
        fd.append("kind", kind);
        const token =
          typeof window !== "undefined"
            ? localStorage.getItem("cs.accessToken")
            : null;
        const res = await fetch(`${API_BASE}/media/upload`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd,
        });
        if (!res.ok)
          throw new Error(`Upload failed: ${res.status} ${await res.text()}`);
        const asset = await res.json();
        onChange(asset.url);
        toast.success("Image uploaded");
      } catch (e: any) {
        toast.error(e.message);
      } finally {
        setBusy(false);
      }
    },
  });

  return (
    <div className={cn("w-full", className)}>
      <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1">
        {label}
      </div>
      {value ? (
        <div className="relative border rounded-md overflow-hidden group">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt={label} className="w-full h-32 object-cover" />
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute top-2 right-2 p-1 rounded bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
            aria-label="Remove"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div
          {...getRootProps()}
          className={cn(
            "border-2 border-dashed rounded-md p-4 text-center cursor-pointer transition-colors h-32 flex flex-col items-center justify-center gap-2",
            isDragActive
              ? "border-primary bg-primary/5"
              : "border-border hover:border-primary/50",
            busy && "opacity-50 pointer-events-none",
          )}
        >
          <input {...getInputProps()} />
          {busy ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              <div className="text-xs text-muted-foreground">Uploading…</div>
            </>
          ) : (
            <>
              {isDragActive ? (
                <Upload className="w-5 h-5 text-primary" />
              ) : (
                <ImageIcon className="w-5 h-5 text-muted-foreground" />
              )}
              <div className="text-xs text-muted-foreground">
                {isDragActive
                  ? "Drop to upload"
                  : "Drop image or click to browse"}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
