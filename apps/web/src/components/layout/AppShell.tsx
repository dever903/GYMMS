'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Receipt,
  ShieldCheck,
  UserCheck,
  Smartphone,
  LogOut,
  X,
  Dumbbell,
  MessageSquarePlus,
  Settings,
  Bell,
  ChevronDown,
  User as UserIcon,
  Phone,
  MessageCircle,
  Wallet,
  KeyRound,
  History,
  Trash2,
  ArrowLeft,
  Clock,
  CheckCircle2,
  Globe,
  MoreHorizontal,
  Fingerprint,
  Menu,
  LucideIcon,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useAuth, UserRole, getFirstAllowedRoute, hasModulePermission } from '@/lib/auth-context';
import { useMotionPrefs, useScrollProgress } from '@/lib/motion-prefs';
import { useNavHistory } from '@/lib/nav-history';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { Avatar } from '@/components/ui/Avatar';
import { GlobalMemberSearch } from '@/components/dashboard/GlobalMemberSearch';
import { prepareWebsiteBuilderHandoff } from '@/lib/api';
import { InstallAppButton } from '@/components/pwa/PwaInstallPrompt';
import { MemberSearchResult } from '@/types/dashboard';

interface NavItem {
  label: string;
  shortLabel?: string;
  href: string;
  icon: LucideIcon;
  roles?: UserRole[];
  permissionModule?: string;
  newTab?: boolean;
  desktopOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'ACCOUNTANT'],
    permissionModule: 'dashboard',
  },
  {
    label: 'Members',
    shortLabel: 'Members',
    href: '/members',
    icon: Users,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER'],
    permissionModule: 'members',
  },
  {
    label: 'Currently Running',
    shortLabel: 'Running',
    href: '/running-members',
    icon: CheckCircle2,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER'],
    permissionModule: 'members',
  },
  {
    label: 'Expired Members',
    shortLabel: 'Expired',
    href: '/expired-members',
    icon: Clock,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER'],
    permissionModule: 'members',
  },
  {
    label: 'Plans',
    href: '/plans',
    icon: CreditCard,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER'],
    permissionModule: 'plans',
  },
  {
    label: 'Payments',
    href: '/billing',
    icon: Receipt,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'ACCOUNTANT'],
    permissionModule: 'payments',
  },
  {
    label: 'Spend',
    href: '/spend',
    icon: Wallet,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT'],
    permissionModule: 'spend',
  },
  {
    label: 'Enquiries',
    href: '/enquiries',
    icon: MessageSquarePlus,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST'],
    permissionModule: 'enquiries',
  },
  {
    label: 'Trainers',
    href: '/trainers',
    icon: UserCheck,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER', 'TRAINER'],
    permissionModule: 'trainers',
  },
  {
    label: 'Biometric',
    href: '/biometric',
    icon: Fingerprint,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST'],
    permissionModule: 'biometric',
  },
  {
    label: 'Staff & Access',
    href: '/staff-access',
    icon: KeyRound,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER'],
    permissionModule: 'staffAccess',
  },
  {
    label: 'Activity Log',
    href: '/activity-log',
    icon: History,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER'],
    permissionModule: 'activityLog',
  },
  {
    label: 'Recycle Bin',
    href: '/recycle-bin',
    icon: Trash2,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER'],
    permissionModule: 'recycleBin',
  },
  {
    label: 'Settings',
    href: '/settings',
    icon: Settings,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER'],
    permissionModule: 'settings',
  },
  {
    label: 'Website Builder',
    href: '/website-builder',
    icon: Globe,
    roles: ['GYM_OWNER', 'BRANCH_MANAGER'],
    permissionModule: 'settings',
    newTab: true,
    desktopOnly: true,
  },
  {
    label: 'Super admin',
    href: '/admin',
    icon: ShieldCheck,
    roles: ['SUPER_ADMIN'],
  },
  {
    label: 'Member portal',
    href: '/portal',
    icon: Smartphone,
    roles: ['MEMBER'],
  },
];

export interface HeaderNotification {
  id: string;
  title: string;
  description?: string;
  message?: string;
  type: string;
  memberId?: string;
  fullName?: string;
  photoUrl?: string | null;
  phone?: string;
  planName?: string;
  endDate?: string;
  dueAmount?: number;
  daysLeft?: number;
  callUrl?: string;
  whatsappUrl?: string;
}

interface AppShellProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  notifications?: HeaderNotification[];
  onRefreshNotifications?: () => void;
  onOpenSettings?: () => void;
  onQuickRenew?: (member: MemberSearchResult) => void;
  onQuickCollectDue?: (member: MemberSearchResult) => void;
  children: React.ReactNode;
}

export function AppShell({
  title,
  subtitle,
  actions,
  notifications = [],
  onOpenSettings,
  onQuickRenew,
  onQuickCollectDue,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { goBack } = useNavHistory();
  const { user, logout, loading } = useAuth();
  const { reduceAnimations, toggleReduceAnimations } = useMotionPrefs();
  const prefersReduced = useReducedMotion();
  const shouldReduce = Boolean(reduceAnimations || prefersReduced);
  const { progress, scrolled } = useScrollProgress();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [cachedBranding, setCachedBranding] = useState<{
    gymProfile?: { name?: string; gymCode?: string; phone?: string | null; address?: string | null; brandTitle?: string; logoUrl?: string | null };
  } | undefined>(undefined);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem('gymos_branding_cache')) {
        localStorage.removeItem('gymos_branding_cache');
      }
      const raw = sessionStorage.getItem('gymos_branding_cache');
      if (raw) setCachedBranding(JSON.parse(raw));
    } catch {
      // ignore invalid cache
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const isStaffWithMatrix =
    Boolean(user?.role) &&
    ['BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT'].includes(user!.role) &&
    Boolean(user?.permissions?.modules);

  const canViewModule = (mod?: string) => {
    if (!mod || !user?.permissions?.modules) return true;
    const m = user.permissions.modules;
    if (mod === 'dashboard') {
      return Boolean(m.dashboardMoney?.view || m.dashboardMembers?.view);
    }
    return Boolean(m[mod]?.view);
  };

  const isFeatureFlagAllowed = (item?: NavItem): boolean => {
    if (!item || !user || user.role === 'SUPER_ADMIN' || !user.featureFlags) return true;
    const flags = user.featureFlags;
    if (item.href === '/website-builder' && flags.websiteBuilder === false) {
      return false;
    }
    const mod = item.permissionModule;
    if (!mod) return true;
    if (mod === 'dashboard') {
      return flags.dashboardMoney !== false || flags.dashboardMembers !== false;
    }
    return flags[mod] !== false;
  };

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (!user?.role) return item.href !== '/admin' && item.href !== '/portal';
    if (user.role === 'SUPER_ADMIN') return item.href === '/admin' || item.roles?.includes('SUPER_ADMIN');
    if (user.role === 'MEMBER') return item.href === '/portal';
    if (!isFeatureFlagAllowed(item)) return false;
    if (isStaffWithMatrix && item.permissionModule) {
      return canViewModule(item.permissionModule);
    }
    if (!item.roles) return true;
    return item.roles.includes(user.role);
  });

  const isDrilldown = pathname.startsWith('/dashboard/drilldown');
  const currentNavItem = isDrilldown
    ? NAV_ITEMS.find((item) => item.href === '/dashboard')
    : NAV_ITEMS.find(
        (item) => pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`))
      );
  const roleBlocked = Boolean(
    user?.role && currentNavItem?.roles && !currentNavItem.roles.includes(user.role)
  );
  const moduleBlocked =
    Boolean(isStaffWithMatrix && currentNavItem?.permissionModule) &&
    !canViewModule(currentNavItem?.permissionModule);
  const featureBlocked = !isFeatureFlagAllowed(currentNavItem);
  const drilldownBlocked =
    isDrilldown &&
    user?.role !== 'SUPER_ADMIN' &&
    !(
      hasModulePermission(user, 'dashboardMoney', 'view') ||
      hasModulePermission(user, 'dashboardMembers', 'view')
    );
  const routeBlocked = roleBlocked || moduleBlocked || featureBlocked || drilldownBlocked;
  const canAccessSettings = visibleNav.some((item) => item.href === '/settings');
  const hidePhone = Boolean(user?.permissions?.restrictions?.hidePhone);

  const displayName = user?.fullName || user?.name || user?.email || (loading ? '' : 'Account');
  const roleLabel = user?.role
    ? user.role.charAt(0) + user.role.slice(1).toLowerCase().replace(/_/g, ' ')
    : loading
      ? ''
      : 'Staff';

  const { data: fetchedBranding } = useQuery({
    queryKey: ['gym-branding'],
    queryFn: async () => {
      const res = await apiFetch<{
        gymProfile?: { name?: string; gymCode?: string; phone?: string | null; address?: string | null; brandTitle?: string; logoUrl?: string | null };
      }>('/settings/dashboard');
      if (typeof window !== 'undefined' && res?.gymProfile) {
        localStorage.removeItem('gymos_branding_cache');
        sessionStorage.setItem('gymos_branding_cache', JSON.stringify(res));
      }
      return res;
    },
    enabled: Boolean(user && user.role !== 'MEMBER' && user.role !== 'SUPER_ADMIN'),
    staleTime: 60 * 1000,
  });

  const brandingData = fetchedBranding ?? cachedBranding;

  const brandTitle = 'GYM OS';
  const gymDisplayName = brandingData?.gymProfile?.name || user?.gymName || '';
  const gymLogoUrl = brandingData?.gymProfile?.logoUrl || null;
  const profileIncomplete =
    user?.role === 'GYM_OWNER' &&
    Boolean(brandingData?.gymProfile) &&
    (!brandingData?.gymProfile?.name?.trim() ||
      !brandingData?.gymProfile?.phone?.trim() ||
      !brandingData?.gymProfile?.address?.trim()) &&
    pathname !== '/settings';

  const isNavActive = (href: string) =>
    pathname === href || (href !== '/dashboard' && pathname.startsWith(`${href}/`));

  const primaryMobileNav = visibleNav.filter((item) => !item.desktopOnly).slice(0, 4);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#151F35] text-[#CDB4DB] border-r border-[#CDB4DB]/[0.08]">
      <div className="flex h-16 items-center justify-between border-b border-[#CDB4DB]/[0.08] px-4">
        <Link href="/dashboard" prefetch={true} className="flex items-center gap-2.5">
          {gymLogoUrl ? (
            <img
              src={gymLogoUrl}
              alt={brandTitle}
              width={32}
              height={32}
              className="h-8 w-8 rounded-lg object-contain p-0.5 border border-[#CDB4DB]/[0.12]"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ffc8dd] text-[#0A1020]">
              <Dumbbell className="h-4 w-4" strokeWidth={1.5} />
            </div>
          )}
          <div className="leading-tight">
            <span className="block text-sm font-semibold text-[#CDB4DB]">{brandTitle}</span>
            <span className="block max-w-[140px] truncate text-xs text-[#8996AD]">
              {gymDisplayName}
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-[#8996AD] hover:bg-[#CDB4DB]/[0.06] hover:text-[#CDB4DB] lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.href);

          const displayClass = item.desktopOnly ? 'hidden lg:flex' : 'flex';

  if (item.newTab) {
    return (
      <a
        key={item.href}
        href={`${item.href}#wb_handoff=1`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          prepareWebsiteBuilderHandoff();
          setMobileOpen(false);
        }}
        className={`${displayClass} items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
          active
            ? 'bg-[#ffc8dd] text-[#0A1020] font-medium'
            : 'text-[#8996AD] hover:bg-[#1B2942] hover:text-[#CDB4DB]'
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
        <span className="truncate">{item.label}</span>
      </a>
    );
  }

  return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              onClick={() => setMobileOpen(false)}
              className={`${displayClass} items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
                active
                  ? 'bg-[#ffc8dd] text-[#0A1020] font-medium'
                  : 'text-[#8996AD] hover:bg-[#1B2942] hover:text-[#CDB4DB]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="space-y-2 border-t border-[#CDB4DB]/[0.08] p-3">
        <div className="lg:hidden space-y-2">
          <InstallAppButton variant="compact" className="w-full justify-center py-2" />
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              logout();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-400 hover:bg-rose-500/15 transition-colors"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} />
            <span>Sign out</span>
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#1B2942] border border-[#CDB4DB]/[0.08] px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[#CDB4DB]">
              {loading ? 'Loading...' : displayName}
            </p>
            <p className="truncate text-xs text-[#8996AD]">{roleLabel}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-1.5 text-[#8996AD] hover:bg-[#CDB4DB]/[0.06] hover:text-[#CDB4DB] transition-colors"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );

  if (loading || !user) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0A1020] text-[#CDB4DB]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#ffc8dd] border-t-transparent" />
          <p className="text-xs text-[#8996AD]">Verifying session...</p>
        </div>
      </div>
    );
  }

  const gymAccess = (
    user as {
      gymAccess?: {
        locked?: boolean;
        reason?: string | null;
        message?: string | null;
        maintenanceUntil?: string | null;
      };
    }
  ).gymAccess;
  if (gymAccess?.locked && user.role !== 'SUPER_ADMIN') {
    const maintUntilIst = gymAccess.maintenanceUntil
      ? new Intl.DateTimeFormat('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata',
        }).format(new Date(gymAccess.maintenanceUntil)) + ' IST'
      : null;
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#0A1020] px-6 text-center text-[#CDB4DB]">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-[#1B2942] p-6 shadow-2xl space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300 font-bold text-lg">
            !
          </div>
          <h1 className="text-lg font-bold text-[#CDB4DB]">
            {gymAccess.reason === 'ADMIN_MAINTENANCE'
              ? 'Admin Panel Under Maintenance'
              : gymAccess.reason === 'GYM_SUSPENDED'
                ? 'Gym Account Suspended'
                : gymAccess.reason === 'TRIAL_EXPIRED'
                  ? '10-Day Free Trial Expired'
                  : gymAccess.reason === 'PLAN_EXPIRED'
                    ? 'Gym Plan Expired'
                    : 'Dashboard Locked'}
          </h1>
          <p className="text-sm text-[#8996AD]">
            {gymAccess.message || 'Your access is currently locked. Contact Admin at 6398743132 to activate or unlock.'}
          </p>
          {maintUntilIst && (
            <div className="rounded-xl border border-amber-400/25 bg-[#0A1020] p-2.5 text-xs font-medium text-[#D1F568]">
              Expected back online: {maintUntilIst}
            </div>
          )}
          <div className="rounded-xl border border-[#CDB4DB]/10 bg-[#151F35] p-3 text-sm font-semibold text-[#D1F568]">
            Admin Contact: <a href="tel:6398743132" className="underline">6398743132</a>
          </div>
          <div className="flex items-center justify-center gap-3 pt-1">
            <a
              href="tel:6398743132"
              className="rounded-xl bg-[#D1F568] px-4 py-2 text-xs font-semibold text-[#0A1020]"
            >
              Call Admin (6398743132)
            </a>
            <button
              type="button"
              onClick={logout}
              className="rounded-xl border border-[#CDB4DB]/15 px-4 py-2 text-xs text-[#CDB4DB]"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] bg-[#0A1020] text-[#CDB4DB]">
      <div
        aria-hidden="true"
        className="scroll-progress-bar"
        style={{ transform: `scaleX(${progress})` }}
      />
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="modal-backdrop-fade fixed inset-0 bg-[#0A1020]/75 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="modal-scale-in relative z-50 w-64 max-w-[80vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Clean Top Utility Bar (NO overlap with DateRangeFilter!) */}
        <header
          className={`nav-drop sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#CDB4DB]/[0.08] bg-[#151F35]/90 backdrop-blur-md px-4 sm:px-6 transition-shadow ${
            scrolled ? 'header-scrolled' : ''
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="hidden md:inline-flex lg:hidden items-center justify-center rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-2 text-[#CDB4DB] hover:border-[#ffc8dd] transition-colors shrink-0"
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={goBack}
              aria-label="Go back"
              title="Go back"
              className="key-press inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-2.5 py-1.5 text-xs font-medium text-[#CDB4DB] hover:border-[#ffc8dd] transition-colors shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Back</span>
            </button>

            {user?.role !== 'MEMBER' && (
              <div className="flex-1 max-w-md">
                <GlobalMemberSearch
                  onQuickRenew={onQuickRenew}
                  onQuickCollectDue={onQuickCollectDue}
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <InstallAppButton variant="compact" />

            {/* Notification bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-2 text-[#8996AD] hover:text-[#CDB4DB] transition-colors"
              >
                <Bell className="h-4 w-4" strokeWidth={1.5} />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D1F568] px-1 text-[10px] font-semibold text-[#0A1020] tabular-nums">
                    {notifications.length > 9 ? '9+' : notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942]/95 backdrop-blur-md shadow-2xl overflow-hidden">
                  <div className="border-b border-[#CDB4DB]/[0.08] px-4 py-3 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#CDB4DB]">Alerts</span>
                    <span className="text-xs text-[#8996AD] tabular-nums">
                      {notifications.length} unread
                    </span>
                  </div>
                  <div className="max-h-96 overflow-y-auto divide-y divide-[#CDB4DB]/[0.06]">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[#8996AD]">
                        No unread alerts.
                      </div>
                    ) : (
                      notifications.map((n) => {
                        const callHref = n.callUrl || (n.phone ? `tel:${n.phone}` : undefined);
                        const waHref =
                          n.whatsappUrl ||
                          (n.phone
                            ? `https://wa.me/${n.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                                `Hi ${n.fullName || ''}, reminder regarding your ${
                                  n.planName || 'gym membership'
                                }.`
                              )}`
                            : undefined);

                        return (
                          <div key={n.id} className="px-4 py-3 text-sm">
                            <div className="flex items-start gap-3">
                              <Avatar
                                name={n.fullName || n.title || 'Member'}
                                src={n.photoUrl}
                                sizeClass="h-8 w-8"
                                textClass="text-[11px]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="truncate font-medium text-[#CDB4DB]">
                                    {n.fullName || n.title}
                                  </p>
                                  <span className="shrink-0 rounded border border-[#CDB4DB]/[0.08] bg-[#151F35] px-1.5 py-0.5 text-[10px] font-medium text-[#D1F568]">
                                    {n.type}
                                  </span>
                                </div>
                                {n.planName && (
                                  <p className="text-xs text-[#CDB4DB]/80">{n.planName}</p>
                                )}
                                <p className="mt-0.5 text-xs text-[#8996AD]">
                                  {n.message || n.description}
                                </p>

                                {(callHref || waHref) && !hidePhone && (
                                  <div className="mt-2 flex items-center gap-1.5">
                                    {callHref && (
                                      <a
                                        href={callHref}
                                        className="inline-flex items-center gap-1 rounded-md border border-[#CDB4DB]/[0.08] bg-[#151F35] px-2 py-1 text-[11px] font-medium text-[#CDB4DB]"
                                      >
                                        <Phone className="h-3 w-3" strokeWidth={1.5} />
                                        <span>Call</span>
                                      </a>
                                    )}
                                    {waHref && (
                                      <a
                                        href={waHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 rounded-md border border-[#D1F568]/30 bg-[#D1F568]/10 px-2 py-1 text-[11px] font-medium text-[#D1F568]"
                                      >
                                        <MessageCircle className="h-3 w-3" strokeWidth={1.5} />
                                        <span>WhatsApp</span>
                                      </a>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Admin profile menu */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-2.5 py-1.5 text-sm text-[#CDB4DB] hover:bg-[#CDB4DB]/[0.06]"
              >
                <Avatar name={displayName} sizeClass="h-6 w-6" textClass="text-[11px]" />
                <span className="hidden xl:inline max-w-[110px] truncate text-xs font-medium">
                  {displayName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#8996AD]" strokeWidth={1.5} />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942]/95 backdrop-blur-md py-1.5 shadow-2xl">
                  <div className="border-b border-[#CDB4DB]/[0.08] px-3.5 py-2">
                    <p className="truncate text-sm font-medium text-[#CDB4DB]">{displayName}</p>
                    <p className="truncate text-xs text-[#8996AD]">{roleLabel}</p>
                  </div>
                  {canAccessSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        router.push('/settings');
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-sm text-[#CDB4DB] hover:bg-[#CDB4DB]/[0.06]"
                    >
                      <UserIcon className="h-4 w-4 text-[#8996AD]" strokeWidth={1.5} />
                      <span>Workspace settings</span>
                    </button>
                  )}
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenSettings();
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-sm text-[#CDB4DB] hover:bg-[#CDB4DB]/[0.06]"
                    >
                      <Settings className="h-4 w-4 text-[#8996AD]" strokeWidth={1.5} />
                      <span>Alert rules</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={toggleReduceAnimations}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-sm text-[#CDB4DB] hover:bg-[#CDB4DB]/[0.06]"
                  >
                    <span>Reduce animations</span>
                    <span className={`text-[11px] font-semibold ${reduceAnimations ? 'text-[#D1F568]' : 'text-[#8996AD]'}`}>
                      {reduceAnimations ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-sm text-rose-400 hover:bg-rose-500/10"
                  >
                    <LogOut className="h-4 w-4" strokeWidth={1.5} />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Dedicated Page Header Row */}
        <div className="border-b border-[#CDB4DB]/[0.06] bg-[#0A1020] px-4 py-4 sm:px-6">
          <div className="mx-auto flex max-w-[var(--container-max,1440px)] flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold text-[#CDB4DB]">{title}</h1>
              {subtitle && <p className="truncate text-xs text-[#8996AD]">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        </div>

        <main className="flex-1 p-4 pb-20 sm:p-6 md:pb-6 max-w-[var(--container-max,1440px)] w-full mx-auto">
          <motion.div
            key={pathname}
            initial={shouldReduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduce ? 0 : 0.18, ease: 'easeOut' }}
          >
            {profileIncomplete && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                <span>
                  Please complete your Gym Profile (Gym Name, 10-digit Phone, and Address) in Settings to unlock full operations.
                </span>
                <Link
                  href="/settings"
                  className="rounded-lg bg-[#ffc8dd] px-3 py-1.5 font-semibold text-[#0A1020] hover:opacity-90"
                >
                  Complete profile
                </Link>
              </div>
            )}
            {routeBlocked ? (
              <div className="mx-auto max-w-md rounded-2xl border border-rose-500/30 bg-[#1B2942] p-6 text-center shadow-lg">
                <h2 className="text-base font-semibold text-[#CDB4DB]">Access restricted</h2>
                <p className="mt-1.5 text-sm text-[#8996AD]">
                  Your admin has disabled access to this section for your account.
                </p>
                <button
                  type="button"
                  onClick={() => router.push(getFirstAllowedRoute(user))}
                  className="mt-4 rounded-xl bg-[#ffc8dd] px-4 py-2 text-xs font-medium text-[#0A1020]"
                >
                  Go to allowed workspace
                </button>
              </div>
            ) : (
              children
            )}
          </motion.div>
        </main>
      </div>

      {/* Mobile App Bottom Navigation Bar */}
      <nav
        aria-label="Mobile primary navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#CDB4DB]/[0.1] bg-[#151F35]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex items-stretch justify-around px-1">
          {primaryMobileNav.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);

            if (item.newTab) {
              return (
                <a
                  key={item.href}
                  href={`${item.href}#wb_handoff=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => prepareWebsiteBuilderHandoff()}
                  className={`key-press flex flex-1 min-w-0 flex-col items-center justify-center gap-1 py-2 px-1 min-h-[56px] transition-colors ${
                    active ? 'text-[#ffc8dd]' : 'text-[#8996AD] hover:text-[#CDB4DB]'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={active ? 2 : 1.5} />
                  <span className="max-w-full whitespace-nowrap text-[11px] font-medium leading-none">
                    {item.shortLabel || item.label}
                  </span>
                </a>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className={`key-press flex flex-1 min-w-0 flex-col items-center justify-center gap-1 py-2 px-1 min-h-[56px] transition-colors ${
                  active ? 'text-[#ffc8dd]' : 'text-[#8996AD] hover:text-[#CDB4DB]'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" strokeWidth={active ? 2 : 1.5} />
                <span className="max-w-full whitespace-nowrap text-[11px] font-medium leading-none">
                  {item.shortLabel || item.label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="More navigation options"
            aria-expanded={mobileOpen}
            className="key-press flex flex-1 min-w-0 flex-col items-center justify-center gap-1 py-2 px-1 min-h-[56px] text-[#8996AD] hover:text-[#CDB4DB] transition-colors"
          >
            <MoreHorizontal className="h-5 w-5 shrink-0" strokeWidth={1.5} />
            <span className="max-w-full truncate text-[11px] font-medium leading-none">
              More
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
