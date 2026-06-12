"use client";

import { useState } from "react";
import { useDropzone } from "react-dropzone";
import { FileUp, Loader2, FileText } from "lucide-react";
import { toast } from "sonner";
import { cn } from "../lib/utils";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

interface Props {
  projectId: string;
  onImported?: () => void;
}

/**
 * Drag-drop a PDF, FDX, Fountain, or TXT file. The API auto-detects format
 * (extension → mime → magic bytes), parses scenes, and creates the Screenplay.
 */
export function ScreenplayUpload({ projectId, onImported }: Props) {
  const [busy, setBusy] = useState(false);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      "application/pdf": [".pdf"],
      "application/xml": [".fdx"],
      "text/xml": [".fdx"],
      "text/plain": [".txt", ".fountain"],
      "application/octet-stream": [".fdx", ".fountain"], // some OS report this
    },
    multiple: false,
    onDrop: async (files) => {
      if (!files[0]) return;
      setBusy(true);
      try {
        const fd = new FormData();
        fd.append("file", files[0]);
        const token =
          typeof window !== "undefined"
            ? localStorage.getItem("cs.accessToken")
            : null;
        const res = await fetch(
          `${API_BASE}/projects/${projectId}/screenplays/import`,
          {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: fd,
          },
        );
        if (!res.ok)
          throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`);
        const sp = await res.json();
        toast.success(
          `Imported "${sp.title}" — ${sp.scenes?.length ?? 0} scenes`,
        );
        onImported?.();
      } catch (e: any) {
        toast.error(e.message);
      } finally {
        setBusy(false);
      }
    },
  });

  return (
    <div
      {...getRootProps()}
      className={cn(
        "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors",
        isDragActive
          ? "border-primary bg-primary/5"
          : "border-border hover:border-primary/50",
        busy && "opacity-50 pointer-events-none",
      )}
    >
      <input {...getInputProps()} />
      <div className="flex flex-col items-center gap-2">
        {busy ? (
          <>
            <Loader2 className="w-7 h-7 animate-spin text-muted-foreground" />
            <div className="text-sm text-muted-foreground">Parsing…</div>
          </>
        ) : isDragActive ? (
          <>
            <FileUp className="w-7 h-7 text-primary" />
            <div className="text-sm">Drop to import</div>
          </>
        ) : (
          <>
            <FileText className="w-7 h-7 text-muted-foreground" />
            <div className="text-sm">
              <span className="font-medium">Drag-drop or click</span> to import
              a screenplay
            </div>
            <div className="text-xs text-muted-foreground">
              PDF · FDX (Final Draft / StudioBinder) · Fountain · TXT
            </div>
          </>
        )}
      </div>
    </div>
  );
}
