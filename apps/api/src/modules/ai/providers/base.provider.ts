import { Logger } from "@nestjs/common";
import { AICapability } from "@prisma/client";
import {
  IAIProvider,
  ImageGenRequest,
  JobPollResult,
  JobSubmitResult,
  ProviderModel,
  TextGenRequest,
  TextGenResult,
  VideoGenRequest,
} from "../types";

export abstract class BaseProvider implements IAIProvider {
  protected readonly logger: Logger;

  constructor(
    public readonly key: string,
    public readonly displayName: string,
  ) {
    this.logger = new Logger(`AI:${key}`);
  }

  abstract readonly capabilities: AICapability[];
  abstract isConfigured(): boolean;
  abstract listModels(): ProviderModel[];

  generateText?(req: TextGenRequest): Promise<TextGenResult>;
  generateImage?(req: ImageGenRequest): Promise<JobSubmitResult>;
  generateVideo?(req: VideoGenRequest): Promise<JobSubmitResult>;
  pollJob?(externalJobId: string): Promise<JobPollResult>;

  protected notImplemented(method: string): never {
    throw new Error(`Provider ${this.key} does not implement ${method}`);
  }
}
