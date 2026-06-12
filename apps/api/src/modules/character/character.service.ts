import { Injectable } from "@nestjs/common";
import { PrismaService } from "@common/database/prisma.service";

@Injectable()
export class CharacterService {
  constructor(private readonly prisma: PrismaService) {}

  listForProject(projectId: string) {
    return this.prisma.character.findMany({
      where: { projectId },
      orderBy: { name: "asc" },
    });
  }

  get(id: string) {
    return this.prisma.character.findUnique({ where: { id } });
  }

  update(
    id: string,
    data: {
      description?: string;
      age?: string;
      gender?: string;
      arc?: string;
      visualRefUrl?: string;
      visualPromptSeed?: string;
      castContactId?: string | null;
      visualIdentity?: any;
      voiceProvider?: string;
      voiceModelKey?: string;
      voiceId?: string;
    },
  ) {
    return this.prisma.character.update({ where: { id }, data });
  }

  /** Replace the whole CharacterBible JSON for a character. */
  updateBible(id: string, bible: any) {
    return this.prisma.character.update({
      where: { id },
      data: { visualIdentity: bible ?? null },
    });
  }
}
