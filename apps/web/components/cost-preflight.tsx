"use client";

import { useQuery } from "@tanstack/react-query";
import { cost as costApi } from "../lib/api";
import { Coins, AlertCircle } from "lucide-react";

interface Props {
  providerKey: string;
  modelKey?: string;
  numImages?: number;
  durationSec?: number;
  textChars?: number;
  numVariants?: number;
  label?: string;
}

/**
 * Shows the estimated cost of the about-to-run generation. Hits /ai/cost/estimate
 * which is fast and stateless. Hides itself if all inputs are zero.
 */
export function CostPreflight({
  providerKey,
  modelKey,
  numImages,
  durationSec,
  textChars,
  numVariants,
  label = "Estimated cost",
}: Props) {
  const enabled =
    !!providerKey && !!modelKey && (numImages || durationSec || textChars);
  const { data } = useQuery({
    queryKey: [
      "cost-estimate",
      providerKey,
      modelKey,
      numImages,
      durationSec,
      textChars,
      numVariants,
    ],
    queryFn: () =>
      costApi.estimate({
        providerKey,
        modelKey,
        numImages,
        durationSec,
        textChars,
        numVariants,
      }),
    enabled: !!enabled,
    staleTime: 60_000,
  });
  if (!enabled) return null;
  if (!data) return null;

  const display = data.cataloged ? data.estInr : "~";
  const isExpensive = data.estUsd > 2;

  return (
    <div
      className={`inline-flex items-center gap-2 text-xs px-2 py-1 rounded-md border ${isExpensive ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300" : "bg-muted text-muted-foreground"}`}
    >
      {isExpensive ? (
        <AlertCircle className="w-3 h-3" />
      ) : (
        <Coins className="w-3 h-3" />
      )}
      <span>
        {label}: <strong className="font-medium">{display}</strong>
      </span>
      {!data.cataloged && (
        <span className="opacity-60">(no catalog price)</span>
      )}
    </div>
  );
}
