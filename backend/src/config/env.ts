import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  mongoUri: process.env.MONGODB_URI ?? '',
  redisUrl: process.env.REDIS_URL ?? '',
  jwtSecret: process.env.JWT_SECRET ?? 'swaya-dev-secret-change-in-prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  s3Region: process.env.S3_REGION ?? 'auto',
  s3Endpoint: process.env.S3_ENDPOINT ?? '',
  s3Bucket: process.env.S3_BUCKET ?? 'swaya-media',
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
  s3PublicUrl: process.env.S3_PUBLIC_URL ?? 'https://cdn.swaya.local',
};
