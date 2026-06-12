"use client";

import { useEffect, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

export interface JobSnapshot {
  id: string;
  status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  errorMessage?: string;
  storyboard?: { id: string; imageUrl?: string };
  videoClip?: { id: string; videoUrl?: string };
}

/**
 * Subscribes to /api/ai/jobs/:id/stream via Server-Sent Events.
 * Returns the latest job snapshot; closes when status is terminal.
 */
export function useJobStream(jobId: string | undefined) {
  const [snapshot, setSnapshot] = useState<JobSnapshot | null>(null);

  useEffect(() => {
    if (!jobId) return;
    const es = new EventSource(`${API_BASE}/ai/jobs/${jobId}/stream`);
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        setSnapshot(data);
        if (
          data?.status === "SUCCEEDED" ||
          data?.status === "FAILED" ||
          data?.status === "CANCELLED"
        ) {
          es.close();
        }
      } catch {}
    };
    es.onerror = () => es.close();
    return () => es.close();
  }, [jobId]);

  return snapshot;
}
