import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Client as MinioClient } from "minio";
import { randomBytes } from "crypto";
import { MediaKind } from "@prisma/client";
import { PrismaService } from "@common/database/prisma.service";

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  private client!: MinioClient;
  private bucket!: string;
  private publicBase!: string;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const endpoint =
      this.config.get<string>("storage.endpoint") || "http://localhost:9000";
    const url = new URL(endpoint);
    this.client = new MinioClient({
      endPoint: url.hostname,
      port: parseInt(
        url.port || (url.protocol === "https:" ? "443" : "80"),
        10,
      ),
      useSSL: url.protocol === "https:",
      accessKey: this.config.get<string>("storage.accessKey") as string,
      secretKey: this.config.get<string>("storage.secretKey") as string,
    });
    this.bucket = this.config.get<string>("storage.bucket") as string;
    this.publicBase = `${endpoint}/${this.bucket}`;
    this.ensureBucket().catch((e) =>
      this.logger.warn(`bucket ensure failed: ${e.message}`),
    );
  }

  private async ensureBucket() {
    const exists = await this.client
      .bucketExists(this.bucket)
      .catch(() => false);
    if (!exists) {
      await this.client.makeBucket(this.bucket, "us-east-1");
      const policy = {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: { AWS: ["*"] },
            Action: ["s3:GetObject"],
            Resource: [`arn:aws:s3:::${this.bucket}/*`],
          },
        ],
      };
      await this.client
        .setBucketPolicy(this.bucket, JSON.stringify(policy))
        .catch(() => null);
    }
  }

  async upload(args: {
    uploaderId: string;
    projectId?: string;
    kind?: MediaKind;
    filename: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    const key = `${args.projectId ?? "shared"}/${args.kind ?? "IMAGE"}/${Date.now()}-${randomBytes(4).toString("hex")}-${args.filename}`;
    await this.client.putObject(
      this.bucket,
      key,
      args.buffer,
      args.buffer.length,
      { "Content-Type": args.mimeType },
    );
    const url = `${this.publicBase}/${key}`;
    return this.prisma.mediaAsset.create({
      data: {
        uploaderId: args.uploaderId,
        projectId: args.projectId,
        kind: args.kind ?? MediaKind.IMAGE,
        filename: args.filename,
        mimeType: args.mimeType,
        byteSize: args.buffer.length,
        s3Key: key,
        url,
      },
    });
  }

  list(projectId?: string, kind?: MediaKind) {
    return this.prisma.mediaAsset.findMany({
      where: { ...(projectId ? { projectId } : {}), ...(kind ? { kind } : {}) },
      orderBy: { createdAt: "desc" },
    });
  }
}
