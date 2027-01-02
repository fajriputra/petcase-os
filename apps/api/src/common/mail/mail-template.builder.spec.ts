import {
  buildActionEmailTemplate,
  escapeHtml,
  formatEmailDateTime,
  formatEmailIdr,
  sanitizeEmailUrl,
} from './mail-template.builder';

describe('mail-template.builder', () => {
  describe('table-based layout & structured blocks', () => {
    it('renders 100% table-based HTML with Pawsnora editorial palette, badge, highlightBox, details, itemsTable, noticeBox, and dual CTAs', () => {
      const { html, text } = buildActionEmailTemplate({
        subject: 'Pesanan ORD-2026-001 Diterima — Klinik Sehat Kemang',
        brandName: 'Klinik Sehat Kemang',
        brandSubtitle: 'Jl. Kemang Raya No. 12, Jakarta Selatan',
        badge: { text: 'PESANAN DITERIMA', tone: 'forest' },
        heading: 'Pesanan ORD-2026-001 berhasil dibuat',
        body: 'Halo Budi Santoso, terima kasih telah berbelanja.\n\nPesanan Anda segera kami siapkan.',
        highlightBox: {
          label: 'Nomor Pesanan',
          value: 'ORD-2026-001',
          hint: 'Gunakan nomor ini untuk melacak status pengiriman',
        },
        details: [
          { label: 'Pelanggan', value: 'Budi Santoso' },
          { label: 'Kurir', value: 'GoSend Instant' },
          { label: 'Total Pembayaran', value: 'Rp 315.000', emphasize: true },
          { label: 'Kosong', value: '   ' },
        ],
        itemsTable: {
          title: 'Rincian Pesanan',
          columns: ['Produk', 'Qty', 'Subtotal'],
          rows: [
            ['Royal Canin Adult 2kg', '2x', 'Rp 300.000'],
            ['Ongkos Kirim', 'GoSend', 'Rp 15.000'],
          ],
          footerLabel: 'Total Pembayaran',
          footerValue: 'Rp 315.000',
        },
        noticeBox: {
          tone: 'info',
          title: 'Catatan Pengiriman',
          text: 'Kurir akan menghubungi nomor WhatsApp Anda saat paket tiba.',
        },
        actionLabel: 'Lacak Pesanan',
        actionUrl: 'https://pawsnora.com/portal?order=ORD-2026-001',
        secondaryActionLabel: 'Tambahkan ke Google Calendar',
        secondaryActionUrl: 'https://calendar.google.com/calendar/render?action=TEMPLATE',
        footnote: 'Notifikasi otomatis dari Klinik Sehat Kemang.',
      });

      // Verifikasi tata letak berbasis tabel & palet warna editorial Pawsnora
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<table role="presentation"');
      expect(html).not.toContain('<div');
      expect(html).toContain('#F4F1E8');
      expect(html).toContain('#FFFFFF');
      expect(html).toContain('border:1px solid #E2DDD0;border-radius:16px');
      expect(html).toContain('#0F5C4B');
      expect(html).toContain('#D97706');

      // Verifikasi header merek, badge, highlight box, tabel detail (baris kosong tersaring), tabel item, notice box
      expect(html).toContain('Klinik Sehat Kemang');
      expect(html).toContain('Jl. Kemang Raya No. 12, Jakarta Selatan');
      expect(html).toContain('Didukung oleh Pawsnora');
      expect(html).toContain('PESANAN DITERIMA');
      expect(html).toContain('Nomor Pesanan');
      expect(html).toContain('ORD-2026-001');
      expect(html).toContain('Gunakan nomor ini untuk melacak status pengiriman');
      expect(html).toContain('Budi Santoso');
      expect(html).toContain('GoSend Instant');
      expect(html).not.toContain('>Kosong<');
      expect(html).toContain('Rincian Pesanan');
      expect(html).toContain('Royal Canin Adult 2kg');
      expect(html).toContain('Rp 300.000');
      expect(html).toContain('Rp 315.000');
      expect(html).toContain('Catatan Pengiriman');

      // Verifikasi tombol aksi utama, tombol sekunder, dan tautan salin-tempel fallback
      expect(html).toContain('href="https://pawsnora.com/portal?order=ORD-2026-001"');
      expect(html).toContain('Lacak Pesanan');
      expect(html).toContain('href="https://calendar.google.com/calendar/render?action=TEMPLATE"');
      expect(html).toContain('Tambahkan ke Google Calendar');
      expect(html).toContain('Jika tombol tidak berfungsi');

      // Verifikasi fallback plain-text bersih dan lengkap
      expect(text).toContain('KLINIK SEHAT KEMANG [PESANAN DITERIMA]');
      expect(text).toContain('NOMOR PESANAN: ORD-2026-001');
      expect(text).toContain('- Pelanggan: Budi Santoso');
      expect(text).toContain('- Kurir: GoSend Instant');
      expect(text).not.toContain('Kosong:');
      expect(text).toContain('Rincian Pesanan:');
      expect(text).toContain('- Royal Canin Adult 2kg | 2x | Rp 300.000');
      expect(text).toContain('Total Pembayaran: Rp 315.000');
      expect(text).toContain('[Catatan Pengiriman] Kurir akan menghubungi nomor WhatsApp Anda saat paket tiba.');
      expect(text).toContain('Lacak Pesanan: https://pawsnora.com/portal?order=ORD-2026-001');
      expect(text).toContain(
        'Tambahkan ke Google Calendar: https://calendar.google.com/calendar/render?action=TEMPLATE',
      );
      expect(text).toContain('Notifikasi otomatis dari Klinik Sehat Kemang.');
    });

    it('renders OTP / informational email cleanly without CTA buttons when actionUrl is omitted', () => {
      const { html, text } = buildActionEmailTemplate({
        badge: { text: 'KODE MASUK SEKALI PAKAI', tone: 'forest' },
        heading: 'Kode verifikasi masuk akun Anda',
        body: 'Masukkan kode OTP 6 digit di bawah ini.',
        highlightBox: {
          label: 'Kode Verifikasi (OTP)',
          value: '482910',
          hint: 'Berlaku selama 10 menit · Jangan bagikan ke siapa pun',
        },
        details: [
          { label: 'Nama Akun', value: 'Siti Rahma' },
          { label: 'Berlaku Hingga', value: '17.05 WIB', emphasize: true },
        ],
        noticeBox: {
          tone: 'warning',
          title: 'Peringatan Keamanan',
          text: 'Jangan bagikan kode ini kepada siapa pun.',
        },
        footnote: 'Email keamanan otomatis dari Pawsnora.',
      });

      expect(html).toContain('Pawsnora');
      expect(html).toContain('Sistem Operasional Klinik &amp; Perawatan Hewan');
      expect(html).toContain('482910');
      expect(html).toContain('font-size:30px');
      expect(html).toContain('letter-spacing:0.22em');
      expect(html).not.toContain('<a href=');
      expect(html).not.toContain('Jika tombol tidak berfungsi');

      expect(text).toContain('PAWSNORA [KODE MASUK SEKALI PAKAI]');
      expect(text).toContain('KODE VERIFIKASI (OTP): 482910');
      expect(text).toContain('- Nama Akun: Siti Rahma');
      expect(text).toContain('[Peringatan Keamanan] Jangan bagikan kode ini kepada siapa pun.');
    });

    it('applies distinct accent colors for danger, info, warning, and neutral badge tones', () => {
      const danger = buildActionEmailTemplate({
        badge: { text: 'PEMBAYARAN DITOLAK', tone: 'danger' },
        heading: 'Pembayaran ditolak',
        body: 'Transaksi Anda ditolak.',
        footnote: 'Sistem penagihan Pawsnora.',
      });
      const info = buildActionEmailTemplate({
        badge: { text: 'CHAT BARU', tone: 'info' },
        heading: 'Pesan masuk',
        body: 'Ada pesan baru.',
        footnote: 'Sistem notifikasi Pawsnora.',
      });
      const warning = buildActionEmailTemplate({
        badge: { text: 'STOK MENIPIS', tone: 'warning' },
        heading: 'Peringatan stok',
        body: 'Segera restok.',
        footnote: 'Sistem inventaris Pawsnora.',
      });
      const neutral = buildActionEmailTemplate({
        badge: { text: 'INFO UMUM', tone: 'neutral' },
        heading: 'Pembaruan sistem',
        body: 'Informasi umum.',
        footnote: 'Pawsnora.',
      });

      expect(danger.html).toContain('#DC2626');
      expect(danger.html).toContain('#B42318');
      expect(info.html).toContain('#0284C7');
      expect(info.html).toContain('#0C5A9E');
      expect(warning.html).toContain('#9A5504');
      expect(neutral.html).toContain('#49534D');
    });
  });

  describe('strict XSS & HTML escaping', () => {
    it('escapes HTML tags and script payloads across every dynamic field', () => {
      const xss = `<script>alert("xss")</script><img src=x onerror='steal()'>&`;
      const { html } = buildActionEmailTemplate({
        subject: `Subjek ${xss}`,
        brandName: `Klinik ${xss}`,
        brandSubtitle: `Cabang ${xss}`,
        badge: { text: `BADGE ${xss}`, tone: 'warning' },
        heading: `Judul ${xss}`,
        body: `Isi ${xss}`,
        highlightBox: {
          label: `Label ${xss}`,
          value: `OTP-${xss}`,
          hint: `Hint ${xss}`,
        },
        details: [{ label: `Kunci ${xss}`, value: `Nilai ${xss}`, emphasize: true }],
        itemsTable: {
          title: `Tabel ${xss}`,
          columns: [`Kol1 ${xss}`, `Kol2 ${xss}`, `Kol3 ${xss}`],
          rows: [[`Item ${xss}`, `Qty ${xss}`, `Harga ${xss}`]],
          footerLabel: `Total ${xss}`,
          footerValue: `Rp ${xss}`,
        },
        noticeBox: {
          tone: 'forest',
          title: `Catatan ${xss}`,
          text: `Pesan ${xss}`,
        },
        actionLabel: `Klik ${xss}`,
        actionUrl: 'https://pawsnora.com/verify?a=1&b=2',
        secondaryActionLabel: `Kalender ${xss}`,
        secondaryActionUrl: 'https://calendar.google.com/?a=1&b=2',
        footnote: `Catatan kaki ${xss}`,
      });

      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<img ');
      expect(html).not.toContain("onerror='steal()'");
      expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
      expect(html).toContain('&lt;img src=x onerror=&#39;steal()&#39;&gt;&amp;');
      expect(html).toContain('href="https://pawsnora.com/verify?a=1&amp;b=2"');
    });

    it('escapes all 5 special HTML characters via escapeHtml', () => {
      expect(escapeHtml(`<&>"'`)).toBe('&lt;&amp;&gt;&quot;&#39;');
    });
  });

  describe('URL sanitization', () => {
    it('allows only https, http, mailto, and tel URLs', () => {
      expect(sanitizeEmailUrl('https://pawsnora.com/portal')).toBe('https://pawsnora.com/portal');
      expect(sanitizeEmailUrl('http://localhost:3000/auth')).toBe('http://localhost:3000/auth');
      expect(sanitizeEmailUrl('mailto:halo@pawsnora.com')).toBe('mailto:halo@pawsnora.com');
      expect(sanitizeEmailUrl('tel:+6281234567890')).toBe('tel:+6281234567890');
    });

    it('rejects javascript:, data:, vbscript:, file:, control-char, and malformed URLs', () => {
      expect(sanitizeEmailUrl('javascript:alert(1)')).toBeNull();
      expect(sanitizeEmailUrl('  JAVASCRIPT:alert(document.cookie)')).toBeNull();
      expect(sanitizeEmailUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
      expect(sanitizeEmailUrl('vbscript:msgbox(1)')).toBeNull();
      expect(sanitizeEmailUrl('file:///etc/passwd')).toBeNull();
      expect(sanitizeEmailUrl('https://pawsnora.com/\r\nBcc:evil@example.com')).toBeNull();
      expect(sanitizeEmailUrl('/relative/path')).toBeNull();
      expect(sanitizeEmailUrl('')).toBeNull();
      expect(sanitizeEmailUrl(undefined)).toBeNull();
    });

    it('omits CTA buttons and URLs from HTML and plain-text when javascript: URLs are supplied', () => {
      const { html, text } = buildActionEmailTemplate({
        heading: 'Uji keamanan tautan',
        body: 'Pastikan tautan berbahaya tidak dirender.',
        actionLabel: 'Tombol Berbahaya',
        actionUrl: 'javascript:alert(1)',
        secondaryActionLabel: 'Sekunder Berbahaya',
        secondaryActionUrl: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
        footnote: 'Pawsnora Security Test.',
      });

      expect(html).not.toContain('javascript:');
      expect(html).not.toContain('data:text/html');
      expect(html).not.toContain('Tombol Berbahaya');
      expect(html).not.toContain('Sekunder Berbahaya');
      expect(html).not.toContain('<a href=');
      expect(text).not.toContain('javascript:');
      expect(text).not.toContain('data:text/html');
      expect(text).not.toContain('Tombol Berbahaya');
    });
  });

  describe('formatting helpers', () => {
    it('formats IDR amounts and dates cleanly with safe fallbacks', () => {
      expect(formatEmailIdr(150000)).toBe('Rp 150.000');
      expect(formatEmailIdr('249900.0000')).toBe('Rp 249.900');
      expect(formatEmailIdr(-25000)).toBe('-Rp 25.000');
      expect(formatEmailIdr('invalid')).toBe('Rp 0');

      const formatted = formatEmailDateTime(new Date('2026-12-29T10:30:00.000Z'), 'Asia/Jakarta');
      expect(formatted).toContain('05:30 PM WIB');
      expect(formatEmailDateTime(new Date('2026-12-29T02:15:00.000Z'), 'Asia/Jakarta')).toContain(
        '09:15 AM WIB',
      );
      expect(formatEmailDateTime(new Date('2026-12-29T10:30:00.000Z'), 'Asia/Makassar')).toContain(
        '06:30 PM WITA',
      );
      expect(formatEmailDateTime(new Date('2026-12-29T10:30:00.000Z'), 'Invalid/Zone')).toContain(
        'WIB',
      );
    });
  });
});
