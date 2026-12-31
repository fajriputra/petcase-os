-- M30: Migrasi Payment Gateway Platform & Tenant ke CoolPay (Hapus Midtrans & Xendit)
-- Idempoten dan aman terhadap data historis transaksi lama.

-- 1. Siapkan pengaturan kanal aktif CoolPay pada platform_site_settings (13 metode aktif Live)
INSERT INTO "platform_site_settings" ("key", "value_json", "updated_at")
VALUES (
  'coolpay_payment_methods',
  '{"enabled_codes":["QRIS","VA_BCA","VA_MANDIRI","VA_BNI","VA_BRI","VA_CIMB","VA_BSS","VA_SINARMAS","RETAIL_ALFAMART","RETAIL_ALFAMIDI","RETAIL_POS_INDONESIA","RETAIL_PEGADAIAN","RETAIL_DANDAN"]}'::jsonb,
  NOW()
)
ON CONFLICT ("key") DO NOTHING;

-- 2. Hapus pengaturan kanal Midtrans lama agar tidak tertinggal di tabel global CMS
DELETE FROM "platform_site_settings"
WHERE "key" = 'midtrans_payment_methods';

-- 3. Nonaktifkan secara aman kredensial integrasi Midtrans / Xendit lama tanpa menghapus histori pembayaran
UPDATE "integration_credentials"
SET "is_active" = false,
    "updated_at" = NOW()
WHERE UPPER("provider") IN ('MIDTRANS', 'XENDIT')
  AND "is_active" = true;

-- 4. Perbarui jawaban FAQ langganan bawaan bila masih menyebut metode lama Midtrans/GoPay/Indomaret
UPDATE "platform_site_settings"
SET "value_json" = (
  SELECT jsonb_agg(
    CASE
      WHEN item->>'id' = 'billing'
        AND (
          item->>'answer' ILIKE '%GoPay%'
          OR item->>'answer' ILIKE '%Indomaret%'
          OR item->>'answer' ILIKE '%Midtrans%'
        )
      THEN jsonb_set(
        item,
        '{answer}',
        to_jsonb(
          'Kami mendukung QRIS Dinamis, Virtual Account 7 bank (BCA, Mandiri, BNI, BRI, CIMB Niaga, Bank Sahabat Sampoerna, Sinarmas), serta Gerai Ritel (Alfamart, Alfamidi, Pos Indonesia, Pegadaian, Dan+Dan) melalui CoolPay. Upgrade paket di tengah periode berjalan mendapat kredit prorata otomatis tanpa denda.'::text
        )
      )
      ELSE item
    END
  )
  FROM jsonb_array_elements("value_json") AS item
),
"updated_at" = NOW()
WHERE "key" = 'home_faqs'
  AND jsonb_typeof("value_json") = 'array';
