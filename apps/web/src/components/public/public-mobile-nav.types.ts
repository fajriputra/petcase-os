export interface PublicMobileBottomNavProps {
  workspaceHref: string;
  workspaceShortLabel: string;
  isBusinessOrPlatform: boolean;
}

export interface PublicBottomNavBuildInput {
  pathname: string;
  workspaceHref: string;
  workspaceShortLabel: string;
  isBusinessOrPlatform: boolean;
}

export interface PublicMobileMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  isLoggedIn: boolean;
  workspaceHref: string;
  workspaceLabel: string;
  isLoggingOut: boolean;
  onLogout: () => void;
}
