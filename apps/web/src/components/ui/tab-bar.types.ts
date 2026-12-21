export interface TabItem<T extends string = string> {
  readonly id: T;
  readonly label: string;
  readonly permission?: string | readonly string[];
  readonly entitlement?: string;
}

export interface TabBarProps<T extends string = string> {
  tabs: readonly TabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
}
