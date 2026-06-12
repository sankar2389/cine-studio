import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from "@nestjs/common";
import { Response } from "express";

/**
 * Translates raw AI provider errors into clean 4xx responses with a hint about
 * which env var to set. Without this, "API key not configured" surfaces as a
 * generic 500 in the browser and the user has no idea what to do.
 *
 * Patterns matched:
 *   "Anthropic API key not configured"
 *   "FAL_KEY not set"
 *   "ELEVENLABS_API_KEY not set"
 *   "<PROVIDER>_API_KEY not set"
 */
@Catch(Error)
export class AIErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(AIErrorFilter.name);

  catch(exception: Error, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    // Let HttpExceptions through unchanged
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      res.status(status).json(exception.getResponse());
      return;
    }

    const msg = exception?.message || "";

    // AI key missing — return 400 with a clear hint
    const keyMissingMatch =
      msg.match(/^([A-Z_]+_KEY|FAL_KEY) not set$/) ||
      msg.match(/^(\w+) API key not configured$/i);
    if (keyMissingMatch) {
      const provider = keyMissingMatch[1];
      const envVar = provider.endsWith("_KEY")
        ? provider
        : `${provider.toUpperCase()}_API_KEY`;
      this.logger.warn(`AI key missing: ${envVar}`);
      res.status(400).json({
        statusCode: 400,
        code: "AI_PROVIDER_NOT_CONFIGURED",
        message: msg,
        hint: `Set ${envVar} in apps/api/.env (or project root .env) and restart the API.`,
        envVar,
      });
      return;
    }

    // Provider rate limit / 4xx errors — surface as 502 Bad Gateway
    if (msg.match(/^\w+ (submit|poll) 4\d\d:/i)) {
      this.logger.warn(`Upstream AI error: ${msg.slice(0, 200)}`);
      res.status(502).json({
        statusCode: 502,
        code: "AI_PROVIDER_ERROR",
        message: msg.slice(0, 500),
      });
      return;
    }

    // Anything else → 500 with the original message (better than NestJS default)
    this.logger.error(`Unhandled exception: ${msg}`, exception.stack);
    res.status(500).json({
      statusCode: 500,
      message: msg || "Internal server error",
    });
  }
}
