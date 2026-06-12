# 05 — BullMQ pipeline

How async generation works under the hood.

## Why a queue at all

Storyboard image generation takes 5–60 seconds. Video generation takes 30s–5min. If the HTTP request handler blocked on these, you'd:

- Tie up Node's event loop, making the API unresponsive
- Hit Nginx/Cloudflare/whatever-proxy timeouts (typically 60s default)
- Lose state on a 5xx or client disconnect mid-generation
- Make retries painful (you can't replay an HTTP POST cleanly)

So we **enqueue and return**, then let a worker process the slow part and persist progress to Postgres. The client polls (or subscribes via SSE) for terminal state.

## The queue

A single Redis-backed queue named **`ai-generation`** ([`queue.constants.ts`](../apps/api/src/modules/ai-worker/queue.constants.ts)).

Five job kinds:

| Kind                  | What it does                                                                    |
| --------------------- | ------------------------------------------------------------------------------- |
| `submit-storyboard`   | Call provider's `generateImage`, persist `externalJobId`, enqueue poll if async |
| `poll-storyboard`     | Call provider's `pollJob`, update DB, re-enqueue if still running               |
| `submit-video`        | Call provider's `generateVideo`, persist `externalJobId`, enqueue poll if async |
| `poll-video`          | Call provider's `pollJob`, update DB, re-enqueue if still running               |
| `stitch-scene-previs` | Download all SUCCEEDED clips for a scene, ffmpeg concat, upload MP4 to MinIO    |

All five jobs share **one queue**. BullMQ runs them through different `Processor` classes by matching `job.name`:

```ts
@Processor(AI_QUEUE, { concurrency: 4 })
export class StoryboardProcessor extends WorkerHost {
  async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case JOB_KINDS.SUBMIT_STORYBOARD:
        return this.handleSubmit(job);
      case JOB_KINDS.POLL_STORYBOARD:
        return this.handlePoll(job);
      default:
        return;
    }
  }
}
```

Three processors are registered, each with its own concurrency setting:

| Processor             | Concurrency | Why that number                                                                                         |
| --------------------- | ----------- | ------------------------------------------------------------------------------------------------------- |
| `StoryboardProcessor` | 4           | Image gen is mostly waiting on HTTP — 4 parallel fal.ai calls fits comfortably in a single Node process |
| `VideoProcessor`      | 2           | Video gen costs more and has stricter provider rate limits — go gentle                                  |
| `StitchProcessor`     | 1           | ffmpeg is CPU-bound, one at a time keeps the box responsive                                             |

## The flow

```
                ┌────────────────────────────────────────────┐
   Client       │  POST /projects/:pid/storyboards/generate  │
   ─────────►   │                                            │
                │  StoryboardService.generate()              │
                │  • Build prompt via PromptBuilder          │
                │  • prisma.aIJob.create(PENDING)            │
                │  • prisma.storyboard.create(PENDING)       │
                │  • aiJobs.enqueueSubmitStoryboard(...)     │
                │  • return 200 immediately                  │
                └─────────────────────┬──────────────────────┘
                                      │
                                      ▼ Redis (BullMQ)
                ┌────────────────────────────────────────────┐
                │  StoryboardProcessor.handleSubmit          │
                │  • Mark RUNNING                            │
                │  • provider.generateImage({prompt,…})      │
                │    returns { externalJobId, status }       │
                │  • Persist externalJobId                   │
                │                                            │
                │  status === SUCCEEDED ?                    │
                │  ┌──────────┐         ┌───────────────┐    │
                │  │ YES (sync│         │ NO (async)    │    │
                │  │  e.g.    │         │ e.g. fal,     │    │
                │  │  OpenAI) │         │ replicate     │    │
                │  └────┬─────┘         └──────┬────────┘    │
                │       ▼                       ▼            │
                │  Write imageUrl,        enqueue            │
                │  mark SUCCEEDED         poll-storyboard    │
                │  (done)                 (attempt=0)        │
                └─────────────────────────────┬──────────────┘
                                              │
                                              ▼ delay = pollDelayMs(attempt)
                ┌────────────────────────────────────────────┐
                │  StoryboardProcessor.handlePoll            │
                │  • Skip if terminal                        │
                │  • Skip if attempt >= MAX_POLL_ATTEMPTS    │
                │  • provider.pollJob(externalJobId)         │
                │  • SUCCEEDED → write imageUrl, mark done   │
                │  • FAILED → write errorMessage, mark done  │
                │  • else → enqueue poll-storyboard          │
                │              with attempt+1                │
                └────────────────────────────────────────────┘
```

## Backoff

Poll delay grows fast then plateaus. From [`queue.constants.ts`](../apps/api/src/modules/ai-worker/queue.constants.ts):

```ts
pollDelayMs(0) = 3000ms  (3s)
pollDelayMs(1) = 5000ms  (5s)
pollDelayMs(2) = 8000ms  (8s)
pollDelayMs(3) = 13000ms (13s)
pollDelayMs(4) = 21000ms (21s)
pollDelayMs(5+) = 30000ms (30s, capped)
```

`MAX_POLL_ATTEMPTS = 60` ≈ 25 minutes ceiling. After that the job is marked `FAILED` with `errorMessage = "Polling timed out after 60 attempts"`. Anything that takes longer than that is either broken or in a death spiral — fail explicit.

For producer-side retries (errors during the initial `submit-*` call), BullMQ does 3 attempts with `exponential` backoff at 2s base. After 3 failures the job is dead — check Bull Board (or `BullMQ.queue.getFailed()`) for diagnostics.

## Status tracking

### The `AIJob` row

Every generation creates an `AIJob` row that's the **single source of truth** for status. The `Storyboard` and `VideoClip` rows have their own `status` field for convenience (so the UI doesn't need to join), but the worker updates both.

Lifecycle:

```
PENDING ──(submit job picked up)──► RUNNING ──(provider sync OK)──► SUCCEEDED
                                          ──(async)──► RUNNING ──(poll)──► SUCCEEDED
                                                                 ──(poll)──► FAILED
```

### `GET /api/ai/jobs/:id`

Returns the current state of an `AIJob` plus the linked storyboard or videoClip. Snapshot-style — for one-shot reads.

### `GET /api/ai/jobs/:id/stream` (SSE)

Server-Sent Events stream. Polls Postgres every 1.5s and emits the current state until terminal. Auto-closes when status is `SUCCEEDED`/`FAILED`/`CANCELLED`. **Public endpoint** because `EventSource` can't carry custom auth headers cleanly — for production, add a signed query-string token.

Frontend usage:

```ts
import { useJobStream } from "@/hooks/use-job-stream";
const job = useJobStream(jobId);
// job?.status flips through PENDING → RUNNING → SUCCEEDED
// job?.storyboard?.imageUrl is populated when done
```

### React Query polling

The list endpoints don't have SSE — instead, React Query queries use `refetchInterval` while any item is `PENDING`/`RUNNING`:

```ts
useQuery({
  queryKey: ["shots", projectId],
  queryFn: () => shots.list(projectId),
  refetchInterval: (q) => {
    const list = (q.state.data as any[]) || [];
    const anyRunning = list.some((s) =>
      s.storyboards?.some(
        (b: any) => b.status === "PENDING" || b.status === "RUNNING",
      ),
    );
    return anyRunning ? 3000 : false;
  },
});
```

This is cheaper than an SSE stream per card and works fine for the visual feedback loop.

## Failure modes & recovery

| Failure                            | What happens                                                                                                                     | What to do                                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Provider returns 5xx during submit | BullMQ retries (3 attempts, exp backoff). After exhaustion, job is `failed` in BullMQ; the `AIJob` row stays in PENDING/RUNNING. | Add a "stuck jobs" sweep — see below                                                                    |
| Provider returns 4xx (bad request) | Submit throws, no retry helps. Worker should mark `AIJob` as `FAILED` with the response body.                                    | Currently propagates the error; should catch and mark — easy to add                                     |
| Poll returns 5xx transiently       | The processor catches and re-enqueues at `attempt+1`                                                                             | Already handled                                                                                         |
| Poll times out at 60 attempts      | Marked `FAILED` with timeout message                                                                                             | Working as intended                                                                                     |
| Worker process dies mid-job        | BullMQ marks job as stalled; default `stalledInterval` of 30s re-enqueues                                                        | Working as intended                                                                                     |
| Redis dies                         | All in-flight queue state lost; Postgres state preserved                                                                         | Add a startup hook that scans `AIJob WHERE status IN (PENDING, RUNNING)` and re-enqueues — not done yet |

### Stuck job sweep (recommended addition)

Add a `@Cron('*/5 * * * *')` (every 5 min) that finds `AIJob` rows with `status=PENDING` and `createdAt > 10 min ago` and either re-enqueues them or marks them `FAILED` with a "stuck" message. This handles Redis flushes and crashed workers.

Not wired today — `@nestjs/schedule` is in deps but no cron services exist yet.

## Enqueueing from your own code

Inject `AIJobService` and call one of the typed helpers:

```ts
import { AIJobService } from '@modules/ai-worker/ai-job.service';

constructor(private readonly jobs: AIJobService) {}

async kickOff(...) {
  await this.jobs.enqueueSubmitStoryboard({
    storyboardId: '...',
    prompt: '...',
    characterRefUrl: '...',
  });
}
```

The helpers set sensible defaults for `attempts`, `backoff`, and `removeOnComplete/Fail` (keeps last 200 of each in Redis for debugging).

## Adding a new job kind

If you need a new background job — say, "regenerate breakdown for a single scene":

1. Add the constant to `queue.constants.ts`:
   ```ts
   export const JOB_KINDS = {
     ...,
     REGENERATE_SCENE_BREAKDOWN: 'regenerate-scene-breakdown',
   } as const;
   ```
2. Add the DTO to `dto.ts`:
   ```ts
   export interface RegenerateSceneBreakdownJobData {
     sceneId: string;
     userId: string;
   }
   ```
3. Add an enqueue helper to `ai-job.service.ts`:
   ```ts
   enqueueRegenerateSceneBreakdown(data: RegenerateSceneBreakdownJobData) {
     return this.queue.add(JOB_KINDS.REGENERATE_SCENE_BREAKDOWN, data, { attempts: 2 });
   }
   ```
4. Either add to an existing processor or create a new one:
   ```ts
   @Injectable()
   @Processor(AI_QUEUE, { concurrency: 2 })
   export class BreakdownProcessor extends WorkerHost {
     async process(job: Job): Promise<unknown> {
       if (job.name === JOB_KINDS.REGENERATE_SCENE_BREAKDOWN) {
         return this.handle(job as Job<RegenerateSceneBreakdownJobData>);
       }
     }
     private async handle(job: Job<RegenerateSceneBreakdownJobData>) {
       /* … */
     }
   }
   ```
5. Register the new processor in `ai-worker.module.ts` providers list.

That's it — no queue wiring or Redis config needed.

## Lifting the worker to a separate process (prod)

In dev, the worker runs in the same Node process as the API. In prod you may want them split so:

- API HTTP throughput is unaffected by long ffmpeg runs
- You can scale workers horizontally (multiple worker pods) while keeping one API pod
- A worker crash doesn't take down the HTTP server

The split is a small change:

1. New `apps/worker/` directory mirroring `apps/api/` structure
2. New `main.ts` that bootstraps only `AppWorkerModule` — the worker version of `AppModule` that imports `DatabaseModule + ConfigModule + BullModule.forRoot(...) + AIModule + AIWorkerModule + MediaModule` but NOT the `RouterModule` or any HTTP controllers
3. `nx serve worker` target
4. In prod compose: separate container for worker, with the same `DATABASE_URL` + `REDIS_HOST` envs

Until then, the in-process worker is fine — and is what runs when you do `yarn start:api`.

## Bull Board (recommended optional add)

For visibility into the queue (active/waiting/failed jobs, latency, throughput), wire [Bull Board](https://github.com/felixmosh/bull-board) into the API:

```bash
yarn add @bull-board/express @bull-board/api
```

Then in `main.ts`:

```ts
import { ExpressAdapter } from '@bull-board/express';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { Queue } from 'bullmq';

const queue = new Queue('ai-generation', { connection: { host: ..., port: ... } });
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');
createBullBoard({ queues: [new BullMQAdapter(queue)], serverAdapter });
app.use('/admin/queues', serverAdapter.getRouter());
```

Then visit `/admin/queues` for live queue inspection. **Don't expose this publicly** — gate it behind an admin role.
