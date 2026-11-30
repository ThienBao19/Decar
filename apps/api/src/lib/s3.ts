import {
  DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, HeadObjectCommand, PutObjectCommand, S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl as awsGetSignedUrl } from '@aws-sdk/s3-request-presigner'

export const SIGNED_URL_TTL = 900 // 15 minutes
export const UPLOAD_URL_TTL = 600 // 10 minutes to start the upload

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

/**
 * Presigned PUT for a browser upload. Content type and length are part of the signature,
 * so the browser can only send a file of the type and size it declared.
 */
export async function createUploadUrl(storageKey: string, contentType: string, contentLength: number): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: process.env.S3_BUCKET!,
    Key: storageKey,
    ContentType: contentType,
    ContentLength: contentLength,
  })
  return awsGetSignedUrl(getS3Client(), command, { expiresIn: UPLOAD_URL_TTL })
}

/** Size and type of a stored object, or null when it doesn't exist. */
export async function statObject(storageKey: string): Promise<{ size: number; contentType: string | null } | null> {
  try {
    const head = await getS3Client().send(new HeadObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: storageKey }))
    return { size: head.ContentLength ?? 0, contentType: head.ContentType ?? null }
  } catch (err) {
    const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
    if (status === 404) return null
    throw err
  }
}

export async function deleteObject(storageKey: string): Promise<void> {
  await getS3Client().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: storageKey }))
}
