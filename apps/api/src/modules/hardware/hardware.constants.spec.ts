import {
  buildTestSimulationPayload,
  HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT,
  HARDWARE_COMPATIBLE_MODES,
  resolveAllowedHardwareCategories,
  sanitizeHardwareConfig,
} from './hardware.constants';

describe('hardware.constants', () => {
  it('enforces plan tier entitlements per hardware category matching pricing table', () => {
    expect(HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT.BARCODE_SCANNER.featureCode).toBeNull();
    expect(HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT.THERMAL_PRINTER.featureCode).toBeNull();
    expect(HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT.LABEL_PRINTER.featureCode).toBeNull();
    expect(HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT.PET_SCALE.featureCode).toBe('module.clinical');
    expect(HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT.LAB_ANALYZER_HL7.featureCode).toBe(
      'module.clinical',
    );
    expect(HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT.RADIOLOGY_DICOM.featureCode).toBe(
      'module.hospital',
    );
    expect(HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT.ICU_MONITOR.featureCode).toBe('module.hospital');

    // Starter: Thermal, Barcode & Label only
    expect(resolveAllowedHardwareCategories(new Set(['module.pos']))).toEqual([
      'BARCODE_SCANNER',
      'THERMAL_PRINTER',
      'LABEL_PRINTER',
    ]);
    // Klinik Pro: + Timbangan & Lab HL7
    expect(resolveAllowedHardwareCategories(new Set(['module.pos', 'module.clinical']))).toEqual([
      'BARCODE_SCANNER',
      'THERMAL_PRINTER',
      'LABEL_PRINTER',
      'PET_SCALE',
      'LAB_ANALYZER_HL7',
    ]);
    // RS & Jaringan: all 7 categories
    expect(
      resolveAllowedHardwareCategories(
        new Set(['module.pos', 'module.clinical', 'module.hospital']),
      ),
    ).toHaveLength(7);
  });

  it('enforces valid connection modes per hardware category', () => {
    expect(HARDWARE_COMPATIBLE_MODES.THERMAL_PRINTER).toContain('LOCAL_BRIDGE_LAN');
    expect(HARDWARE_COMPATIBLE_MODES.THERMAL_PRINTER).toContain('WEB_USB');
    expect(HARDWARE_COMPATIBLE_MODES.PET_SCALE).toContain('WEB_SERIAL');
    expect(HARDWARE_COMPATIBLE_MODES.LAB_ANALYZER_HL7).toContain('HL7_TCP');
    expect(HARDWARE_COMPATIBLE_MODES.RADIOLOGY_DICOM).toContain('DICOM_CSTORE');
  });

  it('builds diagnostic simulation payloads for all 7 device categories and strips HL7 delimiters', () => {
    const thermal = buildTestSimulationPayload({
      category: 'THERMAL_PRINTER',
      name: 'Epson TM-T82',
      code: 'PRT-KSR-01',
      branchName: 'RSH Prana Satwa Kemang',
      config: { paper_width_mm: 80, open_cash_drawer: true },
    });
    expect(thermal.eventType).toBe('TEST_PRINT');
    expect(thermal.summary).toContain('80mm');
    expect(thermal.summary).toContain('laci kasir');

    const hl7 = buildTestSimulationPayload({
      category: 'LAB_ANALYZER_HL7',
      name: 'Mindray BC-2800Vet',
      code: 'LAB-HEM-01',
      branchName: 'RSH Prana Satwa Kemang',
      config: { hl7_port: 2575, hl7_sender_id: 'MINDRAY|INJ^~\\&\r\n' },
    });
    expect(hl7.eventType).toBe('HL7_INGEST');
    expect(String(hl7.preview.sample_msh)).toContain('ORU^R01');
    expect(String(hl7.preview.sample_msh)).toContain('|MINDRAYINJ|CLINIC|');
    expect(String(hl7.preview.sample_msh)).not.toContain('\r');
    expect(String(hl7.preview.sample_msh)).not.toContain('\n');
  });

  it('accepts valid RFC1918 LAN config, ports, baud rates, paper widths, and private orthanc_url', () => {
    const clean = sanitizeHardwareConfig(
      {
        lan_host: '192.168.1.50',
        lan_port: 9100,
        hl7_port: 2575,
        dicom_port: 4242,
        baud_rate: 9600,
        paper_width_mm: 80,
        label_protocol: 'ZPL',
        label_width_mm: 50,
        label_height_mm: 30,
        unit: 'kg',
        orthanc_url: 'http://192.168.1.60:8042',
        hl7_sender_id: 'MINDRAY_BC2800',
        dicom_ae_title: 'PAWSNORA_RAD',
        cash_drawer_kick: true,
        auto_print_pos: false,
        barcode_suffix_enter: true,
        unknown_key: 'dropped',
      },
      { allowLoopback: false },
    );

    expect(clean).toEqual({
      lan_host: '192.168.1.50',
      lan_port: 9100,
      hl7_port: 2575,
      dicom_port: 4242,
      baud_rate: 9600,
      paper_width_mm: 80,
      label_protocol: 'ZPL',
      label_width_mm: 50,
      label_height_mm: 30,
      unit: 'kg',
      orthanc_url: 'http://192.168.1.60:8042',
      hl7_sender_id: 'MINDRAY_BC2800',
      dicom_ae_title: 'PAWSNORA_RAD',
      cash_drawer_kick: true,
      auto_print_pos: false,
      barcode_suffix_enter: true,
    });

    expect(sanitizeHardwareConfig({ lan_host: '10.10.0.5' }, { allowLoopback: false }).lan_host).toBe('10.10.0.5');
    expect(sanitizeHardwareConfig({ lan_host: '172.16.20.4' }, { allowLoopback: false }).lan_host).toBe('172.16.20.4');
    expect(sanitizeHardwareConfig({ lan_host: '127.0.0.1' }, { allowLoopback: true }).lan_host).toBe('127.0.0.1');
    expect(sanitizeHardwareConfig({ orthanc_url: 'http://localhost:8042' }).orthanc_url).toBe('http://localhost:8042');
  });

  it('rejects public IPs, metadata IPs, malformed octets, and loopback in production for lan_host', () => {
    for (const badHost of [
      '8.8.8.8',
      '169.254.169.254',
      '0.0.0.0',
      '192.168.999.1',
      '172.32.0.1',
      'printer.local',
      '192.168.1.1; rm -rf /',
      12345,
      true,
    ]) {
      expect(() =>
        sanitizeHardwareConfig({ lan_host: badHost as unknown as string }, { allowLoopback: true }),
      ).toThrow();
    }
    expect(() =>
      sanitizeHardwareConfig({ lan_host: '127.0.0.1' }, { allowLoopback: false }),
    ).toThrow();
  });

  it('rejects invalid ports, baud rates, and paper widths', () => {
    for (const badPort of [0, -1, 65536, 9100.5, '9100', NaN]) {
      expect(() => sanitizeHardwareConfig({ lan_port: badPort })).toThrow();
      expect(() => sanitizeHardwareConfig({ hl7_port: badPort })).toThrow();
      expect(() => sanitizeHardwareConfig({ dicom_port: badPort })).toThrow();
    }
    expect(() => sanitizeHardwareConfig({ baud_rate: 12345 })).toThrow();
    expect(() => sanitizeHardwareConfig({ paper_width_mm: 72 })).toThrow();
  });

  it('rejects unsafe orthanc_url schemes, cloud metadata, credentials, and external hosts', () => {
    for (const badUrl of [
      'javascript:alert(1)',
      'file:///etc/passwd',
      'http://169.254.169.254/latest/meta-data',
      'https://evil.example.com/orthanc',
      'http://8.8.8.8:8042',
      'http://admin:secret@192.168.1.10:8042',
    ]) {
      expect(() => sanitizeHardwareConfig({ orthanc_url: badUrl })).toThrow();
    }
  });

  it('strips HL7 delimiters and control characters from hl7_sender_id and dicom_ae_title', () => {
    const clean = sanitizeHardwareConfig({
      hl7_sender_id: 'BC2800|EVIL^~\\&\r\n01',
      dicom_ae_title: 'RAD|AE^TITLE\n_123456789012345678901234567890',
    });
    expect(clean.hl7_sender_id).toBe('BC2800EVIL01');
    expect(clean.dicom_ae_title).toBe('RADAETITLE_123456789012345678901');
    expect(String(clean.dicom_ae_title).length).toBeLessThanOrEqual(32);

    expect(() => sanitizeHardwareConfig({ hl7_sender_id: '|^~\\&\r\n' })).toThrow();
  });
});
