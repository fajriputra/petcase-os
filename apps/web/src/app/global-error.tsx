'use client';

/**
 * Fallback Root Error Boundary (5xx) Next.js App Router.
 * Mandiri (membawa <html>, <body>, serta animasi CSS/SVG inline) agar tetap tampil ramah
 * dengan ilustrasi kucing menguap Pawsnora bahkan jika RootLayout atau stylesheet gagal dimuat.
 */
export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <head>
        <title>Layanan Sedang Dipulihkan · Pawsnora</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{`
          * { box-sizing: border-box; }
          body {
            margin: 0;
            min-height: 100vh;
            background: #F5F2EA;
            color: #17211D;
            font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 24px 16px;
          }
          .card {
            width: 100%;
            max-width: 540px;
            background: #FFFFFF;
            border: 1px solid #DDD7C8;
            border-radius: 18px;
            overflow: hidden;
            box-shadow: 0 4px 20px rgba(23, 33, 29, 0.06);
            text-align: center;
          }
          .bar {
            height: 6px;
            background: linear-gradient(90deg, #C8501F, #9A5B05, #0F5C4B);
          }
          .inner { padding: 36px 28px 40px; }
          .pill {
            display: inline-block;
            background: #FBF0EA;
            color: #A94218;
            font-family: ui-monospace, Consolas, monospace;
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.06em;
            padding: 5px 12px;
            border-radius: 999px;
          }
          h1 {
            margin: 16px 0 10px;
            font-family: Georgia, "Palatino Linotype", serif;
            font-size: 26px;
            line-height: 1.25;
            color: #17211D;
          }
          p {
            margin: 0 auto;
            max-width: 420px;
            font-size: 14px;
            line-height: 1.65;
            color: #47524C;
          }
          .ref {
            display: inline-block;
            margin-top: 16px;
            padding: 4px 10px;
            border-radius: 8px;
            border: 1px solid #DDD7C8;
            background: #F5F2EA;
            font-family: ui-monospace, Consolas, monospace;
            font-size: 11px;
            color: #6E7A73;
          }
          .actions {
            margin-top: 26px;
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
            justify-content: center;
          }
          .btn-primary {
            border: 0;
            background: #0F5C4B;
            color: #FFFFFF;
            padding: 11px 18px;
            border-radius: 10px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
          }
          .btn-primary:hover { background: #0B4538; }
          .btn-secondary {
            display: inline-flex;
            align-items: center;
            text-decoration: none;
            border: 1px solid #C4BDAA;
            background: #FFFFFF;
            color: #17211D;
            padding: 10px 18px;
            border-radius: 10px;
            font-size: 14px;
            font-weight: 600;
          }
          .btn-secondary:hover { background: #ECE7DB; }
          @keyframes catYawnHead {
            0%, 36%, 74%, 100% { transform: translateY(0) rotate(0deg); }
            18% { transform: translateY(-2.5px) rotate(0deg); }
            52%, 62% { transform: translateY(-3.5px) rotate(-4deg); }
          }
          @keyframes catEyesOpen {
            0%, 24%, 32%, 37%, 76%, 100% { opacity: 1; }
            27%, 29%, 42%, 70% { opacity: 0; }
          }
          @keyframes catEyesClosed {
            0%, 24%, 32%, 37%, 76%, 100% { opacity: 0; }
            27%, 29%, 42%, 70% { opacity: 1; }
          }
          @keyframes catMouth {
            0%, 38%, 74%, 100% { opacity: 0; transform: scale(0.15); }
            48%, 64% { opacity: 1; transform: scale(1); }
          }
          @keyframes zFloat {
            0% { opacity: 0; transform: translateY(8px); }
            30%, 78% { opacity: 0.95; }
            100% { opacity: 0; transform: translateY(-14px); }
          }
          .cat-head { transform-box: fill-box; transform-origin: 50% 80%; animation: catYawnHead 5.6s ease-in-out infinite; }
          .cat-open { animation: catEyesOpen 5.6s linear infinite; }
          .cat-closed { animation: catEyesClosed 5.6s linear infinite; }
          .cat-mouth { transform-box: fill-box; transform-origin: center; animation: catMouth 5.6s ease-out infinite; }
          .z-float { animation: zFloat 2.8s ease-out infinite; }
          @media (prefers-reduced-motion: reduce) {
            .cat-head, .cat-open, .cat-closed, .cat-mouth, .z-float { animation: none !important; }
          }
        `}</style>
      </head>
      <body>
        <main className="card">
          <div className="bar" />
          <div className="inner">
            <div style={{ width: 220, height: 158, margin: '0 auto 10px' }} aria-hidden="true">
              <svg viewBox="0 0 260 185" fill="none" width="100%" height="100%">
                <ellipse cx="130" cy="100" rx="90" ry="72" fill="#FFF8E6" />
                <ellipse cx="130" cy="158" rx="80" ry="14" fill="#0F5C4B" />
                <ellipse cx="130" cy="153" rx="68" ry="10" fill="#1E8069" />
                <text
                  x="64"
                  y="54"
                  fill="#0F5C4B"
                  fontSize="16"
                  fontWeight="800"
                  fontFamily="Georgia, serif"
                  className="z-float"
                >
                  zZz
                </text>
                <g className="cat-head">
                  <path d="M84 88 L74 44 Q73 36 82 40 L110 62 Z" fill="#F29E4C" />
                  <path d="M87 79 L81 53 L103 67 Z" fill="#FFD9C0" />
                  <path d="M176 88 L186 44 Q187 36 178 40 L150 62 Z" fill="#F29E4C" />
                  <path d="M173 79 L179 53 L157 67 Z" fill="#FFD9C0" />
                  <path d="M70 144 C70 86 92 60 130 60 C168 60 190 86 190 144 Z" fill="#F5A962" />
                  <path
                    d="M122 61 L124 77 M130 60 L130 79 M138 61 L136 77"
                    stroke="#D1742C"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                  />
                  <ellipse cx="130" cy="116" rx="23" ry="16" fill="#FFF8EE" />
                  <ellipse cx="93" cy="109" rx="8" ry="4.4" fill="#F48FB1" fillOpacity="0.52" />
                  <ellipse cx="167" cy="109" rx="8" ry="4.4" fill="#F48FB1" fillOpacity="0.52" />
                  <path d="M125 107 L135 107 L130 112.5 Z" fill="#E56B6F" />
                  <path
                    d="M120 117 Q125 122 130 116 Q135 122 140 117"
                    stroke="#2C3A34"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <ellipse cx="82" cy="147" rx="16" ry="9.5" fill="#FFF8EE" stroke="#E59853" strokeWidth="2.2" />
                  <ellipse cx="178" cy="147" rx="16" ry="9.5" fill="#FFF8EE" stroke="#E59853" strokeWidth="2.2" />
                  <g className="cat-open">
                    <circle cx="107" cy="96" r="7" fill="#17211D" />
                    <circle cx="109.4" cy="93.4" r="2.5" fill="#FFFFFF" />
                    <circle cx="153" cy="96" r="7" fill="#17211D" />
                    <circle cx="155.4" cy="93.4" r="2.5" fill="#FFFFFF" />
                  </g>
                  <g className="cat-closed">
                    <path d="M98 97 Q107 88 116 97" stroke="#17211D" strokeWidth="3.3" strokeLinecap="round" />
                    <path d="M144 97 Q153 88 162 97" stroke="#17211D" strokeWidth="3.3" strokeLinecap="round" />
                  </g>
                  <g className="cat-mouth">
                    <ellipse cx="130" cy="122" rx="11.5" ry="11.5" fill="#881337" stroke="#2C3A34" strokeWidth="2" />
                    <ellipse cx="130" cy="127.5" rx="7.6" ry="5" fill="#FB7185" />
                  </g>
                </g>
              </svg>
            </div>
            <span className="pill">500 · LAYANAN SEDANG DIPULIHKAN</span>
            <h1>Sebentar ya, sistem kami sedang istirahat sejenak</h1>
            <p>
              Terjadi kendala sementara saat memuat layanan Pawsnora. Data Anda tetap aman — silakan
              muat ulang halaman atau kembali ke beranda.
            </p>
            {error?.digest && <div className="ref">Kode referensi: {error.digest}</div>}
            <div className="actions">
              <button type="button" className="btn-primary" onClick={() => reset()}>
                Coba Muat Ulang
              </button>
              <a href="/" className="btn-secondary">
                Kembali ke Beranda
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
