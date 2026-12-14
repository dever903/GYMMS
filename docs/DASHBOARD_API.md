# GYM OS Admin Dashboard API Reference

All endpoints require `Authorization: Bearer <accessToken>` and enforce multi-tenant isolation via `gymId` from the verified JWT.

Base URL: `/api/dashboard`

---

## 1. `GET /api/dashboard/summary`

Returns the complete Admin Dashboard payload: KPIs, charts, operations, notifications, and gym alert settings.

**Query Parameters:**
- `collectionPeriod`: `today` | `week` | `month` (default) | `year`
- `expiringDays`: integer (optional, overrides `settings.expiringSoonDays`)
- `expiredDays`: integer (optional, overrides `settings.expiredLookbackDays`)
- `inactiveDays`: integer (optional, overrides `settings.inactiveDays`)

**RBAC:**
- `GYM_OWNER`, `BRANCH_MANAGER`, `ACCOUNTANT`, `SUPER_ADMIN`: full financial & operational data (`rbac.financialRedacted: false`).
- `TRAINER`: financial totals (`collection`, `pendingDues.totalAmount`, `revenueTrend`, `paymentModeSplit`, `expenseVsIncome`, `recentTransactions`) are redacted (`null` / `[]`, `rbac.financialRedacted: true`).

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "rbac": { "role": "GYM_OWNER", "financialRedacted": false },
    "kpis": {
      "totalMembers": 32,
      "activeMembers": 25,
      "inactiveMembers": 3,
      "frozenMembers": 2,
      "expiredMembers": 5,
      "memberGrowthPct": 12.4,
      "todayNewMembersCount": 2,
      "todayNewMembers": [
        { "id": "dev_mem_08", "fullName": "Ishaan Malhotra", "memberCode": "MEM-0008", "phone": "+91-9860000008", "joinedAt": "...", "planName": "Quarterly Transform" }
      ],
      "collection": { "period": "month", "amount": 215000, "previousAmount": 0, "changePct": 100, "sparkline": [0, 0, 0, 0, 0, 0, 10000] },
      "pendingDues": { "totalAmount": 22710, "count": 6, "overdueCount": 5, "sparkline": [18000, 16500, 19200, 17400, 15800, 16200, 22710] },
      "expiringTodayCount": 2,
      "expiringSoonCount": 4,
      "recentlyExpiredCount": 3,
      "newEnquiriesCount": 4,
      "enquiriesDueTodayCount": 2,
      "enquiryGrowthPct": 18.2,
      "sparklines": { "members": [24, 26, 27, 28, 29, 30, 32], "collection": [], "attendance": [], "enquiries": [] }
    },
    "charts": {
      "revenueTrend": [{ "date": "2026-12-13", "label": "12-13", "amount": 10620 }],
      "newVsExpiredByMonth": [{ "month": "Dec", "newMembers": 18, "expiredMembers": 3 }],
      "planDistribution": [{ "name": "Monthly Pro", "planType": "MONTHLY", "count": 7, "revenue": 17500 }],
      "paymentModeSplit": [{ "method": "UPI", "amount": 95000, "count": 12 }],
      "enquiryConversionRate": { "total": 7, "converted": 2, "ratePct": 28.6, "bySource": [] }
    },
    "operations": {
      "todayAttendance": { "totalCheckIns": 10, "insideCount": 5, "qrCount": 7, "manualCount": 3, "recentCheckIns": [] },
      "birthdays": { "today": [], "thisWeek": [] },
      "recentTransactions": [],
      "inactiveMembers": [],
      "trainerOverview": [],
      "expenseVsIncome": { "period": "month", "totalIncome": 215000, "totalExpenses": 134000, "netProfit": 81000, "breakdown": [] },
      "maintenanceAlerts": [],
      "announcements": [],
      "notifications": []
    },
    "settings": {
      "gymId": "dev_gym_ironpulse",
      "expiringSoonDays": 7,
      "expiredLookbackDays": 15,
      "inactiveDays": 14,
      "showMaintenanceAlerts": true,
      "autoWhatsappBeforeExpiry": true,
      "autoWhatsappOnExpiry": true,
      "autoWhatsappDues": false
    }
  }
}
```

---

## 2. `GET /api/dashboard/members/search?q=...`

Fast member search by `fullName`, `phone`, `memberCode`, or `email` (up to 15 results).

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "members": [
      {
        "id": "dev_mem_arjun",
        "memberCode": "MEM-0001",
        "fullName": "Arjun Mehta",
        "phone": "+91-9811112222",
        "email": "arjun.member@ironpulse.local",
        "status": "ACTIVE",
        "planName": "Quarterly Transform",
        "endDate": "2027-01-27T00:00:00.000Z",
        "daysLeft": 45,
        "pendingDue": 0
      }
    ]
  }
}
```

---

## 3. `GET /api/dashboard/members/expiring?days=7`

Returns memberships expiring today (in `Asia/Kolkata` IST) and expiring within the next `days` IST days.

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "windowDays": 7,
    "expiringToday": [
      { "membershipId": "...", "memberId": "...", "memberCode": "MEM-0006", "fullName": "Anjali Deshmukh", "phone": "+91-9860000006", "planId": "...", "planName": "Monthly Pro", "planPrice": 2500, "endDate": "...", "daysLeft": 0 }
    ],
    "expiringSoon": [
      { "membershipId": "...", "memberId": "...", "memberCode": "MEM-0010", "fullName": "Nikhil Joshi", "phone": "+91-9860000010", "planId": "...", "planName": "Monthly Pro", "planPrice": 2500, "endDate": "...", "daysLeft": 2 }
    ]
  }
}
```

---

## 4. `GET /api/dashboard/members/expired?days=15`

Returns memberships that expired in the last `days` IST days.

---

## 5. `GET /api/dashboard/dues`

Returns invoices with `dueAmount > 0` and `daysOverdue` computed in `Asia/Kolkata`.

---

## 6. Enquiries CRM

- `GET /api/dashboard/enquiries?status=NEW|FOLLOW_UP|CONVERTED|LOST`
- `POST /api/dashboard/enquiries` — Body: `{ fullName, phone, email?, source, status?, interestedPlan?, followUpDate?, notes?, assignedTo? }`
- `PATCH /api/dashboard/enquiries/:id` — Partial update of status, followUpDate, notes, etc.

---

## 7. Dashboard Alert Settings

- `GET /api/dashboard/settings`
- `PUT /api/dashboard/settings` — Body: `{ expiringSoonDays?, expiredLookbackDays?, inactiveDays?, showMaintenanceAlerts?, autoWhatsappBeforeExpiry?, autoWhatsappOnExpiry?, autoWhatsappDues? }`

---

## 8. Staff Announcements

- `POST /api/dashboard/announcements` — Body: `{ title, message, priority?: "INFO" | "WARNING" | "URGENT" }`

---

## 9. Members CRM & Lifecycle (`/api/members`)

- `GET /api/members/search?phone=...` (partial phone, even last 4 digits, name, or `memberCode`)
- `POST /api/members` — Unique 10-digit phone check (`409 DUPLICATE_PHONE`), auto `GYM-0001` code, `emergencyContactRelation`, `trainerId`, `planId`, `startDate`, `endDate`, `discount`, `paidAmount`, `dueDate`, `paymentMode`, `notes`
- `PUT /api/members/:id` & `PATCH /api/members/:id` — Edit personal fields or plan/dates (requires `reason` when changing `planId`/`startDate`/`endDate`; writes `AuditLog`)
- `POST /api/members/:id/renew` — `{ planId, startDate?, endDate?, discount?, paidAmount?, paymentMode?, dueDate?, notes? }`
- `POST /api/members/:id/collect-due` — `{ invoiceId?, amount, paymentMode, notes? }`
- `POST /api/members/:id/extend` — `{ days, reason }`

---

## 10. Trainers (`/api/trainers`)

- `GET /api/trainers` — Returns trainers with `assignedMembers`, `assignedMemberList`, `expiringSoonCount`, `renewedCount`, `payouts`
- `POST /api/trainers` & `PUT /api/trainers/:id`
- `POST /api/trainers/:id/assign` — `{ memberId, action: "assign" | "unassign" | "transfer", targetTrainerId? }`
- `POST /api/trainers/:id/payout` — `{ amount, paidAt?, mode, note? }` (auto-creates a `Salary` Expense)
- `PATCH /api/trainers/:id/deactivate` — Soft-deactivates trainer (returns `409 TRAINER_HAS_MEMBERS` if active members remain assigned)

---

## 11. Expenses & Settings Alias

- `GET /api/expenses?from=...&to=...&category=...` & `POST /api/expenses`
- `GET /api/settings/dashboard` & `PUT /api/settings/dashboard` (alias for `/api/dashboard/settings`; supports `alertWindows` + `recycleBinRetentionDays`)
- `GET /api/dashboard/expiring?days=7` & `GET /api/dashboard/expired?days=15`

---

## 12. Luxury SaaS Dashboard Tabs & Drill-Down

- `GET /api/dashboard/money?preset=today|yesterday|7d|30d|this_month|last_month|this_quarter|this_year|financial_year|custom&from=&to=&compare=true`
  - Returns `range`, `kpis` (`collection`, `spending`, `netProfit`, `pendingDues`), `charts` (`collectionVsSpendingTrend`, `revenueByPlan`, `paymentModeSplit`, `spendByCategory`, `duesAgeing` [`0-7`, `8-15`, `16-30`, `30+`], `topCollectors`, `dailyHeatCalendar`, `monthlyReport`), `recentTransactions`.
- `GET /api/dashboard/members-tab?preset=...&from=...&to=&compare=true`
  - Returns `kpis`, `renewalTabs` (`expiringToday`, `expiringSoon`, `recentlyExpired`), `charts` (`memberGrowthTrend`, `planDistribution`, `trainerWiseCount`, `enquiryConversionFunnel`), `birthdays`, `latestEnquiries`, `extendedSettings`.
- `GET /api/dashboard/drilldown/:metric?preset=...&from=&to=&page=1&limit=20&search=`
  - Returns `{ metric, title, summary: { totalCount, totalAmount }, breakdown, insights, rows, pagination }`.

---

## 13. Spend (`/api/spend`), Staff & Access (`/api/staff`), Activity Log (`/api/activity-log`), Recycle Bin (`/api/recycle-bin`)

- `GET/POST/PUT/DELETE /api/spend` & `GET/POST/PUT/DELETE /api/spend/categories` (soft-delete -> Recycle Bin)
- `GET/POST/PUT/PATCH /api/staff` (12-module permission matrix + `hidePhone`/`hideFinancials`/`hideDues`/`ownMembersOnly`/`maxDiscountPct` + role templates)
- `GET /api/staff/security-code`, `POST /api/staff/security-code/generate`, `POST /api/staff/security-code/reset` (requires `adminPassword`), `POST /api/auth/verify-gym-code`
- `GET /api/staff/:id/sessions`, `POST /api/staff/:id/force-logout`
- `GET /api/activity-log?module=&actorId=&action=&suspiciousOnly=&preset=&from=&to=&search=`
- `GET /api/recycle-bin`, `POST /api/recycle-bin/:id/restore`, `POST /api/recycle-bin/bulk-restore`, `DELETE /api/recycle-bin/:id/purge` (requires `confirmText`)
- `POST /api/members/:id/status`, `POST /api/members/:id/status/reset-auto`, `POST /api/members/:id/revert`
