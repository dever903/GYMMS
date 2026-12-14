import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Express, NextFunction, Request, Response } from 'express';
import http from 'node:http';

let app: Express;
let demoGymId: string;

async function reqJson(method: string, path: string) {
  return new Promise<{ status: number; body: any }>((resolve, reject) => {
    const server = app.listen(0, () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close();
        reject(new Error('Failed to bind port'));
        return;
      }
      const req = http.request(
        { hostname: '127.0.0.1', port: addr.port, path, method },
        (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => {
            server.close();
            resolve({ status: res.statusCode ?? 500, body: raw ? JSON.parse(raw) : {} });
          });
        }
      );
      req.on('error', (err) => {
        server.close();
        reject(err);
      });
      req.end();
    });
  });
}

describe('Dashboard KPI Drill-down Exact Filter & Math Parity', () => {
  beforeAll(async () => {
    vi.resetModules();
    process.env.NODE_ENV = 'development';
    process.env.DEV_IN_MEMORY_DB = 'true';

    const { prisma } = await import('../lib/prisma');
    const gym = await prisma.gym.findFirst();
    demoGymId = gym!.id;

    vi.doMock('../middleware/auth', () => ({
      requireAuth: (req: Request, _res: Response, next: NextFunction) => {
        req.user = {
          sub: 'owner-test',
          gymId: demoGymId,
          branchId: null,
          role: 'GYM_OWNER',
          email: 'rahul@gmail.com',
        };
        next();
      },
      requireTenant: (req: Request, _res: Response, next: NextFunction) => {
        req.tenantGymId = demoGymId;
        next();
      },
      requireRole: () => (_req: Request, _res: Response, next: NextFunction) => next(),
      requirePermission: () => (_req: Request, _res: Response, next: NextFunction) => next(),
      requireModulePermission: () => (_req: Request, _res: Response, next: NextFunction) => next(),
    }));

    const mod = await import('../app');
    app = mod.default;
  });

  it('matches every Members subtab KPI count 1-to-1 with /drilldown/:metric', async () => {
    const tabRes = await reqJson('GET', '/api/dashboard/members-tab?preset=30d');
    expect(tabRes.status).toBe(200);
    const k = tabRes.body.data.kpis;

    const pairs: Array<[string, number]> = [
      ['total-members', k.totalMembers],
      ['active-members', k.activeMembers],
      ['inactive-members', k.inactiveMembers],
      ['today-new', k.todayNewMembersCount],
      ['new-enquiries', k.newEnquiriesCount],
      ['expiring-today', k.expiringTodayCount],
      ['expiring-soon', k.expiringSoonCount],
      ['recently-expired', k.recentlyExpiredCount],
    ];

    for (const [metric, expectedCount] of pairs) {
      const dd = await reqJson('GET', `/api/dashboard/drilldown/${metric}?preset=30d`);
      expect(dd.status).toBe(200);
      expect(dd.body.data.summary.totalCount).toBe(expectedCount);
    }

    // Ensure active + inactive are strictly smaller than totalMembers
    expect(k.activeMembers).toBeLessThan(k.totalMembers);
    expect(k.inactiveMembers).toBeLessThan(k.totalMembers);
    expect(k.todayNewMembersCount).toBeLessThan(k.totalMembers);
  });

  it('matches Money subtab Net Profit math (collection - spending) and supports net-profit drilldown', async () => {
    const moneyRes = await reqJson('GET', '/api/dashboard/money?preset=30d');
    expect(moneyRes.status).toBe(200);
    const k = moneyRes.body.data.kpis;
    expect(k.netProfit.amount).toBe(k.collection.amount - k.spending.amount);

    const dd = await reqJson('GET', '/api/dashboard/drilldown/net-profit?preset=30d');
    expect(dd.status).toBe(200);
    expect(dd.body.data.title).toBe('Net Profit');
    expect(dd.body.data.summary.totalAmount).toBe(k.netProfit.amount);
  });
});
