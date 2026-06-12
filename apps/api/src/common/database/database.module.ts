import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { ResolveProjectIdPipe } from "../pipes/resolve-project-id.pipe";

@Global()
@Module({
  providers: [PrismaService, ResolveProjectIdPipe],
  exports: [PrismaService, ResolveProjectIdPipe],
})
export class DatabaseModule {}
