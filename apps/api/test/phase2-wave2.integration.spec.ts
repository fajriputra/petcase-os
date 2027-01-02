import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BULLMQ_QUEUES } from '@petcare/shared';
import crypto from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApiApp } from '../src/create-app';
import { StorageService } from '../src/storage/storage.service';
import { registerVerifiedBearerUser } from './helpers/auth-test.helper';

describe('Fase 2 (EP-14 & EP-15) — Direktori Publik, Toko Online/Kurir, Lab, Reservasi, BI, Email OTP & UU PDP', () => {
  let app: INestApplication | undefined;
  const runSuffix = crypto.randomBytes(4).toString('hex');
  const createdOrgIds: string[] = [];
  const createdEmails: string[] = [];

  const queueStub = {
    add: jest.fn().mockResolvedValue({ id: 'mock-job' }),
    close: jest.fn().mockResolvedValue(undefined),
  };

  const storageStub = {
    provider: 'MINIO_LOCAL',
    bucket: 'petcare-os-private',
    buildTenantObjectKey: (orgId: string, resource: string, id: string, ext: string) =>
      `org/${orgId}/${resource.toLowerCase()}/${id}.${ext}`,
    createPresignedPutUrl: jest.fn().mockResolvedValue('http://localhost:9000/mock-put'),
    createPresignedGetUrl: jest.fn().mockResolvedValue('http://localhost:9000/mock-get'),
    headObject: jest.fn().mockResolvedValue({ contentLength: 100, contentType: 'image/png' }),
    readObjectHeadBytes: jest
      .fn()
      .mockResolvedValue(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
      ),
    checkHealth: jest.fn().mockResolvedValue({ status: 'up', latency_ms: 1 }),
    onModuleDestroy: jest.fn(),
  };

  function httpServer() {
    if (!app) throw new Error('NestJS app belum siap.');
    return app.getHttpServer();
  }

  function ownerDbPool() {
    return new Pool({
      connectionString:
        process.env['DIRECT_DATABASE_URL'] ??
        'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public',
    });
  }

  async function bootstrapOrg(tag: string) {
    const email = `p2-${tag}-${runSuffix}@test.petcare.local`;
    createdEmails.push(email);
    const regPool = ownerDbPool();
    let token: string;
    try {
      ({ accessToken: token } = await registerVerifiedBearerUser(httpServer(), regPool, {
        email,
        password: 'TestPassword#2026',
        full_name: `Pemilik ${tag}`,
      }));
    } finally {
      await regPool.end();
    }
    const slug = `p2-${tag}-${runSuffix}`;
    const orgRes = await request(httpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: `Klinik Fase 2 ${tag}`,
        slug,
        business_type: 'VETERINARY_CLINIC',
        country_code: 'ID',
        locale: 'id-ID',
        timezone: 'Asia/Jakarta',
        currency_code: 'IDR',
        default_branch_name: `Cabang ${tag}`,
      })
      .expect(201);

    const orgId = orgRes.body.data.organization.id as string;
    const branchId = orgRes.body.data.default_branch.id as string;
    const branchCode = orgRes.body.data.default_branch.code as string;
    createdOrgIds.push(orgId);

    const pool = ownerDbPool();
    try {
      await pool.query(
        `UPDATE branches SET city_code = 'Jakarta Selatan', province_code = 'DKI Jakarta', latitude = -6.2607187, longitude = 106.8130198, is_24_hours = true, is_emergency_ready = true WHERE id = $1`,
        [branchId],
      );
    } finally {
      await pool.end();
    }

    return {
      email,
      token,
      orgId,
      slug,
      branchId,
      branchCode,
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Organization-Id': orgId,
        'X-Branch-Id': branchId,
      },
    };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(getQueueToken(BULLMQ_QUEUES.CRITICAL))
      .useValue(queueStub)
      .overrideProvider(getQueueToken(BULLMQ_QUEUES.DEFAULT))
      .useValue(queueStub)
      .overrideProvider(getQueueToken(BULLMQ_QUEUES.BULK))
      .useValue(queueStub)
      .overrideProvider(StorageService)
      .useValue(storageStub)
      .compile();

    app = moduleRef.createNestApplication();
    configureApiApp(app);
    await app.init();
  }, 30_000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    const pool = ownerDbPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL session_replication_role = 'replica'`);
      for (const orgId of createdOrgIds) {
        await client.query(`DELETE FROM shipment_tracking_events WHERE organization_id = $1`, [
          orgId,
        ]);
        await client.query(`DELETE FROM storefront_order_items WHERE organization_id = $1`, [
          orgId,
        ]);
        await client.query(`DELETE FROM storefront_orders WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM public_booking_requests WHERE organization_id = $1`, [
          orgId,
        ]);
        await client.query(`DELETE FROM branch_reviews WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM branch_public_profiles WHERE organization_id = $1`, [
          orgId,
        ]);
        await client.query(`DELETE FROM lab_results WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM lab_samples WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM lab_orders WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM stock_reservations WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM stock_movements WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM stock_balances WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM product_variants WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM products WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM warehouses WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM pet_owners WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM pets WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM customers WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM document_sequences WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM idempotency_records WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM outbox_events WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM audit_logs WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM organization_entitlements WHERE organization_id = $1`, [
          orgId,
        ]);
        await client.query(`DELETE FROM subscriptions WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM membership_roles WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM membership_branches WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM memberships WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM role_permissions WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM roles WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM branch_holidays WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM branch_operating_hours WHERE organization_id = $1`, [
          orgId,
        ]);
        await client.query(`UPDATE branches SET static_qris_file_asset_id = NULL WHERE organization_id = $1`, [
          orgId,
        ]);
        await client.query(`DELETE FROM file_assets WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM branches WHERE organization_id = $1`, [orgId]);
        await client.query(`DELETE FROM organization_localizations WHERE organization_id = $1`, [
          orgId,
        ]);
        await client.query(`DELETE FROM organizations WHERE id = $1`, [orgId]);
      }
      for (const email of createdEmails) {
        const u = await client.query<{ id: string }>(`SELECT id FROM users WHERE email = $1`, [
          email,
        ]);
        const uid = u.rows[0]?.id;
        if (uid) {
          await client.query(`DELETE FROM email_otp_challenges WHERE user_id = $1`, [uid]);
          await client.query(`DELETE FROM account_deletion_requests WHERE user_id = $1`, [uid]);
          await client.query(`DELETE FROM audit_logs WHERE actor_user_id = $1`, [uid]);
          await client.query(`DELETE FROM user_sessions WHERE user_id = $1`, [uid]);
          await client.query(`DELETE FROM users WHERE id = $1`, [uid]);
        }
      }
      await client.query('COMMIT');
    } catch {
      await client.query('ROLLBACK');
    } finally {
      client.release();
      await pool.end();
    }
  }, 30_000);

  it('menjalankan seluruh alur Fase 2 (Direktori/Darurat, Toko Online + Kurir + Reservasi, Lab Terverifikasi, BI/CSV, OTP & UU PDP) serta menegakkan isolasi lintas-tenant', async () => {
    const tenantA = await bootstrapOrg('alpha');
    const tenantB = await bootstrapOrg('beta');

    // 1. Aktifkan Profil Direktori Publik & Toko Online pada Tenant A
    const profileRes = await request(httpServer())
      .put('/api/v1/ecommerce/store-profile')
      .set(tenantA.headers)
      .send({
        is_listed: true,
        headline: 'Klinik & Petshop IGD 24 Jam Alpha',
        description: 'Melayani konsultasi, IGD, dan toko pakan kurir cepat.',
        accepts_online_booking: true,
        accepts_ecommerce: true,
        delivery_radius_km: '20',
        base_shipping_fee: '10000',
        supported_couriers: ['SELF_PICKUP', 'BRANCH_DRIVER', 'GOSEND', 'JNE'],
      })
      .expect(200);
    expect(profileRes.body.data.is_listed).toBe(true);

    // 2. Direktori Publik & Pencari Klinik Darurat 24 Jam (dengan GPS Haversine)
    const discoverRes = await request(httpServer())
      .get(
        `/api/v1/public/discover?q=${encodeURIComponent(tenantA.slug.split('-')[1] ?? 'alpha')}&lat=-6.26&lng=106.81&radius_km=5`,
      )
      .expect(200);
    expect(
      discoverRes.body.data.some((b: { org_slug: string }) => b.org_slug === tenantA.slug),
    ).toBe(true);

    const emergencyRes = await request(httpServer())
      .get('/api/v1/public/emergency?city=Jakarta')
      .expect(200);
    expect(
      emergencyRes.body.data.some((b: { org_slug: string }) => b.org_slug === tenantA.slug),
    ).toBe(true);

    // 3. Siapkan gudang, produk ritel & stok awal pada Tenant A
    const whRes = await request(httpServer())
      .post('/api/v1/warehouses')
      .set(tenantA.headers)
      .send({
        code: `WH-${runSuffix}`,
        name: 'Gudang Utama Alpha',
        branch_id: tenantA.branchId,
        warehouse_type: 'GENERAL',
      })
      .expect(201);
    const warehouseId = whRes.body.data.id as string;

    const prodRes = await request(httpServer())
      .post('/api/v1/products')
      .set(tenantA.headers)
      .send({
        sku: `P2-FOOD-${runSuffix}`,
        name: 'Royal Pet Adult 2kg',
        kind: 'RETAIL',
        variants: [
          {
            sku: `P2-FOOD-${runSuffix}-STD`,
            name: 'Kemasan 2kg',
            base_unit: 'BAG',
            sell_price: '125000',
          },
        ],
      })
      .expect(201);
    const variantId = prodRes.body.data.variants[0].id as string;

    await request(httpServer())
      .post('/api/v1/inventory/adjustments')
      .set({ ...tenantA.headers, 'Idempotency-Key': `adj-p2-${runSuffix}` })
      .send({
        warehouse_id: warehouseId,
        product_variant_id: variantId,
        movement_type: 'OPENING',
        quantity_delta: '10',
        reason: 'Saldo awal toko online',
      })
      .expect(201);

    // 4. Checkout Publik Toko Online dengan Kurir GoSend (validasi alamat wajib!)
    // Pasang QRIS Statis cabang lewat API 3-langkah agar metode QRIS_STATIC tersedia untuk kurir pihak ketiga
    const qrisUpRes = await request(httpServer())
      .post('/api/v1/files/upload-url')
      .set(tenantA.headers)
      .send({
        owner_resource_type: 'BRANCH',
        owner_resource_id: tenantA.branchId,
        original_file_name: 'qris-alpha.png',
        declared_mime_type: 'image/png',
        size_bytes: 100,
      })
      .expect(201);
    const qrisFileId = qrisUpRes.body.data.file_asset_id as string;
    await request(httpServer())
      .post(`/api/v1/files/${qrisFileId}/confirm`)
      .set(tenantA.headers)
      .send({})
      .expect(200);
    await request(httpServer())
      .put(`/api/v1/branches/${tenantA.branchId}/static-qris`)
      .set(tenantA.headers)
      .send({ file_asset_id: qrisFileId, merchant_name: 'Klinik Alpha' })
      .expect(200);

    await request(httpServer())
      .post('/api/v1/public/storefront/orders')
      .send({
        org_slug: tenantA.slug,
        branch_code: tenantA.branchCode,
        customer_name: 'Rina Pembeli',
        customer_phone: '081299990001',
        delivery_method: 'THIRD_PARTY_COURIER',
        courier_provider: 'GOSEND',
        payment_method: 'QRIS_STATIC',
        items: [{ product_variant_id: variantId, quantity: '2' }],
      })
      .expect(422);

    const orderRes = await request(httpServer())
      .post('/api/v1/public/storefront/orders')
      .send({
        org_slug: tenantA.slug,
        branch_code: tenantA.branchCode,
        customer_name: 'Rina Pembeli',
        customer_phone: '081299990001',
        delivery_method: 'THIRD_PARTY_COURIER',
        courier_provider: 'GOSEND',
        payment_method: 'QRIS_STATIC',
        shipping_address: 'Jl. Kemang Selatan No. 5, Jakarta Selatan',
        items: [{ product_variant_id: variantId, quantity: '2' }],
      })
      .expect(201);
    const orderId = orderRes.body.data.id as string;
    const orderNumber = orderRes.body.data.order_number as string;
    expect(Number(orderRes.body.data.subtotal_amount)).toBe(250000);
    expect(Number(orderRes.body.data.shipping_fee)).toBe(28000); // 10.000 base + 18.000 GoSend
    expect(Number(orderRes.body.data.total_amount)).toBe(278000);

    // Reservasi stok otomatis terbentuk (ACTIVE, qty 2)
    const resvList = await request(httpServer())
      .get('/api/v1/inventory/reservations?status=ACTIVE')
      .set(tenantA.headers)
      .expect(200);
    expect(resvList.body.data.some((r: { source_id: string }) => r.source_id === orderId)).toBe(
      true,
    );

    // Verifikasi bayar -> kemas -> kirim dengan nomor resi -> mengonsumsi reservasi & memotong saldo via ledger
    await request(httpServer())
      .post(`/api/v1/ecommerce/orders/${orderId}/advance-status`)
      .set(tenantA.headers)
      .send({ status: 'PAID', description: 'Pembayaran QRIS diverifikasi' })
      .expect(201);
    await request(httpServer())
      .post(`/api/v1/ecommerce/orders/${orderId}/advance-status`)
      .set(tenantA.headers)
      .send({ status: 'PACKING', description: 'Sedang dikemas' })
      .expect(201);
    const shipRes = await request(httpServer())
      .post(`/api/v1/ecommerce/orders/${orderId}/advance-status`)
      .set(tenantA.headers)
      .send({
        status: 'SHIPPED',
        tracking_number: 'GS-2026-998877',
        location_note: 'Gerai Kemang',
        description: 'Paket diserahkan ke driver GoSend',
      })
      .expect(201);
    expect(shipRes.body.data.status).toBe('SHIPPED');
    expect(shipRes.body.data.tracking_number).toBe('GS-2026-998877');

    // Lacak pesanan publik by orderNumber
    const trackRes = await request(httpServer())
      .get(`/api/v1/public/storefront/orders/${orderNumber}`)
      .expect(200);
    expect(trackRes.body.data.tracking_events.length).toBeGreaterThanOrEqual(2);

    // 5. Booking Online Publik 24/7 + Ulasan + Balasan
    const futureBookingStart = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const bkRes = await request(httpServer())
      .post('/api/v1/public/bookings')
      .send({
        org_slug: tenantA.slug,
        branch_code: tenantA.branchCode,
        service_name: 'Vaksinasi Tahunan Kucing',
        customer_name: 'Andi Pemilik',
        customer_phone: '081233344455',
        pet_name: 'Mochi',
        species_label: 'Kucing Persia',
        requested_start_at: futureBookingStart,
      })
      .expect(201);
    const bookingCode = bkRes.body.data.booking_code as string;
    const bookingId = bkRes.body.data.id as string;

    await request(httpServer())
      .post(`/api/v1/ecommerce/online-bookings/${bookingId}/confirm`)
      .set(tenantA.headers)
      .expect(201);

    const bkLookup = await request(httpServer())
      .get(`/api/v1/public/bookings/${bookingCode}`)
      .expect(200);
    expect(bkLookup.body.data.status).toBe('CONFIRMED');

    const revRes = await request(httpServer())
      .post('/api/v1/public/reviews')
      .send({
        org_slug: tenantA.slug,
        branch_code: tenantA.branchCode,
        customer_name: 'Andi Pemilik',
        rating: 5,
        comment: 'Pelayanan cepat dan bersih!',
      })
      .expect(201);
    await request(httpServer())
      .post(`/api/v1/ecommerce/reviews/${revRes.body.data.id}/reply`)
      .set(tenantA.headers)
      .send({ reply_text: 'Terima kasih atas kepercayaannya!' })
      .expect(201);

    // 6. Laboratorium Dasar + Verifikasi & Immutability + Isolasi Lintas-Tenant
    const custRes = await request(httpServer())
      .post('/api/v1/customers')
      .set(tenantA.headers)
      .send({ full_name: 'Budi Pemilik Lab', phone: '081277788899' })
      .expect(201);
    const spRes = await request(httpServer())
      .get('/api/v1/catalogs/species')
      .set(tenantA.headers)
      .expect(200);
    const speciesId = spRes.body.data[0].id as string;

    const petRes = await request(httpServer())
      .post('/api/v1/pets')
      .set(tenantA.headers)
      .send({
        primary_customer_id: custRes.body.data.id,
        species_id: speciesId,
        name: 'Luna',
        gender: 'FEMALE',
      })
      .expect(201);

    const labRes = await request(httpServer())
      .post('/api/v1/laboratory/orders')
      .set(tenantA.headers)
      .send({
        pet_id: petRes.body.data.id,
        panel_name: 'Hematologi Lengkap (CBC)',
        priority: 'URGENT',
      })
      .expect(201);
    const labOrderId = labRes.body.data.id as string;

    await request(httpServer())
      .post(`/api/v1/laboratory/orders/${labOrderId}/samples`)
      .set(tenantA.headers)
      .send({ sample_type: 'Darah EDTA 2mL' })
      .expect(201);

    await request(httpServer())
      .post(`/api/v1/laboratory/orders/${labOrderId}/results`)
      .set(tenantA.headers)
      .send({
        parameter_code: 'WBC',
        parameter_name: 'Leukosit',
        result_value: '11.8',
        unit: '10^9/L',
        reference_range: '5.5-19.5',
        flag: 'NORMAL',
      })
      .expect(201);

    const verifyLabRes = await request(httpServer())
      .post(`/api/v1/laboratory/orders/${labOrderId}/verify`)
      .set(tenantA.headers)
      .expect(201);
    expect(verifyLabRes.body.data.status).toBe('VERIFIED');

    // Mutasi setelah VERIFIED wajib ditolak (immutable)
    await request(httpServer())
      .post(`/api/v1/laboratory/orders/${labOrderId}/results`)
      .set(tenantA.headers)
      .send({
        parameter_code: 'RBC',
        parameter_name: 'Eritrosit',
        result_value: '7.1',
      })
      .expect(422);

    // Isolasi lintas-tenant: Tenant B dilarang membaca order lab maupun memajukan pesanan Tenant A
    await request(httpServer())
      .get(`/api/v1/laboratory/orders/${labOrderId}`)
      .set(tenantB.headers)
      .expect(404);
    await request(httpServer())
      .post(`/api/v1/ecommerce/orders/${orderId}/advance-status`)
      .set(tenantB.headers)
      .send({ status: 'COMPLETED' })
      .expect(404);

    // 7. Laporan BI Multi-Cabang + Valuasi Stok + Ekspor CSV UTF-8 BOM
    const repRes = await request(httpServer())
      .get('/api/v1/reports/overview')
      .set(tenantA.headers)
      .expect(200);
    expect(repRes.body.data.totals.storefront_orders_count).toBeGreaterThanOrEqual(1);
    expect(repRes.body.data.totals.lab_orders_count).toBeGreaterThanOrEqual(1);

    const csvRes = await request(httpServer())
      .get('/api/v1/reports/export?dataset=revenue')
      .set(tenantA.headers)
      .expect(200);
    expect(csvRes.text).toContain('Kode Cabang');

    // 8. Email OTP Passwordless Login & Permintaan Penghapusan Akun Mandiri (UU PDP)
    const otpReq = await request(httpServer())
      .post('/api/v1/auth/email-otp/request')
      .send({ email: tenantA.email })
      .expect(201);
    expect(otpReq.body.data.dev_otp_code).toMatch(/^\d{6}$/);

    const otpVerify = await request(httpServer())
      .post('/api/v1/auth/email-otp/verify')
      .send({
        email: tenantA.email,
        code: otpReq.body.data.dev_otp_code,
        transport: 'BEARER',
      })
      .expect(201);
    expect(otpVerify.body.data.access_token).toBeTruthy();

    const delReq = await request(httpServer())
      .post('/api/v1/me/account-deletion')
      .set('Authorization', `Bearer ${otpVerify.body.data.access_token}`)
      .send({ reason: 'Uji kepatuhan hak penghapusan akun UU PDP' })
      .expect(201);
    expect(delReq.body.data.status).toBe('SCHEDULED');

    const delCancel = await request(httpServer())
      .delete('/api/v1/me/account-deletion')
      .set('Authorization', `Bearer ${otpVerify.body.data.access_token}`)
      .expect(200);
    expect(delCancel.body.data.cancelled).toBe(true);
  }, 45_000);
});
