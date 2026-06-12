import { LucideIcon } from "lucide-react";

/**
 * Shared empty/placeholder block for pages that are scaffolded but have no
 * actionable content yet. Keeps the sidebar links from 404'ing while signaling
 * to the user that this stage isn't fully built.
 */
export function PagePlaceholder({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="border-dashed border rounded-lg p-12 text-center max-w-2xl">
      <Icon className="w-10 h-10 mx-auto text-muted-foreground/60 mb-3" />
      <div className="font-medium mb-1">{title}</div>
      <div className="text-sm text-muted-foreground mb-4">{description}</div>
      {action}
    </div>
  );
}
