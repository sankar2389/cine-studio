import { cn } from "../lib/utils";

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-muted text-muted-foreground border",
  RUNNING:
    "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30",
  SUCCEEDED:
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30",
  FAILED:
    "bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30",
  CANCELLED: "bg-muted text-muted-foreground border",
};

export function JobStatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "text-[10px] px-1.5 py-0.5 rounded uppercase tracking-wider",
        STATUS_STYLES[status] || STATUS_STYLES.PENDING,
        className,
      )}
    >
      {status}
    </span>
  );
}
