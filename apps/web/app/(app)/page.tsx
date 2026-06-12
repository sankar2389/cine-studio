import Link from "next/link";
import { Sparkles, FolderKanban, PenLine, Camera, Film } from "lucide-react";

export default function HomePage() {
  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-center gap-3 mb-2">
        <Sparkles className="w-6 h-6 text-primary" />
        <h1 className="text-3xl font-semibold tracking-tight">
          Welcome to Cine Studio
        </h1>
      </div>
      <p className="text-muted-foreground mb-8">
        Write a screenplay → AI breaks it down → AI generates a shot list,
        storyboards, and motion previews.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          href="/projects"
          icon={FolderKanban}
          title="Your Projects"
          desc="Open or create a production"
        />
        <Card
          href="/projects/new"
          icon={PenLine}
          title="New Screenplay"
          desc="Upload a script or write fresh"
        />
        <Card
          href="/projects"
          icon={Camera}
          title="Storyboards"
          desc="Generate boards from any shot"
        />
        <Card
          href="/projects"
          icon={Film}
          title="AI Video"
          desc="Image-to-video previs per shot"
        />
      </div>

      <div className="mt-10 border rounded-lg p-6 bg-card">
        <h2 className="text-lg font-semibold mb-2">5-stage workflow</h2>
        <ol className="grid grid-cols-1 md:grid-cols-5 gap-2 text-sm">
          {["Write", "Breakdown", "Visualize", "Plan", "Shoot"].map((s, i) => (
            <li key={s} className="border rounded-md p-3 bg-background">
              <div className="text-[11px] text-muted-foreground">
                Stage {i + 1}
              </div>
              <div className="font-medium">{s}</div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Card({ href, icon: Icon, title, desc }: any) {
  return (
    <Link
      href={href}
      className="border rounded-lg p-4 bg-card hover:bg-accent/30 transition-colors"
    >
      <Icon className="w-5 h-5 text-primary mb-3" />
      <div className="font-medium">{title}</div>
      <div className="text-xs text-muted-foreground">{desc}</div>
    </Link>
  );
}
