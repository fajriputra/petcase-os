export type Uuid = string;
export type IsoTimestamp = string;
export type IsoDate = string;

/** String numerik basis-10 untuk DECIMAL(20,4) — tidak pernah menggunakan float JSON (ADR-0009). */
export type MoneyDecimalString = string;

/** String numerik basis-10 untuk DECIMAL(20,6) — kuantitas inventaris/farmasi (ADR-0004). */
export type QuantityDecimalString = string;

/** String numerik basis-10 untuk DECIMAL(10,4) — berat badan pasien. */
export type WeightDecimalString = string;

/** String numerik basis-10 untuk DECIMAL(20,8) — kurs / persentase pajak. */
export type RateDecimalString = string;

export type StorageProvider = 'CLOUDFLARE_R2' | 'MINIO_LOCAL' | 'AWS_S3_JAKARTA' | 'AWS_S3';
