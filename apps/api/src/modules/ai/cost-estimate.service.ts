import { Injectable } from "@nestjs/common";
import { PrismaService } from "@common/database/prisma.service";
import { COST_CATALOG, lookupCost, usdToInr } from "./cost-catalog";
import { AIRegistry } from "./ai-registry.service";

export interface EstimateRequest {
  providerKey: string;
  modelKey?: string;
  numImages?: number;
  durationSec?: number;
  textChars?: number;
  numVariants?: number;
}

export interface EstimateResult {
  providerKey: string;
  modelKey?: string;
  isConfigured: boolean;
  estUsd: number;
  estInr: string;
  breakdown: string[];
  cataloged: boolean;
}

@Injectable()
export class CostEstimateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIRegistry,
  ) {}

  estimate(req: EstimateRequest): EstimateResult {
    const provider = this.ai.get(req.providerKey);
    const cost = lookupCost(req.providerKey, req.modelKey);
    const variants = req.numVariants ?? 1;
    const breakdown: string[] = [];
    let total = 0;

    if (!cost) {
      return {
        providerKey: req.providerKey,
        modelKey: req.modelKey,
        isConfigured: provider.isConfigured(),
        estUsd: 0,
        estInr: "~",
        breakdown: [
          "No price in catalog — actual cost will appear in usage after generation",
        ],
        cataloged: false,
      };
    }

    if (cost.perImageUsd && req.numImages) {
      const n = req.numImages * variants;
      const sub = cost.perImageUsd * n;
      total += sub;
      breakdown.push(
        `${n} × $${cost.perImageUsd.toFixed(4)}/image = $${sub.toFixed(4)}`,
      );
    }
    if (cost.perCallUsd) {
      const sub = cost.perCallUsd * variants;
      total += sub;
      breakdown.push(
        `${variants} × $${cost.perCallUsd.toFixed(4)}/call = $${sub.toFixed(4)}`,
      );
    }
    if (cost.perSecUsd && req.durationSec) {
      const sub = cost.perSecUsd * req.durationSec * variants;
      total += sub;
      breakdown.push(
        `${req.durationSec}s × $${cost.perSecUsd.toFixed(4)}/sec × ${variants} = $${sub.toFixed(4)}`,
      );
    }
    if (cost.per1kInputUsd && req.textChars) {
      const k = (req.textChars / 1000) * variants;
      const sub = cost.per1kInputUsd * k;
      total += sub;
      breakdown.push(
        `${req.textChars} chars × $${cost.per1kInputUsd.toFixed(4)}/1k = $${sub.toFixed(4)}`,
      );
    }

    return {
      providerKey: req.providerKey,
      modelKey: req.modelKey,
      isConfigured: provider.isConfigured(),
      estUsd: total,
      estInr: usdToInr(total),
      breakdown,
      cataloged: true,
    };
  }

  /** Sum AIJob.costUsd for a project, optionally per-day. */
  async usageForProject(projectId: string) {
    const jobs = await this.prisma.aIJob.findMany({
      where: { projectId, costUsd: { not: null } },
      select: {
        kind: true,
        costUsd: true,
        providerId: true,
        createdAt: true,
        provider: { select: { key: true, displayName: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const totalUsd = jobs.reduce((acc, j) => acc + (j.costUsd ?? 0), 0);
    const byProvider: Record<
      string,
      { displayName: string; usd: number; calls: number }
    > = {};
    for (const j of jobs) {
      const k = j.provider?.key ?? "unknown";
      if (!byProvider[k])
        byProvider[k] = {
          displayName: j.provider?.displayName ?? k,
          usd: 0,
          calls: 0,
        };
      byProvider[k].usd += j.costUsd ?? 0;
      byProvider[k].calls += 1;
    }
    return {
      totalUsd,
      totalInr: usdToInr(totalUsd),
      byProvider: Object.entries(byProvider).map(([key, v]) => ({
        key,
        ...v,
        inr: usdToInr(v.usd),
      })),
      jobCount: jobs.length,
    };
  }

  /** The price catalog as a publicly-queryable map. */
  catalog() {
    return COST_CATALOG;
  }
}
