"use client";

import Link from "next/link";
import { usePathname, useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Home,
  FolderKanban,
  CheckSquare,
  Settings,
  PenLine,
  FileText,
  Layers,
  Rows3,
  FileBarChart,
  ScrollText,
  Boxes,
  Camera,
  BookImage,
  Image as ImageIcon,
  Film,
  Music,
  Calendar,
  Users,
  Folder,
  ClipboardList,
  MapPin,
  Download,
  Sparkles,
  ArrowRight,
  Circle,
  CircleDot,
  CircleCheck,
} from "lucide-react";
import { cn } from "../lib/utils";
import { api, projectState } from "../lib/api";
import { ThemePicker } from "./theme-picker";

const sections = [
  {
    title: "Workspace",
    items: [
      { label: "Home", href: "/", icon: Home },
      { label: "Projects", href: "/projects", icon: FolderKanban },
      { label: "Tasks", href: "/tasks", icon: CheckSquare },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

const stageSections = (slug: string) => [
  {
    title: "Write",
    color: "text-rose-700 dark:text-rose-400",
    items: [
      {
        label: "Screenplays",
        href: `/projects/${slug}/write/screenplays`,
        icon: PenLine,
      },
      { label: "Docs", href: `/projects/${slug}/write/docs`, icon: FileText },
    ],
  },
  {
    title: "Breakdown",
    color: "text-amber-700 dark:text-amber-400",
    items: [
      {
        label: "Script Breakdowns",
        href: `/projects/${slug}/breakdown`,
        icon: Layers,
      },
      {
        label: "Stripboards",
        href: `/projects/${slug}/breakdown/stripboards`,
        icon: Rows3,
      },
      {
        label: "Reports",
        href: `/projects/${slug}/breakdown/reports`,
        icon: FileBarChart,
      },
      {
        label: "Sides",
        href: `/projects/${slug}/breakdown/sides`,
        icon: ScrollText,
      },
      {
        label: "Elements",
        href: `/projects/${slug}/breakdown/elements`,
        icon: Boxes,
      },
    ],
  },
  {
    title: "Visualize",
    color: "text-violet-700 dark:text-violet-400",
    items: [
      {
        label: "Shot Lists",
        href: `/projects/${slug}/visualize/shots`,
        icon: Camera,
      },
      {
        label: "Storyboards",
        href: `/projects/${slug}/visualize/storyboards`,
        icon: BookImage,
      },
      {
        label: "Lookbooks",
        href: `/projects/${slug}/visualize/lookbooks`,
        icon: ImageIcon,
      },
      {
        label: "AI Videos",
        href: `/projects/${slug}/visualize/videos`,
        icon: Film,
      },
      {
        label: "Audio",
        href: `/projects/${slug}/visualize/audio`,
        icon: Music,
      },
      {
        label: "Workspace ⌥",
        href: `/projects/${slug}/workspace`,
        icon: Sparkles,
      },
    ],
  },
  {
    title: "Plan",
    color: "text-emerald-700 dark:text-emerald-400",
    items: [
      {
        label: "Contacts",
        href: `/projects/${slug}/plan/contacts`,
        icon: Users,
      },
      {
        label: "Tasks",
        href: `/projects/${slug}/plan/tasks`,
        icon: CheckSquare,
      },
      {
        label: "Calendars",
        href: `/projects/${slug}/plan/calendar`,
        icon: Calendar,
      },
      {
        label: "Media Library",
        href: `/projects/${slug}/plan/media`,
        icon: Folder,
      },
    ],
  },
  {
    title: "Shoot",
    color: "text-sky-700 dark:text-sky-400",
    items: [
      {
        label: "Call Sheets",
        href: `/projects/${slug}/shoot/callsheets`,
        icon: ClipboardList,
      },
      {
        label: "Locations",
        href: `/projects/${slug}/shoot/locations`,
        icon: MapPin,
      },
      {
        label: "Export (NLE)",
        href: `/projects/${slug}/shoot/export`,
        icon: Download,
      },
    ],
  },
];

function WorkflowState({ slug }: { slug: string }) {
  const { data: project } = useQuery({
    queryKey: ["project", slug],
    queryFn: () => api<any>(`/projects/${slug}`),
    enabled: !!slug,
  });
  const { data: state } = useQuery({
    queryKey: ["project-state", project?.id],
    queryFn: () => projectState.get(project.id),
    enabled: !!project?.id,
    refetchInterval: 8000,
  });
  if (!state) return null;

  return (
    <div className="border-t border-b py-3 px-3 bg-accent/20">
      <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">
        Workflow
      </div>
      <div className="font-medium text-sm">{state.phaseLabel}</div>
      <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
        {state.nextActionLabel}
      </div>
      <Link
        href={state.nextActionHref}
        className="inline-flex items-center gap-1 text-xs text-primary mt-1.5 hover:underline"
      >
        Continue <ArrowRight className="w-3 h-3" />
      </Link>
      <div className="mt-2 space-y-1">
        {state.gates.map((g: any) => {
          const Icon =
            g.status === "CLOSED"
              ? CircleCheck
              : g.status === "PARTIAL"
                ? CircleDot
                : Circle;
          const color =
            g.status === "CLOSED"
              ? "text-emerald-700 dark:text-emerald-400"
              : g.status === "PARTIAL"
                ? "text-amber-700 dark:text-amber-400"
                : "text-muted-foreground";
          return (
            <div
              key={g.key}
              className={cn("flex items-center gap-1.5 text-[11px]", color)}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{g.label}</span>
              <span className="ml-auto text-[10px] opacity-70">
                {g.current}/{g.required}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const params = useParams();
  const slug = (params?.slug as string) || "";
  const showStages = !!slug && pathname?.includes(`/projects/${slug}`);
  const all = showStages ? [...sections, ...stageSections(slug)] : sections;

  return (
    <aside className="w-64 shrink-0 h-screen sticky top-0 border-r bg-card flex flex-col">
      <div className="px-4 py-5 border-b">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-primary-foreground" />
          </div>
          <div className="leading-tight">
            <div className="font-semibold">Cine Studio</div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">
              AI Pre-production
            </div>
          </div>
        </Link>
      </div>

      {showStages && <WorkflowState slug={slug} />}

      <nav className="flex-1 overflow-y-auto p-3 space-y-5">
        {all.map((s: any) => (
          <div key={s.title}>
            <div
              className={cn(
                "px-2 text-[10px] font-semibold uppercase tracking-wider mb-2",
                s.color || "text-muted-foreground",
              )}
            >
              {s.title}
            </div>
            <ul className="space-y-0.5">
              {s.items.map((item: any) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        "flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors",
                        active
                          ? "bg-accent text-accent-foreground font-medium"
                          : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t space-y-2">
        <ThemePicker />
        <div className="text-[11px] text-muted-foreground">
          <div>Powered by Cine Studio</div>
          <div className="opacity-60">v0.2.0 · Tier 2</div>
        </div>
      </div>
    </aside>
  );
}
