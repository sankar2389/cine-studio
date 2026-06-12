import { NestFactory } from "@nestjs/core";
import { ValidationPipe, Logger } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import compression from "compression";
import { json, urlencoded } from "express";
import { AppModule } from "./app/app.module";
import { AIErrorFilter } from "./common/filters/ai-error.filter";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const logger = new Logger("Bootstrap");

  // Big body limit so the WYSIWYG editor can save full-feature screenplays
  // (Interstellar text is ~250 KB after parse; Express defaults to 100 KB).
  app.use(json({ limit: "20mb" }));
  app.use(urlencoded({ limit: "20mb", extended: true }));

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(compression());

  const corsOrigins = (
    process.env.CORS_ORIGIN || "http://localhost:3000,http://localhost:3001"
  )
    .split(",")
    .map((o) => o.trim());
  app.enableCors({ origin: corsOrigins, credentials: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useGlobalFilters(new AIErrorFilter());

  app.setGlobalPrefix("api", { exclude: ["health"] });

  const config = new DocumentBuilder()
    .setTitle("Cine Studio API")
    .setDescription("AI-native film & video pre-production platform")
    .setVersion("0.1.0")
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api/docs", app, document);

  const port = process.env.APP_PORT || 4000;
  await app.listen(port);
  logger.log(`Cine Studio API on http://localhost:${port}`);
  logger.log(`Swagger docs at http://localhost:${port}/api/docs`);
}

bootstrap();
