import { PrismaClient, UserRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const password = await bcrypt.hash("Test@1234", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@cinestudio.dev" },
    update: {},
    create: {
      email: "admin@cinestudio.dev",
      passwordHash: password,
      name: "Cine Studio Admin",
      role: UserRole.OWNER,
    },
  });

  const director = await prisma.user.upsert({
    where: { email: "director@cinestudio.dev" },
    update: {},
    create: {
      email: "director@cinestudio.dev",
      passwordHash: password,
      name: "Demo Director",
      role: UserRole.DIRECTOR,
    },
  });

  // Seed default AI provider rows for the catalog UI.
  const providers = [
    {
      key: "anthropic",
      displayName: "Anthropic Claude",
      capabilities: ["TEXT"] as any,
    },
    {
      key: "openai",
      displayName: "OpenAI",
      capabilities: ["TEXT", "IMAGE"] as any,
    },
    {
      key: "google",
      displayName: "Google (Gemini / Veo / Imagen)",
      capabilities: ["TEXT", "IMAGE", "TEXT_TO_VIDEO"] as any,
    },
    {
      key: "fal",
      displayName: "fal.ai",
      capabilities: [
        "IMAGE",
        "IMAGE_TO_IMAGE",
        "IMAGE_TO_VIDEO",
        "TEXT_TO_VIDEO",
      ] as any,
    },
    {
      key: "replicate",
      displayName: "Replicate",
      capabilities: ["IMAGE", "IMAGE_TO_VIDEO", "TEXT_TO_VIDEO"] as any,
    },
    {
      key: "runway",
      displayName: "Runway",
      capabilities: [
        "IMAGE_TO_VIDEO",
        "TEXT_TO_VIDEO",
        "VIDEO_TO_VIDEO",
      ] as any,
    },
    {
      key: "luma",
      displayName: "Luma AI",
      capabilities: ["IMAGE_TO_VIDEO", "TEXT_TO_VIDEO"] as any,
    },
    {
      key: "higgsfield",
      displayName: "Higgsfield",
      capabilities: ["IMAGE_TO_VIDEO"] as any,
    },
    {
      key: "kling",
      displayName: "Kling AI",
      capabilities: ["IMAGE_TO_VIDEO", "TEXT_TO_VIDEO"] as any,
    },
    {
      key: "pika",
      displayName: "Pika",
      capabilities: ["IMAGE_TO_VIDEO", "TEXT_TO_VIDEO"] as any,
    },
    {
      key: "stability",
      displayName: "Stability AI",
      capabilities: ["IMAGE"] as any,
    },
    {
      key: "ideogram",
      displayName: "Ideogram",
      capabilities: ["IMAGE"] as any,
    },
    {
      key: "bfl",
      displayName: "Black Forest Labs",
      capabilities: ["IMAGE"] as any,
    },
    {
      key: "leonardo",
      displayName: "Leonardo.Ai",
      capabilities: ["IMAGE"] as any,
    },
    {
      key: "minimax",
      displayName: "MiniMax (Hailuo)",
      capabilities: ["IMAGE_TO_VIDEO", "TEXT_TO_VIDEO"] as any,
    },
    {
      key: "heygen",
      displayName: "HeyGen",
      capabilities: ["IMAGE_TO_VIDEO"] as any,
    },
    {
      key: "synthesia",
      displayName: "Synthesia",
      capabilities: ["IMAGE_TO_VIDEO"] as any,
    },
    {
      key: "comfyui",
      displayName: "ComfyUI (local / self-hosted)",
      capabilities: ["IMAGE", "IMAGE_TO_IMAGE"] as any,
    },
  ];
  for (const p of providers) {
    await prisma.aIProvider.upsert({
      where: { key: p.key },
      create: p,
      update: { displayName: p.displayName, capabilities: p.capabilities },
    });
  }

  console.log("Seed complete:", {
    admin: admin.email,
    director: director.email,
    providers: providers.length,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
