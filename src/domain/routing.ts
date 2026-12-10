import { AppMode, UserAccount } from './types';

export type FarmerSection = 'home' | 'farm' | 'ledger' | 'offers' | 'me';
export type LandownerSection = 'home' | 'land' | 'offers' | 'me';
export type CompanySection = 'home' | 'find-land' | 'offers' | 'orders' | 'profile';
export type AdminSection = 'console';

export interface ParsedRoute {
  mode: AppMode | 'admin';
  section: string;
  path: string;
  known: boolean;
}

const FARMER_SECTIONS: readonly FarmerSection[] = ['home', 'farm', 'ledger', 'offers', 'me'];
const LANDOWNER_SECTIONS: readonly LandownerSection[] = ['home', 'land', 'offers', 'me'];
const COMPANY_SECTIONS: readonly CompanySection[] = [
  'home',
  'find-land',
  'offers',
  'orders',
  'profile',
];

export function parseRoute(pathname: string): ParsedRoute {
  const pathOnly = pathname.split(/[?#]/)[0] || '/';
  const clean = pathOnly.replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean);

  if (parts.length === 0) {
    return { mode: 'farmer', section: 'home', path: '/farmer/home', known: false };
  }

  const head = parts[0];
  const rawSub = parts[1] || '';

  if (head === 'farmer') {
    const normalizedSub =
      rawSub === 'market'
        ? 'ledger'
        : rawSub === 'find-land' || rawSub === 'land-offers'
          ? 'offers'
          : rawSub === 'tools'
            ? 'farm'
            : rawSub;
    const section = (FARMER_SECTIONS as readonly string[]).includes(normalizedSub)
      ? normalizedSub
      : 'home';
    return { mode: 'farmer', section, path: `/farmer/${section}`, known: true };
  }

  if (head === 'owner' || head === 'landowner') {
    const normalizedSub =
      rawSub === 'messages'
        ? 'offers'
        : rawSub === 'offer-wizard'
          ? 'land'
          : rawSub;
    const section = (LANDOWNER_SECTIONS as readonly string[]).includes(normalizedSub)
      ? normalizedSub
      : 'home';
    return { mode: 'landowner', section, path: `/landowner/${section}`, known: true };
  }

  if (head === 'company') {
    const normalizedSub =
      rawSub === 'overview'
        ? 'home'
        : rawSub === 'discover'
          ? 'find-land'
          : rawSub === 'deals' || rawSub === 'messages'
            ? 'offers'
            : rawSub === 'procurement'
              ? 'orders'
              : rawSub === 'verification' || rawSub === 'me'
                ? 'profile'
                : rawSub;
    const section = (COMPANY_SECTIONS as readonly string[]).includes(normalizedSub)
      ? normalizedSub
      : 'home';
    return { mode: 'company', section, path: `/company/${section}`, known: true };
  }

  if (head === 'admin' || head === 'system') {
    return {
      mode: 'admin',
      section: 'console',
      path: '/system',
      known: true,
    };
  }

  return { mode: 'farmer', section: 'home', path: '/farmer/home', known: false };
}

export function getDefaultRouteForMode(mode: AppMode, _isCompanyVerified = true): string {
  if (mode === 'landowner') return '/landowner/home';
  if (mode === 'company') return '/company/home';
  return '/farmer/home';
}

export type RouteGuardResult =
  | { status: 'allow' }
  | { status: 'needs_auth' }
  | { status: 'admin_forbidden' }
  | { status: 'add_mode'; missingMode: AppMode };

export function evaluateRouteGuard(
  route: ParsedRoute,
  user: UserAccount | null,
  _isCompanyVerified = true
): RouteGuardResult {
  if (!user) return { status: 'needs_auth' };

  if (route.mode === 'admin') {
    if (!user.isOwner && !user.isAdmin) return { status: 'admin_forbidden' };
    return { status: 'allow' };
  }

  if (!user.modes.includes(route.mode)) {
    return { status: 'add_mode', missingMode: route.mode };
  }

  return { status: 'allow' };
}
