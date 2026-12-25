export interface LegalConsentCheckboxProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | null;
  contextLabel?: string;
  className?: string;
}
