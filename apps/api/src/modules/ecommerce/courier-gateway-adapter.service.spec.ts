import { CourierGatewayAdapterService } from './courier-gateway-adapter.service';

describe('CourierGatewayAdapterService', () => {
  const originalKey = process.env['BITESHIP_API_KEY'];
  const originalEnabled = process.env['BITESHIP_ENABLED_COURIERS'];
  const originalWebhookSecret = process.env['BITESHIP_WEBHOOK_SECRET'];
  const originalNodeEnv = process.env['NODE_ENV'];
  const originalFetch = global.fetch;

  afterEach(() => {
    if (originalKey === undefined) delete process.env['BITESHIP_API_KEY'];
    else process.env['BITESHIP_API_KEY'] = originalKey;

    if (originalEnabled === undefined) delete process.env['BITESHIP_ENABLED_COURIERS'];
    else process.env['BITESHIP_ENABLED_COURIERS'] = originalEnabled;

    if (originalWebhookSecret === undefined) delete process.env['BITESHIP_WEBHOOK_SECRET'];
    else process.env['BITESHIP_WEBHOOK_SECRET'] = originalWebhookSecret;

    if (originalNodeEnv === undefined) delete process.env['NODE_ENV'];
    else process.env['NODE_ENV'] = originalNodeEnv;

    global.fetch = originalFetch;
  });

  it('memecah kode kurir + layanan dan alias lama dengan akurat', () => {
    const svc = new CourierGatewayAdapterService();

    expect(svc.parseCourierProvider('GRAB__INSTANT_CAR')).toEqual({
      baseProvider: 'GRAB',
      courierCode: 'grab',
      serviceCode: 'instant_car',
    });
    expect(svc.parseCourierProvider('SICEPAT__BEST')).toEqual({
      baseProvider: 'SICEPAT',
      courierCode: 'sicepat',
      serviceCode: 'best',
    });
    expect(svc.parseCourierProvider('GOSEND')).toEqual({
      baseProvider: 'GOJEK',
      courierCode: 'gojek',
      serviceCode: null,
    });
    expect(svc.parseCourierProvider('SELF_PICKUP')).toEqual({
      baseProvider: 'SELF_PICKUP',
      courierCode: null,
      serviceCode: null,
    });
  });

  it('menyaring katalog fallback sesuai BITESHIP_ENABLED_COURIERS dan menampilkan seluruh layanan tiap kurir', async () => {
    delete process.env['BITESHIP_API_KEY'];
    process.env['BITESHIP_ENABLED_COURIERS'] = 'gojek,grab,sicepat';

    const svc = new CourierGatewayAdapterService();
    const res = await svc.listThirdPartyCourierCatalog();

    expect(res.biteship_live).toBe(false);
    expect(res.couriers.map((c) => c.courier_code)).toEqual(['gojek', 'grab', 'sicepat']);
    expect(res.couriers.find((c) => c.courier_code === 'jne')).toBeUndefined();

    const gojek = res.couriers.find((c) => c.courier_code === 'gojek')!;
    const grab = res.couriers.find((c) => c.courier_code === 'grab')!;
    const sicepat = res.couriers.find((c) => c.courier_code === 'sicepat')!;

    expect(gojek.services.map((s) => s.provider)).toEqual(['GOJEK__INSTANT', 'GOJEK__SAME_DAY']);
    expect(grab.services.map((s) => s.provider)).toEqual([
      'GRAB__INSTANT',
      'GRAB__SAME_DAY',
      'GRAB__INSTANT_CAR',
    ]);
    expect(sicepat.services.map((s) => s.provider)).toEqual([
      'SICEPAT__REG',
      'SICEPAT__BEST',
      'SICEPAT__GOKIL',
      'SICEPAT__HALU',
    ]);
  });

  it('menyaring respons live Biteship GET /v1/couriers dan mencocokkan sub-layanan saat cek ongkir', async () => {
    process.env['BITESHIP_API_KEY'] = 'biteship_test_dummy_key';
    process.env['BITESHIP_ENABLED_COURIERS'] = 'gojek,grab,sicepat';

    global.fetch = jest.fn(async (input: Parameters<typeof fetch>[0]) => {
      const url = String(input);
      if (url.includes('/v1/couriers')) {
        return new Response(
          JSON.stringify({
            success: true,
            couriers: [
              {
                courier_code: 'gojek',
                courier_name: 'Gojek',
                courier_service_code: 'instant',
                courier_service_name: 'Instant',
                shipment_duration_range: '1 - 3',
                shipment_duration_unit: 'hours',
              },
              {
                courier_code: 'gojek',
                courier_name: 'Gojek',
                courier_service_code: 'same_day',
                courier_service_name: 'Same Day',
                shipment_duration_range: '6 - 8',
                shipment_duration_unit: 'hours',
              },
              {
                courier_code: 'grab',
                courier_name: 'Grab',
                courier_service_code: 'instant_car',
                courier_service_name: 'Instant Car',
                shipment_duration_range: '1 - 3',
                shipment_duration_unit: 'hours',
              },
              {
                courier_code: 'jne',
                courier_name: 'JNE',
                courier_service_code: 'reg',
                courier_service_name: 'Reguler',
                shipment_duration_range: '2 - 3',
                shipment_duration_unit: 'days',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(
        JSON.stringify({
          pricing: [
            {
              courier_code: 'grab',
              courier_service_code: 'instant',
              price: 22000,
              duration: '1 - 3 hours',
            },
            {
              courier_code: 'grab',
              courier_service_code: 'instant_car',
              price: 68000,
              duration: '1 - 3 hours',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const svc = new CourierGatewayAdapterService();
    const catalog = await svc.listThirdPartyCourierCatalog();
    expect(catalog.biteship_live).toBe(true);
    expect(catalog.couriers.map((c) => c.courier_code)).toEqual(['gojek', 'grab']);
    expect(catalog.couriers[0]?.services.map((s) => s.service_code)).toEqual([
      'instant',
      'same_day',
    ]);

    const carQuote = await svc.quoteWithBiteship({
      courierProvider: 'GRAB__INSTANT_CAR',
      originLatitude: -6.2,
      originLongitude: 106.8,
      destinationLatitude: -6.25,
      destinationLongitude: 106.82,
      weightGrams: 2000,
    });
    expect(carQuote).toEqual({
      price: 68000,
      etaLabel: '1 - 3 hours',
      serviceCode: 'instant_car',
    });

    const jneQuote = await svc.quoteWithBiteship({
      courierProvider: 'JNE__REG',
      originLatitude: -6.2,
      originLongitude: 106.8,
      originPostalCode: '12730',
      destinationPostalCode: '40135',
      weightGrams: 1000,
    });
    expect(jneQuote).toBeNull();
  });

  it('HIGH-10: verifyBiteshipWebhook fail-closed saat secret kosong kecuali NODE_ENV === test', () => {
    delete process.env['BITESHIP_WEBHOOK_SECRET'];
    const svc = new CourierGatewayAdapterService();

    process.env['NODE_ENV'] = 'production';
    expect(svc.verifyBiteshipWebhook('{"event":"order.status"}')).toBe(false);

    process.env['NODE_ENV'] = 'staging';
    expect(svc.verifyBiteshipWebhook('{"event":"order.status"}')).toBe(false);

    process.env['NODE_ENV'] = 'development';
    expect(svc.verifyBiteshipWebhook('{"event":"order.status"}')).toBe(false);

    delete process.env['NODE_ENV'];
    expect(svc.verifyBiteshipWebhook('{"event":"order.status"}')).toBe(false);

    process.env['NODE_ENV'] = 'test';
    expect(svc.verifyBiteshipWebhook('{"event":"order.status"}')).toBe(true);
  });

  it('Hardcode M1/M2: quoteWithBiteship & createBiteshipShipment mengirim nama cabang & nilai aktual tanpa hardcode Pawsnora/50000', async () => {
    process.env['BITESHIP_API_KEY'] = 'biteship_test_key';
    delete process.env['BITESHIP_ENABLED_COURIERS'];

    const postedBodies: Array<Record<string, unknown>> = [];
    global.fetch = jest.fn(async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      if (init?.body) {
        postedBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      const url = String(input);
      if (url.includes('/v1/rates/couriers')) {
        return new Response(
          JSON.stringify({
            pricing: [{ courier_code: 'sicepat', courier_service_code: 'reg', price: 18000, duration: '2 days' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ id: 'bs-ord-1', courier: { waybill_id: 'AWB-123' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const svc = new CourierGatewayAdapterService();
    await svc.quoteWithBiteship({
      courierProvider: 'SICEPAT__REG',
      originLatitude: -6.2,
      originLongitude: 106.8,
      destinationLatitude: -6.25,
      destinationLongitude: 106.82,
      weightGrams: 1200,
      itemName: 'Produk Klinik Sehat Kemang',
      itemValue: 275000,
    });
    await svc.createBiteshipShipment({
      orderNumber: 'ORD-TEST-1',
      courierProvider: 'SICEPAT__REG',
      originName: 'Klinik Sehat Kemang',
      originPhone: '08123456789',
      originAddress: 'Jl. Kemang No. 1',
      destinationName: 'Budi',
      destinationPhone: '08129999999',
      destinationAddress: 'Jl. Sudirman No. 2',
      fallbackOrderValue: 275000,
    });

    const quoteBody = postedBodies[0] as { items: Array<{ name: string; value: number }> };
    expect(quoteBody.items[0]).toMatchObject({
      name: 'Produk Klinik Sehat Kemang',
      value: 275000,
    });
    const orderBody = postedBodies[1] as { order_note: string; items: Array<{ value: number }> };
    expect(orderBody.order_note).toBe('Pesanan Klinik Sehat Kemang ORD-TEST-1');
    expect(orderBody.order_note).not.toContain('Pawsnora');
    expect(orderBody.items[0]?.value).toBe(275000);
  });
});
