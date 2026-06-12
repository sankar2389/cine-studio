import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ThrottlerModule } from "@nestjs/throttler";
import { ScheduleModule } from "@nestjs/schedule";
import { BullModule } from "@nestjs/bullmq";
import { DatabaseModule } from "@common/database/database.module";
import { RouterModule } from "@router/router.module";
import appConfig from "@config/app.config";
import authConfig from "@config/auth.config";
import databaseConfig from "@config/database.config";
import redisConfig from "@config/redis.config";
import storageConfig from "@config/storage.config";
import aiConfig from "@config/ai.config";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [
        appConfig,
        authConfig,
        databaseConfig,
        redisConfig,
        storageConfig,
        aiConfig,
      ],
      envFilePath: [".env"],
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    ScheduleModule.forRoot(),
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST || "localhost",
        port: parseInt(process.env.REDIS_PORT || "6379", 10),
      },
    }),
    DatabaseModule,
    RouterModule,
  ],
})
export class AppModule {}
