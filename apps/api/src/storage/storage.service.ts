import { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { DependencyCheckResult, StorageProvider } from '@petcare/types';
import { AppConfigService } from '../config/app-config.service';

/**
 * Thin adapter S3-compatible object storage sesuai ADR-0007.
 * Target produksi awal: Cloudflare R2 (`CLOUDFLARE_R2`); lokal Docker: MinIO (`MINIO_LOCAL`);
 * opsi residensi data Indonesia: AWS S3 Jakarta (`AWS_S3_JAKARTA`).
 */
@Injectable()
export class StorageService implements OnModuleDestroy {
  private readonly logger = new Logger(StorageService.name);
  readonly client: S3Client;
  readonly provider: StorageProvider;
  readonly bucket: string;

  constructor(config: AppConfigService) {
    this.provider = config.get('STORAGE_PROVIDER');
    this.bucket = config.get('STORAGE_BUCKET');
    const forcePathStyle =
      this.provider === 'MINIO_LOCAL' ? true : config.get('STORAGE_FORCE_PATH_STYLE');

    this.client = new S3Client({
      region: config.get('STORAGE_REGION'),
      endpoint: config.get('STORAGE_ENDPOINT'),
      forcePathStyle,
      credentials: {
        accessKeyId: config.get('STORAGE_ACCESS_KEY_ID'),
        secretAccessKey: config.get('STORAGE_SECRET_ACCESS_KEY'),
      },
    });
  }

  /**
   * Memastikan setiap objek di bucket privat wajib memiliki prefix isolasi tenant (ADR-0007).
   */
  buildTenantObjectKey(
    organizationId: string,
    resourceType: string,
    fileAssetId: string,
    extension: string,
  ): string {
    const cleanExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const cleanResource = resourceType.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase();
    return cleanExt
      ? `org/${organizationId}/${cleanResource}/${fileAssetId}.${cleanExt}`
      : `org/${organizationId}/${cleanResource}/${fileAssetId}`;
  }

  async createPresignedPutUrl(params: {
    objectKey: string;
    contentType: string;
    contentLength: number;
    expiresInSeconds: number;
  }): Promise<string> {
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.objectKey,
      ContentType: params.contentType,
      ContentLength: params.contentLength,
    });
    return getSignedUrl(this.client, cmd, { expiresIn: params.expiresInSeconds });
  }

  async createPresignedGetUrl(params: {
    objectKey: string;
    expiresInSeconds: number;
    downloadFileName?: string;
    contentType?: string;
    disposition?: 'inline' | 'attachment';
  }): Promise<string> {
    const safeName = params.downloadFileName?.replace(/[^a-zA-Z0-9._-]/g, '_');
    const disp = params.disposition ?? 'inline';
    const cmd = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.objectKey,
      ResponseContentType: params.contentType,
      ResponseContentDisposition: safeName ? `${disp}; filename="${safeName}"` : disp,
    });
    return getSignedUrl(this.client, cmd, { expiresIn: params.expiresInSeconds });
  }

  async deleteObject(objectKey: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );
    } catch (error) {
      this.logger.warn(
        { err: error instanceof Error ? error.message : String(error), objectKey },
        'Gagal menghapus objek penyimpanan lama (best-effort)',
      );
    }
  }

  async headObject(
    objectKey: string,
  ): Promise<{ contentLength: number; contentType?: string } | null> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: objectKey }),
      );
      return {
        contentLength: Number(res.ContentLength ?? 0),
        contentType: res.ContentType,
      };
    } catch {
      return null;
    }
  }

  async readObjectHeadBytes(objectKey: string, maxBytes = 64): Promise<Buffer | null> {
    try {
      const res = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
          Range: `bytes=0-${Math.max(15, maxBytes - 1)}`,
        }),
      );
      if (!res.Body) {
        return null;
      }
      const bytes = await res.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch {
      return null;
    }
  }

  async getObjectStream(
    objectKey: string,
    range?: string,
  ): Promise<{
    stream: Readable;
    contentLength: number;
    contentRange?: string;
    contentType?: string;
  } | null> {
    try {
      const res = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
          ...(range ? { Range: range } : {}),
        }),
      );
      if (!res.Body) {
        return null;
      }
      const body = res.Body;
      let stream: Readable;
      if (body instanceof Readable) {
        stream = body;
      } else if (typeof (body as { pipe?: unknown }).pipe === 'function') {
        stream = body as unknown as Readable;
      } else {
        const bytes = await body.transformToByteArray();
        stream = Readable.from(Buffer.from(bytes));
      }
      return {
        stream,
        contentLength: Number(res.ContentLength ?? 0),
        contentRange: res.ContentRange,
        contentType: res.ContentType,
      };
    } catch {
      return null;
    }
  }

  async readFullObjectBytes(objectKey: string): Promise<Buffer | null> {
    try {
      const res = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: objectKey }),
      );
      if (!res.Body) {
        return null;
      }
      const bytes = await res.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch {
      return null;
    }
  }

  async putObjectBuffer(params: {
    objectKey: string;
    body: Buffer;
    contentType: string;
  }): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: params.objectKey,
        Body: params.body,
        ContentType: params.contentType,
        ContentLength: params.body.length,
      }),
    );
  }

  async checkHealth(): Promise<DependencyCheckResult> {
    const started = Date.now();
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return {
        status: 'up',
        latency_ms: Date.now() - started,
        detail: `${this.provider} (${this.bucket})`,
      };
    } catch (error) {
      this.logger.warn(
        { err: error instanceof Error ? error.message : String(error), provider: this.provider },
        'Object storage readiness probe failed',
      );
      return {
        status: 'down',
        latency_ms: Date.now() - started,
        detail: `Bucket ${this.bucket} pada ${this.provider} tidak terjangkau`,
      };
    }
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }
}
