import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const send = vi.fn()
const S3Client = vi.fn(() => ({ send }))
vi.mock('@aws-sdk/client-s3', () => ({
  S3Client,
  GetObjectCommand: vi.fn(),
  PutObjectCommand: vi.fn(),
  HeadBucketCommand: vi.fn((input: unknown) => ({ input })),
}))

const originalEnv = { ...process.env }
const configure = (extra: Record<string, string> = {}) => {
  Object.assign(process.env, { S3_BUCKET: 'decar-media', AWS_ACCESS_KEY_ID: 'id', AWS_SECRET_ACCESS_KEY: 'secret', ...extra })
}
// The client is cached per module, so each test gets a fresh copy
const load = async () => {
  vi.resetModules()
  return import('./s3.js')
}

describe('getS3Client', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => { process.env = { ...originalEnv } })

  it('uses S3_ENDPOINT with path-style addressing', async () => {
    configure({ S3_ENDPOINT: 'https://ref.storage.supabase.co/storage/v1/s3', AWS_REGION: 'ap-southeast-1' })
    ;(await load()).getS3Client()
    expect(S3Client).toHaveBeenCalledWith(expect.objectContaining({
      endpoint: 'https://ref.storage.supabase.co/storage/v1/s3', forcePathStyle: true, region: 'ap-southeast-1',
    }))
  })

  it('still accepts the older CLOUDFLARE_R2_ENDPOINT name', async () => {
    configure({ CLOUDFLARE_R2_ENDPOINT: 'https://acct.r2.cloudflarestorage.com' })
    ;(await load()).getS3Client()
    expect(S3Client).toHaveBeenCalledWith(expect.objectContaining({ endpoint: 'https://acct.r2.cloudflarestorage.com' }))
  })

  it('uses plain AWS S3 when no endpoint is set', async () => {
    configure()
    delete process.env['S3_ENDPOINT']
    delete process.env['CLOUDFLARE_R2_ENDPOINT']
    ;(await load()).getS3Client()
    expect(S3Client).toHaveBeenCalledWith(expect.not.objectContaining({ forcePathStyle: true }))
  })
})

describe('checkStorage', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => { process.env = { ...originalEnv } })

  it('returns false without credentials and never calls the store', async () => {
    delete process.env['S3_BUCKET']
    expect(await (await load()).checkStorage()).toBe(false)
    expect(send).not.toHaveBeenCalled()
  })

  it('returns true when the bucket answers', async () => {
    configure()
    send.mockResolvedValueOnce({})
    expect(await (await load()).checkStorage()).toBe(true)
    expect(send).toHaveBeenCalledWith({ input: { Bucket: 'decar-media' } })
  })

  it('returns false when the bucket call fails', async () => {
    configure()
    send.mockRejectedValueOnce(new Error('403'))
    expect(await (await load()).checkStorage()).toBe(false)
  })
})
