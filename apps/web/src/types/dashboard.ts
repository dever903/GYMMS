export type CollectionPeriod = 'today' | 'week' | 'month' | 'year';

export interface DashboardSettings {
  gymId?: string;
  expiringSoonDays: number;
  expiredLookbackDays: number;
  inactiveDays: number;
  showMaintenanceAlerts: boolean;
  autoWhatsappBeforeExpiry: boolean;
  autoWhatsappOnExpiry: boolean;
  autoWhatsappDues: boolean;
}

export interface MemberSearchResult {
  id: string;
  memberCode: string;
  fullName: string;
  phone: string;
  email?: string | null;
  photoUrl?: string | null;
  status: string;
  planName?: string | null;
  endDate?: string | null;
  daysLeft?: number | null;
  pendingDue?: number;
  dueAmount?: number;
  activeMembershipId?: string | null;
  trainerId?: string | null;
}

export interface ExpiringMemberItem {
  membershipId: string;
  memberId: string;
  memberCode: string;
  fullName: string;
  phone: string;
  email?: string | null;
  planId?: string;
  planName: string;
  planPrice?: number;
  endDate: string;
  daysLeft?: number;
  daysExpired?: number;
}

export interface PendingDueItem {
  invoiceId: string;
  invoiceNumber: string;
  memberId: string;
  memberCode: string;
  fullName: string;
  phone: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  dueDate: string;
  daysOverdue: number;
  isOverdue?: boolean;
}

export interface EnquiryItem {
  id: string;
  fullName: string;
  phone: string;
  email?: string | null;
  source: string;
  interestedPlan?: string | null;
  status: 'NEW' | 'FOLLOW_UP' | 'CONVERTED' | 'LOST';
  followUpDate?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface DashboardKpis {
  totalMembers: number;
  activeMembers: number;
  inactiveMembers: number;
  frozenMembers?: number;
  expiredMembers?: number;
  memberGrowthPct: number;
  todayNewMembersCount: number;
  todayNewMembers: Array<{
    id: string;
    fullName: string;
    memberCode?: string;
    phone?: string;
    joinedAt?: string;
    planName?: string | null;
  }>;
  collection: {
    period: CollectionPeriod;
    amount: number;
    previousAmount: number;
    changePct: number;
    sparkline?: number[];
  } | null;
  pendingDues: {
    totalAmount: number;
    count: number;
    overdueCount: number;
    sparkline?: number[];
  } | null;
  expiringTodayCount: number;
  expiringSoonCount: number;
  recentlyExpiredCount: number;
  newEnquiriesCount: number;
  enquiriesDueTodayCount: number;
  enquiryGrowthPct?: number;
  sparklines: {
    members: number[];
    collection: number[];
    attendance: number[];
    enquiries: number[];
  };
}

export interface DashboardCharts {
  revenueTrend: Array<{ date?: string; label: string; amount: number }>;
  newVsExpiredByMonth: Array<{ month: string; newMembers: number; expiredMembers: number }>;
  planDistribution: Array<{ name: string; planType?: string; count: number; revenue: number }>;
  paymentModeSplit: Array<{ method: string; amount: number; count: number }>;
  enquiryConversionRate: {
    total: number;
    converted: number;
    ratePct: number;
    bySource?: Array<{ source: string; count: number; converted: number }>;
  };
}

export interface DashboardOperations {
  todayAttendance: {
    totalCheckIns: number;
    insideCount: number;
    qrCount?: number;
    manualCount?: number;
    recentCheckIns: Array<{
      id: string;
      memberId: string;
      fullName: string;
      memberCode: string;
      checkInAt: string;
      checkOutAt?: string | null;
      method: string;
    }>;
  };
  birthdays: {
    today: Array<{
      id: string;
      fullName: string;
      phone: string;
      dateOfBirth: string;
    }>;
    thisWeek: Array<{
      id: string;
      fullName: string;
      phone: string;
      dateOfBirth: string;
    }>;
  };
  recentTransactions: Array<{
    id: string;
    amount: number;
    method: string;
    paidAt: string;
    memberId: string;
    memberName?: string;
    fullName?: string;
    invoiceNumber?: string;
  }>;
  inactiveMembers: Array<{
    id: string;
    fullName: string;
    memberCode: string;
    phone: string;
    lastCheckInAt?: string | null;
    daysAbsent: number;
    planName?: string | null;
  }>;
  trainerOverview: Array<{
    id: string;
    fullName: string;
    specialty?: string;
    phone?: string;
    shift?: string;
    assignedMembers: number;
    activeClients?: number;
    rating?: number;
  }>;
  expenseVsIncome: {
    period?: string;
    totalIncome: number;
    totalExpenses: number;
    netProfit: number;
    breakdown?: Array<{ category: string; amount: number }>;
  } | null;
  maintenanceAlerts: Array<{
    id: string;
    title: string;
    category: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    reportedAt: string;
  }>;
  announcements: Array<{
    id: string;
    title: string;
    message: string;
    createdAt: string;
    authorName?: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    description?: string;
    message?: string;
    type: string;
    createdAt: string;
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
  }>;
}

export interface DashboardSummaryResponse {
  rbac?: {
    role: string;
    financialRedacted: boolean;
  };
  kpis: DashboardKpis;
  charts: DashboardCharts;
  operations: DashboardOperations;
  settings: DashboardSettings;
}
