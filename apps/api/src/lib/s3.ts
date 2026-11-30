import { GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl as awsGetSignedUrl } from '@aws-sdk/s3-request-presigner'

export const SIGNED_URL_TTL = 900 // 15 minutes

let _client: S3Client | null = null

export function getS3Client(): S3Client {
  if (_client) return _client

  const config = {
    region: process.env.AWS_REGION ?? 'us-east-1',
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
  }

  // Any S3-compatible store: Supabase Storage, Cloudflare R2, Backblaze B2. Path-style
  // addressing (endpoint/bucket/key) works on all of them; Supabase requires it
  const endpoint = process.env.S3_ENDPOINT ?? process.env.CLOUDFLARE_R2_ENDPOINT
  _client = endpoint ? new S3Client({ ...config, endpoint, forcePathStyle: true }) : new S3Client(config)

  return _client
}

export function isStorageConfigured(): boolean {
  return Boolean(process.env.S3_BUCKET && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY)
}

/** Whether the bucket is reachable with the configured credentials. */
export async function checkStorage(): Promise<boolean> {
  if (!isStorageConfigured()) return false
  try {
    await getS3Client().send(new HeadBucketCommand({ Bucket: process.env.S3_BUCKET! }))
    return true
  } catch {
    return false
  }
}

/** Generate a presigned GET URL for a private S3/R2 object. */
export async function getPresignedUrl(storageKey: string, ttl = SIGNED_URL_TTL): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: process.env.S3_BUCKET!,
    Key: storageKey,
  })
  return awsGetSignedUrl(getS3Client(), command, { expiresIn: ttl })
}

/** Upload a media file to S3/R2. Keys follow: vehicles/{vehicleId}/{type}/{filename} */
export async function uploadMedia(
  storageKey: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  const command = new PutObjectCommand({
    Bucket: process.env.S3_BUCKET!,
    Key: storageKey,
    Body: body,
    ContentType: contentType,
  })
  await getS3Client().send(command)
}

/** Canonical storage key for a vehicle media file. */
export function buildStorageKey(vehicleId: string, mediaType: string, filename: string): string {
  return `vehicles/${vehicleId}/${mediaType.toLowerCase()}/${filename}`
}
