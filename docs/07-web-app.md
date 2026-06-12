# 07 — Web app

Next.js 16 PWA serving the production UI. Lives in [`apps/web/`](../apps/web).

## Routing layout

App Router with two route groups:

```
app/
  layout.tsx              Global shell — sets <html>, providers, dark theme
  globals.css             Tailwind v4 + tw-animate-css + custom CSS variables
  (auth)/
    login/page.tsx        Public — JWT login form
    register/page.tsx     Public — register form
  (app)/
    layout.tsx            Adds <Sidebar /> + main pane
    page.tsx              "/" — welcome / 5-stage workflow card
    tasks/page.tsx        Cross-project task list
    settings/page.tsx     AI provider status dashboard
    projects/
      page.tsx            List of user's projects
      new/page.tsx        Create project form
      [slug]/
        page.tsx          Project dashboard — 5-stage cards w/ counts
        write/
          screenplays/page.tsx
          docs/page.tsx               (placeholder)
        breakdown/
          page.tsx                    Characters + elements
          stripboards/page.tsx        (placeholder)
          reports/page.tsx            (placeholder)
          sides/page.tsx              (placeholder)
          elements/page.tsx           (placeholder)
        visualize/
          shots/page.tsx              Shot list generation
          storyboards/page.tsx        Image gen + ref upload
          videos/page.tsx             Video gen + Higgsfield presets + scene stitch
          lookbooks/page.tsx          (placeholder)
        plan/
          contacts/page.tsx           (placeholder)
          tasks/page.tsx              (placeholder)
          calendar/page.tsx           (placeholder)
          media/page.tsx              (placeholder)
        shoot/
          callsheets/page.tsx         (placeholder)
          locations/page.tsx          (placeholder)
```

Placeholder pages haven't been generated yet — sidebar links point to routes that 404 today. They land as you flesh out each module. The active pages exercise the full data path API → DB → web; the placeholders are intentional white space.

## The sidebar

[`apps/web/components/sidebar.tsx`](../apps/web/components/sidebar.tsx) is the only navigation surface. It has two modes:

1. **Workspace mode** (outside a project) — shows Home, Projects, Tasks, Settings.
2. **Project mode** (inside `/projects/:slug/...`) — appends 5 stage groups (Write / Breakdown / Visualize / Plan / Shoot) with their child links.

The mode is detected by checking if `useParams().slug` is set AND the current pathname includes `/projects/:slug`. Each stage section has a coloured label (`text-rose-400` for Write, `text-amber-400` for Breakdown, etc.) so the user keeps visual orientation as the sidebar grows.

## State management

### Server state — TanStack Query

[`apps/web/providers/providers.tsx`](../apps/web/providers/providers.tsx) wraps the app in `QueryClientProvider`. Default settings: `refetchOnWindowFocus: false`, `staleTime: 30_000`.

Per-page queries use the typed helpers in [`lib/api.ts`](../apps/web/lib/api.ts):

```ts
const { data: shotList } = useQuery({
  queryKey: ["shots", project?.id],
  queryFn: () => shots.list(project.id),
  enabled: !!project?.id,
  refetchInterval: (q) => {
    const list = (q.state.data as any[]) || [];
    const anyRunning = list.some((s) =>
      s.storyboards?.some(
        (b) => b.status === "PENDING" || b.status === "RUNNING",
      ),
    );
    return anyRunning ? 3000 : false;
  },
});
```

`refetchInterval` returning a function lets us **poll only when something is in flight** — the moment all jobs are terminal, polling stops.

### Mutations

```ts
const gen = useMutation({
  mutationFn: (shotId) => storyboards.generate(project.id, { shotId, providerKey, ... }),
  onSuccess: () => {
    toast.success('Storyboard queued');
    qc.invalidateQueries({ queryKey: ['shots', project?.id] });
  },
  onError: (e) => toast.error(e.message),
});
```

Always invalidate the query that displays the resulting state — this triggers the refetch loop that picks up status transitions.

### Auth state — localStorage

Three keys (constants in `@cine-studio/shared-auth`):

| Key               | Value                                            |
| ----------------- | ------------------------------------------------ |
| `cs.accessToken`  | JWT, attached to every API call by `lib/api.ts`  |
| `cs.refreshToken` | Raw refresh token for `/auth/refresh`            |
| `cs.user`         | Cached user object (`{ id, email, name, role }`) |

No React Context for auth — the components that need user info read `localStorage` directly. For SSR-safe access, guard with `typeof window === 'undefined'`. Refresh-on-401 isn't wired yet — the API client just throws and pages show an error.

## Components

### Existing UI components

| Component                                                           | Purpose                                                                                                   |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [`<Sidebar />`](../apps/web/components/sidebar.tsx)                 | The whole sidebar with workspace + stage modes                                                            |
| [`<FileUpload />`](../apps/web/components/file-upload.tsx)          | Drop-zone for images. Uploads via `POST /api/media/upload`, returns the URL to its parent via `onChange`. |
| [`<JobStatusBadge />`](../apps/web/components/job-status-badge.tsx) | Small pill showing PENDING/RUNNING/SUCCEEDED/FAILED with appropriate colour                               |

Most other UI (cards, forms, dropdowns) is inline in pages — they're small enough that extracting wouldn't reduce duplication meaningfully.

### Hooks

| Hook                                                         | Purpose                                                                                                        |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| [`useJobStream(jobId)`](../apps/web/hooks/use-job-stream.ts) | EventSource subscription to `/api/ai/jobs/:id/stream`. Returns the latest snapshot. Closes on terminal status. |

### Shadcn components

The `@radix-ui/*` primitives are installed (Alert Dialog, Avatar, Dialog, Dropdown Menu, Label, Popover, Progress, Scroll Area, Select, Separator, Slider, Slot, Switch, Tabs, Toast, Tooltip) — but Shadcn-style wrappers aren't generated yet. When you need a typed `<Select>` or `<Dialog>`, copy the canonical Shadcn implementation into `apps/web/components/ui/` and import. We've left this out to keep the scaffold small.

## Styling

Tailwind v4 (the new CSS-first version, no `tailwind.config.ts`). Configuration is in [`apps/web/app/globals.css`](../apps/web/app/globals.css):

```css
@import 'tailwindcss';
@import 'tw-animate-css';

@custom-variant dark (&:where(.dark, .dark *));

:root { --background: oklch(0.99 0 0); ... }
.dark  { --background: oklch(0.13 0 0); ... }

@theme inline {
  --color-background: var(--background);
  ...
}
```

`oklch()` is used for every colour — perceptually uniform, better for blending and accessible contrast than HSL.

Dark theme is the default (`<ThemeProvider defaultTheme="dark">` in `providers.tsx`).

## PWA

[`next-pwa`](https://github.com/shadowwalker/next-pwa) wraps the Next.js build. Configuration is in [`apps/web/next.config.js`](../apps/web/next.config.js):

- `dest: 'public'` — service worker emitted to `public/sw.js`
- `disable: NODE_ENV === 'development'` — no SW in dev (avoids cache headaches)
- `register: true` + `skipWaiting: true` — auto-claim on update

Manifest at [`apps/web/public/manifest.json`](../apps/web/public/manifest.json). Add icons at `public/icons/icon-192.png` and `public/icons/icon-512.png` to make the PWA installable.

## Forms

Most forms are plain `<form>` with controlled `useState`. For non-trivial forms (the project create form, the storyboard generator), this is fine — no validation library overhead.

`react-hook-form` + `@hookform/resolvers` + `zod` are in deps for when you start building heavier forms (location editor, contact form, screenplay metadata editor).

## Toast notifications

`sonner` is used everywhere — `<Toaster richColors theme="dark" position="bottom-right" />` in the providers. Usage:

```ts
import { toast } from "sonner";
toast.success("Storyboard queued");
toast.error(e.message);
```

## Talking to the API

[`lib/api.ts`](../apps/web/lib/api.ts) exports a typed `api()` helper and per-resource modules:

```ts
import {
  projects,
  screenplays,
  shots,
  storyboards,
  videos,
  breakdown,
  aiProviders,
  aiJobs,
  callsheets,
} from "@/lib/api";

const list = await projects.list();
const newProject = await projects.create({
  title: "My Film",
  type: "SHORT_FILM",
});
```

Convention: each module mirrors a controller's surface — `list / get / create / update / remove` where applicable.

## Building & deploying

```bash
yarn build:web                              # Next.js production build → dist/apps/web
NEXT_PUBLIC_API_URL=https://api.example.com yarn build:web
```

Outputs static + serverless artifacts under `dist/apps/web/.next`. Deploy via:

- **Vercel**: point at `apps/web/` as the project root in monorepo settings.
- **Self-host**: `next start` against `dist/apps/web/.next` behind nginx.
- **Electron**: see [08-desktop-app.md](./08-desktop-app.md) for how the same build is wrapped.

## Known sharp edges

- **No 401 → refresh flow** — when the access token expires, requests just fail. Add a fetch interceptor that catches 401, hits `/auth/refresh` with the refresh token, retries the original request.
- **No global error boundary** — uncaught render errors will show the Next.js default error page. Add `app/error.tsx` for a styled fallback.
- **No SSR** — every page is `'use client'`. That's fine for an authenticated SPA but loses out on initial-paint performance for the public-facing landing. Add server components for `/login` and `/register` if marketing matters.
- **`@/*` path alias** — the `tsconfig.json` has it but most files use relative imports (`../../../../lib/api`). Either convention is fine; pick one and stick to it.
