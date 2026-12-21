export function defaultPlanCodeForBusinessType(businessType: string): string {
  switch (businessType) {
    case 'PETSHOP':
      return 'PETSHOP_STARTER';
    case 'ANIMAL_HOSPITAL':
    case 'MIXED':
      return 'HOSPITAL_ENTERPRISE';
    default:
      return 'CLINIC_PRO';
  }
}
