export interface TapInfoPopoverProps {
  /** Teks penuh yang ditampilkan di dalam popover saat diketuk/diklik */
  text: string;
  /** Label judul opsional di bagian atas popover */
  label?: string;
  /** Jumlah baris maksimum sebelum dipotong pada tampilan pemicu (default: 1) */
  clampLines?: 1 | 2 | 3;
  /** Tampilkan tombol Salin satu ketukan di dalam popover */
  copyable?: boolean;
  /** Gaya font monospace untuk ID, URL, atau kode teknis */
  mono?: boolean;
  className?: string;
}
