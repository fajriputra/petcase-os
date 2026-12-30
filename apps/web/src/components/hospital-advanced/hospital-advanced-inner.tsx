'use client';

import { BloodBankPanel } from './blood-bank-panel';
import { EquipmentCalibrationPanel } from './equipment-calibration-panel';
import { Hl7IngestPanel } from './hl7-ingest-panel';
import type { HospitalAdvancedInnerProps } from './hospital-advanced.types';
import { IcuLogsPanel } from './icu-logs-panel';
import { ImagingStudiesPanel } from './imaging-studies-panel';

export function HospitalAdvancedInner({
  orgId,
  branchId,
  canManage,
  section = 'blood',
}: HospitalAdvancedInnerProps) {
  return (
    <div className="space-y-6">
      {section === 'blood' && (
        <BloodBankPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {section === 'icu' && (
        <IcuLogsPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {section === 'equipment' && (
        <EquipmentCalibrationPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {section === 'imaging' && (
        <ImagingStudiesPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {section === 'hl7' && (
        <Hl7IngestPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
    </div>
  );
}
