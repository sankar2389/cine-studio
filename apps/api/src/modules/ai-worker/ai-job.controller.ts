import {
  Controller,
  Get,
  MessageEvent,
  NotFoundException,
  Param,
  Query,
  Sse,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { GenerationStatus } from "@prisma/client";
import { interval, map, Observable, switchMap, takeWhile } from "rxjs";
import { PrismaService } from "@common/database/prisma.service";
import { Public } from "@common/decorators/public.decorator";

@ApiBearerAuth()
@ApiTags("ai-jobs")
@Controller("ai/jobs")
export class AIJobController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(":id")
  async status(@Param("id") id: string) {
    const job = await this.prisma.aIJob.findUnique({
      where: { id },
      include: {
        storyboard: true,
        videoClip: true,
        provider: { select: { key: true, displayName: true } },
      },
    });
    if (!job) throw new NotFoundException();
    return job;
  }

  @Get()
  list(@Query("projectId") projectId: string, @Query("kind") kind?: string) {
    return this.prisma.aIJob.findMany({
      where: { projectId, ...(kind ? { kind: kind as any } : {}) },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { provider: { select: { key: true, displayName: true } } },
    });
  }

  /**
   * Server-Sent Events stream of a single job's status — polls DB every 1.5s
   * and emits until status is terminal.
   * Public so the UI can connect without juggling Authorization headers in EventSource.
   */
  @Public()
  @Sse(":id/stream")
  stream(@Param("id") id: string): Observable<MessageEvent> {
    return interval(1500).pipe(
      switchMap(() =>
        this.prisma.aIJob.findUnique({
          where: { id },
          include: { storyboard: true, videoClip: true },
        }),
      ),
      takeWhile(
        (j) =>
          !!j &&
          j.status !== GenerationStatus.SUCCEEDED &&
          j.status !== GenerationStatus.FAILED &&
          j.status !== GenerationStatus.CANCELLED,
        true,
      ),
      map((j) => ({ data: j }) as MessageEvent),
    );
  }
}
