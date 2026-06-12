import { registerAs } from "@nestjs/config";

export default registerAs("storage", () => ({
  endpoint: process.env.S3_ENDPOINT || "http://localhost:9000",
  region: process.env.S3_REGION || "us-east-1",
  accessKey: process.env.S3_ACCESS_KEY || "cinestudio",
  secretKey: process.env.S3_SECRET_KEY || "cinestudio",
  bucket: process.env.S3_BUCKET || "cine-studio",
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
}));
