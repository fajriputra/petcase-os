'use client';

import { cn } from '@/lib/cn';

/**
 * Ilustrasi anabul interaktif untuk halaman 404 (Halaman Tidak Ditemukan).
 * Mengadaptasi karakter Shiba/Corgi Pawsnora dari aplikasi mobile:
 * ekor mengibas riang, mata berkedip alami, telinga sesekali bergerak,
 * kaca pembesar menyapu jejak kaki anabul, dan tanda tanya melayang lembut.
 */
export function AnimatedLostPuppyScene({
  size = 'lg',
  className,
}: {
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const dims = size === 'sm' ? 'h-32 w-44' : 'h-48 w-64 sm:h-52 sm:w-72';

  return (
    <div
      className={cn('relative mx-auto flex items-center justify-center select-none', dims, className)}
      aria-hidden="true"
    >
      <svg viewBox="0 0 260 185" fill="none" className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id="p404Halo" x1="40" y1="16" x2="220" y2="170" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D0E5DC" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#FBF0EA" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="p404Fur" x1="88" y1="36" x2="172" y2="148" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5A65B" />
            <stop offset="100%" stopColor="#D97236" />
          </linearGradient>
          <linearGradient id="p404Glass" x1="165" y1="88" x2="205" y2="128" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EAF3EF" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.55" />
          </linearGradient>
        </defs>

        {/* Latar belakang halo hangat + bayangan lembut */}
        <ellipse cx="130" cy="100" rx="92" ry="74" fill="url(#p404Halo)" />
        <ellipse cx="130" cy="162" rx="74" ry="10" fill="#17211D" fillOpacity="0.08" />

        {/* Jejak kaki anabul di sekitar latar */}
        <g fill="#0F5C4B" fillOpacity="0.18">
          <g transform="translate(36 122) rotate(-18)">
            <ellipse cx="0" cy="4" rx="5.5" ry="4.5" />
            <circle cx="-5.5" cy="-3" r="2.2" />
            <circle cx="-1.8" cy="-5.2" r="2.2" />
            <circle cx="2.5" cy="-5" r="2.2" />
            <circle cx="5.8" cy="-2.4" r="2" />
          </g>
          <g transform="translate(56 146) rotate(10)">
            <ellipse cx="0" cy="4" rx="4.5" ry="3.7" />
            <circle cx="-4.6" cy="-2.4" r="1.8" />
            <circle cx="-1.5" cy="-4.3" r="1.8" />
            <circle cx="2" cy="-4.2" r="1.8" />
            <circle cx="4.8" cy="-2" r="1.7" />
          </g>
          <g transform="translate(216 140) rotate(22)">
            <ellipse cx="0" cy="4" rx="5" ry="4" />
            <circle cx="-5" cy="-2.6" r="2" />
            <circle cx="-1.6" cy="-4.7" r="2" />
            <circle cx="2.2" cy="-4.5" r="2" />
            <circle cx="5.2" cy="-2.2" r="1.8" />
          </g>
        </g>

        {/* Tanda tanya melayang lembut */}
        <g className="pawsnora-float-up">
          <circle cx="64" cy="46" r="14" fill="#FFFFFF" stroke="#DDD7C8" strokeWidth="1.5" />
          <text
            x="64"
            y="52"
            textAnchor="middle"
            fill="#C8501F"
            fontSize="16"
            fontWeight="800"
            fontFamily="Georgia, serif"
          >
            ?
          </text>
        </g>
        <g className="pawsnora-float-up-delayed">
          <circle cx="198" cy="42" r="11" fill="#FFF8E6" stroke="#E6C78A" strokeWidth="1.4" />
          <text
            x="198"
            y="47"
            textAnchor="middle"
            fill="#9A5B05"
            fontSize="13"
            fontWeight="800"
            fontFamily="Georgia, serif"
          >
            ?
          </text>
        </g>

        {/* Tubuh & Kepala Shiba/Corgi bernapas lembut */}
        <g className="pawsnora-pet-breath">
          {/* Ekor mengibas riang di belakang kanan */}
          <g className="pawsnora-tail-wag">
            <path
              d="M158 138 Q186 130 190 105 Q179 110 171 121 Q162 128 154 132 Z"
              fill="#E58946"
            />
            <circle cx="189" cy="107" r="5" fill="#FFF8EE" />
          </g>

          {/* Badan duduk mungil */}
          <ellipse cx="128" cy="134" rx="34" ry="26" fill="url(#p404Fur)" />
          <ellipse cx="128" cy="138" rx="20" ry="18" fill="#FFF8EE" />

          {/* Kaki depan */}
          <ellipse cx="110" cy="154" rx="11" ry="7.5" fill="#FFF8EE" stroke="#E59853" strokeWidth="1.8" />
          <ellipse cx="146" cy="154" rx="11" ry="7.5" fill="#FFF8EE" stroke="#E59853" strokeWidth="1.8" />

          {/* Kalung hijau forest & liontin paw emas */}
          <path d="M104 114 Q128 124 152 114 L149 122 Q128 131 107 122 Z" fill="#0F5C4B" />
          <circle cx="128" cy="126" r="7.5" fill="#F59E0B" stroke="#FFF8EE" strokeWidth="1.8" />
          <circle cx="128" cy="127.4" r="2.4" fill="#06201A" />
          <circle cx="125.2" cy="124.2" r="1.2" fill="#06201A" />
          <circle cx="128" cy="123.3" r="1.2" fill="#06201A" />
          <circle cx="130.8" cy="124.2" r="1.2" fill="#06201A" />

          {/* Telinga kiri (bergerak halus) & telinga kanan */}
          <g className="pawsnora-ear-twitch">
            <path d="M97 78 L90 42 Q89 35 97 38 L119 56 Z" fill="url(#p404Fur)" />
            <path d="M100 70 L96 49 L113 60 Z" fill="#FDE2C8" />
          </g>
          <path d="M159 78 L166 42 Q167 35 159 38 L137 56 Z" fill="url(#p404Fur)" />
          <path d="M156 70 L160 49 L143 60 Z" fill="#FDE2C8" />

          {/* Kepala */}
          <ellipse cx="128" cy="84" rx="36" ry="31" fill="url(#p404Fur)" />
          {/* Topeng pipi krem Shiba */}
          <path
            d="M96 89 Q97 115 128 115 Q159 115 160 89 Q146 82 137 89 Q128 80 119 89 Q110 82 96 89 Z"
            fill="#FFF8EE"
          />
          {/* Alis bulu krem */}
          <ellipse cx="113" cy="72" rx="4.6" ry="2.6" fill="#FFF3E0" />
          <ellipse cx="143" cy="72" rx="4.6" ry="2.6" fill="#FFF3E0" />
          {/* Pipi merona */}
          <ellipse cx="104" cy="91" rx="5.8" ry="3.4" fill="#F8A195" fillOpacity="0.55" />
          <ellipse cx="152" cy="91" rx="5.8" ry="3.4" fill="#F8A195" fillOpacity="0.55" />

          {/* Mata berkedip alami */}
          <g className="pawsnora-eye-blink">
            <circle cx="113" cy="82" r="5" fill="#17211D" />
            <circle cx="114.8" cy="80.2" r="1.8" fill="#FFFFFF" />
            <circle cx="143" cy="82" r="5" fill="#17211D" />
            <circle cx="144.8" cy="80.2" r="1.8" fill="#FFFFFF" />
          </g>

          {/* Hidung & ekspresi penasaran ramah */}
          <ellipse cx="128" cy="91" rx="5.8" ry="4.2" fill="#17211D" />
          <circle cx="126.4" cy="89.6" r="1.3" fill="#FFFFFF" fillOpacity="0.55" />
          <path
            d="M120 98.5 Q124 103.5 128 97.5 Q132 103.5 136 98.5"
            stroke="#2D3833"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path d="M124.5 100 Q128 107.5 131.5 100 Z" fill="#F47280" />
        </g>

        {/* Kaca pembesar detektif menyapu lembut mencari jejak */}
        <g className="pawsnora-magnify-scan">
          <line
            x1="173"
            y1="125"
            x2="156"
            y2="142"
            stroke="#0B4538"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <line
            x1="173"
            y1="125"
            x2="156"
            y2="142"
            stroke="#1E8069"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="187" cy="111" r="20" fill="url(#p404Glass)" stroke="#0F5C4B" strokeWidth="4.2" />
          {/* Pantulan kaca */}
          <path
            d="M177 103 Q182 97 191 98"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Jejak paw kecil di dalam lensa */}
          <g transform="translate(188 113)" fill="#C8501F" fillOpacity="0.72">
            <ellipse cx="0" cy="3" rx="4.2" ry="3.4" />
            <circle cx="-4.2" cy="-2.2" r="1.7" />
            <circle cx="-1.3" cy="-4" r="1.7" />
            <circle cx="1.8" cy="-3.9" r="1.7" />
            <circle cx="4.4" cy="-1.9" r="1.6" />
          </g>
        </g>
      </svg>
    </div>
  );
}

/**
 * Ilustrasi anabul interaktif untuk halaman 5xx (Gangguan Server / Layanan Sementara).
 * Mengadaptasi karakter Kucing Oren Menguap & Hati-Paw Berdenyut dari aplikasi mobile:
 * kepala bernapas lembut & miring, mata berkedip lalu terpejam bahagia saat menguap lebar,
 * disertai huruf "zZz", kilau bintang melayang, dan emblem hati-paw berdenyut.
 */
export function AnimatedRestingCatScene({
  size = 'lg',
  className,
}: {
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const dims = size === 'sm' ? 'h-32 w-44' : 'h-48 w-64 sm:h-52 sm:w-72';

  return (
    <div
      className={cn('relative mx-auto flex items-center justify-center select-none', dims, className)}
      aria-hidden="true"
    >
      <svg viewBox="0 0 260 185" fill="none" className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id="p5xxHalo" x1="36" y1="20" x2="224" y2="168" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF8E6" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#FBF0EA" stopOpacity="0.9" />
          </linearGradient>
        </defs>

        {/* Latar halo hangat & bantal istirahat */}
        <ellipse cx="130" cy="100" rx="92" ry="74" fill="url(#p5xxHalo)" />
        <ellipse cx="130" cy="158" rx="82" ry="15" fill="#0F5C4B" />
        <ellipse cx="130" cy="153" rx="70" ry="10.5" fill="#1E8069" />

        {/* Huruf zZz & kilau melayang saat kucing menguap */}
        <g className="pawsnora-float-up">
          <text
            x="64"
            y="54"
            fill="#0F5C4B"
            fontSize="16"
            fontWeight="800"
            fontFamily="Georgia, serif"
          >
            zZz
          </text>
        </g>
        <g className="pawsnora-float-up-delayed">
          <path
            d="M196 34 Q198 44 208 46 Q198 48 196 58 Q194 48 184 46 Q194 44 196 34 Z"
            fill="#F59E0B"
          />
        </g>

        {/* Emblem hati-paw berdenyut di kanan bawah (tanda sedang dipulihkan dengan penuh perhatian) */}
        <g className="pawsnora-heart-beat">
          <circle cx="204" cy="116" r="22" fill="#FEF3F2" stroke="#FEE4E2" strokeWidth="2" />
          <path
            d="M204 129 C204 129 191 121.2 191 112.2 C191 107.6 194.5 104.5 198.6 104.5 C201.2 104.5 203 106 204 107.8 C205 106 206.8 104.5 209.4 104.5 C213.5 104.5 217 107.6 217 112.2 C217 121.2 204 129 204 129 Z"
            fill="#C8501F"
          />
          <ellipse cx="204" cy="118.2" rx="4.5" ry="3.7" fill="#FFFFFF" />
          <circle cx="199.5" cy="113" r="1.7" fill="#FFFFFF" />
          <circle cx="202.5" cy="111.1" r="1.8" fill="#FFFFFF" />
          <circle cx="205.8" cy="111.1" r="1.8" fill="#FFFFFF" />
          <circle cx="208.6" cy="113.1" r="1.7" fill="#FFFFFF" />
        </g>

        {/* Kucing Oren Menguap (identik dengan AnimatedYawningCat di Mobile App) */}
        <g className="pawsnora-cat-head-yawn">
          {/* Telinga */}
          <path d="M84 88 L74 44 Q73 36 82 40 L110 62 Z" fill="#F29E4C" />
          <path d="M87 79 L81 53 L103 67 Z" fill="#FFD9C0" />
          <path d="M176 88 L186 44 Q187 36 178 40 L150 62 Z" fill="#F29E4C" />
          <path d="M173 79 L179 53 L157 67 Z" fill="#FFD9C0" />

          {/* Kepala & bahu */}
          <path d="M70 144 C70 86 92 60 130 60 C168 60 190 86 190 144 Z" fill="#F5A962" />
          {/* Garis belang kucing oren */}
          <path
            d="M122 61 L124 77 M130 60 L130 79 M138 61 L136 77"
            stroke="#D1742C"
            strokeWidth="3.6"
            strokeLinecap="round"
          />

          {/* Moncong krem */}
          <ellipse cx="130" cy="116" rx="23" ry="16" fill="#FFF8EE" />
          {/* Pipi merona */}
          <ellipse cx="93" cy="109" rx="8" ry="4.4" fill="#F48FB1" fillOpacity="0.52" />
          <ellipse cx="167" cy="109" rx="8" ry="4.4" fill="#F48FB1" fillOpacity="0.52" />
          {/* Hidung */}
          <path d="M125 107 L135 107 L130 112.5 Z" fill="#E56B6F" />
          {/* Senyum normal */}
          <path
            d="M120 117 Q125 122 130 116 Q135 122 140 117"
            stroke="#2C3A34"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Kumis */}
          <path
            d="M66 104 L88 107 M63 113 L86 112 M194 104 L172 107 M197 113 L174 112"
            stroke="#B96A2B"
            strokeWidth="2.1"
            strokeLinecap="round"
          />

          {/* Pita stetoskop dokter hewan kecil di leher */}
          <path
            d="M96 141 Q130 154 164 141"
            stroke="#0F5C4B"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <circle cx="130" cy="148" r="6" fill="#FFFFFF" stroke="#0F5C4B" strokeWidth="2.5" />
          <circle cx="130" cy="148" r="2.2" fill="#1E8069" />

          {/* Kaki depan memegang bantal */}
          <ellipse cx="82" cy="147" rx="16" ry="9.5" fill="#FFF8EE" stroke="#E59853" strokeWidth="2.2" />
          <path
            d="M77 150 L77 143 M82 150 L82 142 M87 150 L87 143"
            stroke="#E59853"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <ellipse cx="178" cy="147" rx="16" ry="9.5" fill="#FFF8EE" stroke="#E59853" strokeWidth="2.2" />
          <path
            d="M173 150 L173 143 M178 150 L178 142 M183 150 L183 143"
            stroke="#E59853"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Layer mata terbuka */}
          <g className="pawsnora-cat-eyes-open">
            <circle cx="107" cy="96" r="7" fill="#17211D" />
            <circle cx="109.4" cy="93.4" r="2.5" fill="#FFFFFF" />
            <circle cx="153" cy="96" r="7" fill="#17211D" />
            <circle cx="155.4" cy="93.4" r="2.5" fill="#FFFFFF" />
          </g>

          {/* Layer mata terpejam bahagia (saat kedip & menguap) */}
          <g className="pawsnora-cat-eyes-closed">
            <path d="M98 97 Q107 88 116 97" stroke="#17211D" strokeWidth="3.3" strokeLinecap="round" />
            <path d="M144 97 Q153 88 162 97" stroke="#17211D" strokeWidth="3.3" strokeLinecap="round" />
          </g>

          {/* Layer mulut menguap lebar + lidah merah muda + taring mungil */}
          <g className="pawsnora-cat-mouth-yawn">
            <ellipse cx="130" cy="122" rx="11.5" ry="11.5" fill="#881337" stroke="#2C3A34" strokeWidth="2" />
            <ellipse cx="130" cy="127.5" rx="7.6" ry="5" fill="#FB7185" />
            <path d="M124.2 114 L126.4 118.4 L128.4 113.6 Z" fill="#FFFFFF" />
            <path d="M131.6 113.6 L133.6 118.4 L135.8 114 Z" fill="#FFFFFF" />
          </g>
        </g>
      </svg>
    </div>
  );
}
