# Pawsnora Local Device Bridge

Layanan pendamping ringan (*zero-dependency* Node.js ≥ 20) untuk dipasang di PC kasir atau komputer server lokal LAN klinik hewan agar Pawsnora Cloud dapat berkomunikasi langsung dengan perangkat fisik & alat medis lokal.

## Perangkat yang Didukung
1. **Printer Struk Thermal ESC/POS 58mm / 80mm + Laci Kasir RJ-11** (`POST http://127.0.0.1:18920/print/escpos`)
2. **Printer Label Etiket Obat & Tabung Lab ZPL / TSPL** (`POST http://127.0.0.1:18920/print/raw-label`)
3. **Lab Analyzer HL7 v2 (MLLP TCP)** — default port `2575` (Mindray BC-2800Vet, IDEXX, Fujifilm, dll.)
4. **Radiologi USG / X-Ray DICOM Webhook** (`POST http://127.0.0.1:18920/dicom/study-webhook` untuk Orthanc / PACS lokal)

## Cara Menjalankan di PC Klinik
1. Masuk ke Dashboard Pawsnora → **Pengaturan → Perangkat & Alat Cabang**.
2. Klik **Buat Token Bridge LAN**, lalu salin cuplikan konfigurasi lingkungan (`.env`).
3. Jalankan perintah berikut pada direktori `apps/device-bridge`:

```bash
PAWSNORA_API_BASE_URL=https://api.pawsnora.com/api/v1 \
PAWSNORA_ORG_ID=<UUID-ORG-ANDA> \
PAWSNORA_BRIDGE_TOKEN=pnb_... \
node src/index.mjs
```

4. Verifikasi status online pada `http://127.0.0.1:18920/health` — lampu indikator Bridge di Dashboard Pawsnora otomatis berubah menjadi **Online**.
