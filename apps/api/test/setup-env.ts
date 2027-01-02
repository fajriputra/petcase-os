/**
 * Setup environment default khusus pengujian Jest sebelum dekorator NestJS ConfigModule.forRoot dievaluasi.
 */
process.env['NODE_ENV'] ??= 'test';
process.env['LOG_LEVEL'] ??= 'silent';
process.env['DATABASE_URL'] ??=
  'postgresql://petcare_app:petcare_app_dev_password@localhost:5433/petcare_os?schema=public';
process.env['DIRECT_DATABASE_URL'] ??=
  'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public';
process.env['REDIS_BULLMQ_URL'] ??= 'redis://localhost:6379/0';
process.env['REDIS_CACHE_URL'] ??= 'redis://localhost:6380/0';
process.env['STORAGE_PROVIDER'] ??= 'MINIO_LOCAL';
process.env['STORAGE_BUCKET'] ??= 'petcare-os-private';
process.env['STORAGE_REGION'] ??= 'us-east-1';
process.env['STORAGE_ENDPOINT'] ??= 'http://localhost:9000';
process.env['STORAGE_ACCESS_KEY_ID'] ??= 'petcare_minio';
process.env['STORAGE_SECRET_ACCESS_KEY'] ??= 'petcare_minio_dev_password';
process.env['STORAGE_FORCE_PATH_STYLE'] ??= 'true';
process.env['JWT_ACCESS_SECRET'] ??= 'a'.repeat(32);
process.env['CREDENTIAL_ENCRYPTION_KEY_BASE64'] ??= 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
// Pastikan uji integrasi berjalan deterministik tanpa memanggil gateway pembayaran/kurir live internet
process.env['COOLPAY_API_KEY'] = '';
process.env['BITESHIP_API_KEY'] = '';
