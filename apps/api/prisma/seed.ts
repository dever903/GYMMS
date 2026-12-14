import { PrismaClient, UserRole, PlanType, MemberStatus, MembershipStatus, AttendanceMethod, InvoiceStatus, PaymentMethod, PaymentStatus, Gender } from '@prisma/client';
import { randomBytes, scryptSync } from 'node:crypto';

const prisma = new PrismaClient();

/**
 * Hashes a password using Node's built-in scrypt (salt:hash format).
 * Matches the backend auth utility specification in docs/ARCHITECTURE.md.
 */
function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

async function main() {
  console.log('Seeding GYM OS demo database (2 isolated tenants)...');

  const demoPassword = process.env.SEED_DEMO_PASSWORD || 'Demo@1234';
  const passwordHash = hashPassword(demoPassword);

  // 1. Platform Super Admin (gymId = null)
  await prisma.user.upsert({
    where: { email: 'superadmin@gymos.local' },
    update: {},
    create: {
      email: 'superadmin@gymos.local',
      passwordHash,
      fullName: 'Platform Super Admin',
      phone: '+919000000001',
      role: UserRole.SUPER_ADMIN,
      isEmailVerified: true,
      isActive: true,
    },
  });

  const pkAdminPasswordHash = hashPassword('pk123');
  await prisma.user.upsert({
    where: { email: 'pk@gmail.com' },
    update: {
      passwordHash: pkAdminPasswordHash,
      role: UserRole.SUPER_ADMIN,
      isEmailVerified: true,
      isActive: true,
    },
    create: {
      email: 'pk@gmail.com',
      passwordHash: pkAdminPasswordHash,
      fullName: 'PK Admin',
      phone: '+919000000000',
      role: UserRole.SUPER_ADMIN,
      isEmailVerified: true,
      isActive: true,
    },
  });

  const superAdminPasswordHash = hashPassword('super123');
  await prisma.user.upsert({
    where: { email: 'super@gmail.com' },
    update: {
      passwordHash: superAdminPasswordHash,
      role: UserRole.SUPER_ADMIN,
      isEmailVerified: true,
      isActive: true,
    },
    create: {
      email: 'super@gmail.com',
      passwordHash: superAdminPasswordHash,
      fullName: 'Super Admin',
      phone: '+919000000002',
      role: UserRole.SUPER_ADMIN,
      isEmailVerified: true,
      isActive: true,
    },
  });

  // ===========================================================================
  // TENANT 1: IronPulse Fitness
  // ===========================================================================
  const gym1 = await prisma.gym.upsert({
    where: { slug: 'ironpulse-fitness' },
    update: {},
    create: {
      name: 'IronPulse Fitness',
      slug: 'ironpulse-fitness',
      email: 'hello@ironpulse.local',
      phone: '+918041234567',
      address: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'IN',
      gstNumber: '29AABCI1234F1Z5',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
    },
  });

  const gym1Main = await prisma.branch.upsert({
    where: { gymId_code: { gymId: gym1.id, code: 'MAIN' } },
    update: {},
    create: {
      gymId: gym1.id,
      name: 'Indiranagar Flagship',
      code: 'MAIN',
      address: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      phone: '+918041234567',
      isMain: true,
    },
  });

  const gym1Koramangala = await prisma.branch.upsert({
    where: { gymId_code: { gymId: gym1.id, code: 'KRM' } },
    update: {},
    create: {
      gymId: gym1.id,
      name: 'Koramangala Club',
      code: 'KRM',
      address: '80 Feet Road, 4th Block, Koramangala',
      city: 'Bengaluru',
      phone: '+918041234568',
      isMain: false,
    },
  });

  // Users for all remaining 6 tenant roles in Tenant 1
  const rahulPasswordHash = hashPassword('rahul123');
  await prisma.user.upsert({
    where: { email: 'rahul@gmail.com' },
    update: {
      gymId: gym1.id,
      branchId: gym1Main.id,
      passwordHash: rahulPasswordHash,
      role: UserRole.GYM_OWNER,
      isEmailVerified: true,
      isActive: true,
    },
    create: {
      gymId: gym1.id,
      branchId: gym1Main.id,
      email: 'rahul@gmail.com',
      passwordHash: rahulPasswordHash,
      fullName: 'Rahul Sharma',
      phone: '+919876543299',
      role: UserRole.GYM_OWNER,
      isEmailVerified: true,
      isActive: true,
    },
  });

  const gym1Users = [
    { email: 'owner@ironpulse.local', fullName: 'Vikram Mehta', role: UserRole.GYM_OWNER, branchId: gym1Main.id },
    { email: 'manager@ironpulse.local', fullName: 'Ananya Rao', role: UserRole.BRANCH_MANAGER, branchId: gym1Main.id },
    { email: 'reception@ironpulse.local', fullName: 'Rohan Das', role: UserRole.RECEPTIONIST, branchId: gym1Main.id },
    { email: 'trainer@ironpulse.local', fullName: 'Kabir Singh', role: UserRole.TRAINER, branchId: gym1Main.id },
    { email: 'accounts@ironpulse.local', fullName: 'Priya Nair', role: UserRole.ACCOUNTANT, branchId: gym1Main.id },
  ];

  for (const u of gym1Users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        gymId: gym1.id,
        branchId: u.branchId,
        email: u.email,
        passwordHash,
        fullName: u.fullName,
        role: u.role,
        isEmailVerified: true,
        isActive: true,
      },
    });
  }

  const memberUser1 = await prisma.user.upsert({
    where: { email: 'arjun.member@ironpulse.local' },
    update: {},
    create: {
      gymId: gym1.id,
      branchId: gym1Main.id,
      email: 'arjun.member@ironpulse.local',
      passwordHash,
      fullName: 'Arjun Sharma',
      phone: '+919845011111',
      role: UserRole.MEMBER,
      isEmailVerified: true,
      isActive: true,
    },
  });

  // Plans for Tenant 1
  const existingPlans1 = await prisma.membershipPlan.findMany({ where: { gymId: gym1.id } });
  let planMonthly1 = existingPlans1.find((p) => p.name === 'Monthly Pro');
  let planQuarterly1 = existingPlans1.find((p) => p.name === 'Quarterly Strength');
  let planAnnual1 = existingPlans1.find((p) => p.name === 'Annual All-Access');
  let planPt1 = existingPlans1.find((p) => p.name === 'Personal Training 12');

  if (existingPlans1.length === 0) {
    planMonthly1 = await prisma.membershipPlan.create({
      data: {
        gymId: gym1.id,
        name: 'Monthly Pro',
        description: 'Full gym floor & locker access for 30 days',
        planType: PlanType.MONTHLY,
        durationDays: 30,
        price: 2500,
        gstRate: 18,
      },
    });
    planQuarterly1 = await prisma.membershipPlan.create({
      data: {
        gymId: gym1.id,
        name: 'Quarterly Strength',
        description: '90 days gym floor + group conditioning classes',
        planType: PlanType.QUARTERLY,
        durationDays: 90,
        price: 6500,
        gstRate: 18,
      },
    });
    planAnnual1 = await prisma.membershipPlan.create({
      data: {
        gymId: gym1.id,
        name: 'Annual All-Access',
        description: '365 days multi-branch access + sauna',
        planType: PlanType.ANNUAL,
        durationDays: 365,
        price: 18000,
        gstRate: 18,
      },
    });
    planPt1 = await prisma.membershipPlan.create({
      data: {
        gymId: gym1.id,
        branchId: gym1Main.id,
        name: 'Personal Training 12',
        description: '12 one-on-one coaching sessions',
        planType: PlanType.PT,
        durationDays: 45,
        sessionLimit: 12,
        price: 12000,
        gstRate: 18,
      },
    });
  }

  // Members for Tenant 1
  const member1 = await prisma.member.upsert({
    where: { gymId_memberCode: { gymId: gym1.id, memberCode: 'IP-0001' } },
    update: {},
    create: {
      gymId: gym1.id,
      branchId: gym1Main.id,
      userId: memberUser1.id,
      memberCode: 'IP-0001',
      qrToken: 'qr_ip_0001_arjun_demo',
      fullName: 'Arjun Sharma',
      email: 'arjun.member@ironpulse.local',
      phone: '+919845011111',
      gender: Gender.MALE,
      status: MemberStatus.ACTIVE,
      joinedAt: daysFromNow(-60),
    },
  });

  const member2 = await prisma.member.upsert({
    where: { gymId_memberCode: { gymId: gym1.id, memberCode: 'IP-0002' } },
    update: {},
    create: {
      gymId: gym1.id,
      branchId: gym1Main.id,
      memberCode: 'IP-0002',
      qrToken: 'qr_ip_0002_sneha_demo',
      fullName: 'Sneha Kulkarni',
      email: 'sneha.k@example.com',
      phone: '+919845022222',
      gender: Gender.FEMALE,
      status: MemberStatus.ACTIVE,
      joinedAt: daysFromNow(-25),
    },
  });

  const member3 = await prisma.member.upsert({
    where: { gymId_memberCode: { gymId: gym1.id, memberCode: 'IP-0003' } },
    update: {},
    create: {
      gymId: gym1.id,
      branchId: gym1Koramangala.id,
      memberCode: 'IP-0003',
      qrToken: 'qr_ip_0003_rahul_demo',
      fullName: 'Rahul Verma',
      email: 'rahul.v@example.com',
      phone: '+919845033333',
      gender: Gender.MALE,
      status: MemberStatus.FROZEN,
      joinedAt: daysFromNow(-45),
    },
  });

  const member4 = await prisma.member.upsert({
    where: { gymId_memberCode: { gymId: gym1.id, memberCode: 'IP-0004' } },
    update: {},
    create: {
      gymId: gym1.id,
      branchId: gym1Main.id,
      memberCode: 'IP-0004',
      qrToken: 'qr_ip_0004_meera_demo',
      fullName: 'Meera Iyer',
      email: 'meera.i@example.com',
      phone: '+919845044444',
      gender: Gender.FEMALE,
      status: MemberStatus.EXPIRED,
      joinedAt: daysFromNow(-120),
    },
  });

  // Memberships, Invoices, Payments, Attendance for Tenant 1 (only if none exist yet)
  const existingMs1 = await prisma.memberMembership.count({ where: { gymId: gym1.id } });
  if (existingMs1 === 0 && planAnnual1 && planMonthly1 && planQuarterly1 && planPt1) {
    const ms1 = await prisma.memberMembership.create({
      data: {
        gymId: gym1.id,
        branchId: gym1Main.id,
        memberId: member1.id,
        planId: planAnnual1.id,
        status: MembershipStatus.ACTIVE,
        startDate: daysFromNow(-60),
        endDate: daysFromNow(305),
        priceAtPurchase: planAnnual1.price,
      },
    });

    const ms2 = await prisma.memberMembership.create({
      data: {
        gymId: gym1.id,
        branchId: gym1Main.id,
        memberId: member2.id,
        planId: planMonthly1.id,
        status: MembershipStatus.ACTIVE,
        startDate: daysFromNow(-25),
        endDate: daysFromNow(5), // Expiring soon!
        priceAtPurchase: planMonthly1.price,
      },
    });

    await prisma.memberMembership.create({
      data: {
        gymId: gym1.id,
        branchId: gym1Koramangala.id,
        memberId: member3.id,
        planId: planQuarterly1.id,
        status: MembershipStatus.FROZEN,
        startDate: daysFromNow(-45),
        endDate: daysFromNow(45),
        frozenAt: daysFromNow(-5),
        priceAtPurchase: planQuarterly1.price,
      },
    });

    await prisma.memberMembership.create({
      data: {
        gymId: gym1.id,
        branchId: gym1Main.id,
        memberId: member4.id,
        planId: planPt1.id,
        status: MembershipStatus.EXPIRED,
        startDate: daysFromNow(-60),
        endDate: daysFromNow(-15),
        sessionsTotal: 12,
        sessionsUsed: 10,
        priceAtPurchase: planPt1.price,
      },
    });

    // Paid invoice for Member 1
    const inv1 = await prisma.invoice.create({
      data: {
        gymId: gym1.id,
        branchId: gym1Main.id,
        memberId: member1.id,
        membershipId: ms1.id,
        invoiceNumber: 'INV-IP-2026-0001',
        subtotal: 18000,
        discount: 0,
        gstRate: 18,
        gstAmount: 3240,
        totalAmount: 21240,
        paidAmount: 21240,
        dueAmount: 0,
        status: InvoiceStatus.PAID,
        dueDate: daysFromNow(-60),
        issuedAt: daysFromNow(-60),
      },
    });

    await prisma.payment.create({
      data: {
        gymId: gym1.id,
        branchId: gym1Main.id,
        memberId: member1.id,
        invoiceId: inv1.id,
        amount: 21240,
        method: PaymentMethod.UPI,
        status: PaymentStatus.COMPLETED,
        referenceNumber: 'UPI-4091827364',
        paidAt: daysFromNow(-60),
      },
    });

    // Partially paid invoice for Member 2 (shows in Pending Dues)
    const inv2 = await prisma.invoice.create({
      data: {
        gymId: gym1.id,
        branchId: gym1Main.id,
        memberId: member2.id,
        membershipId: ms2.id,
        invoiceNumber: 'INV-IP-2026-0002',
        subtotal: 2500,
        discount: 0,
        gstRate: 18,
        gstAmount: 450,
        totalAmount: 2950,
        paidAmount: 1500,
        dueAmount: 1450,
        status: InvoiceStatus.PARTIALLY_PAID,
        dueDate: daysFromNow(2),
        issuedAt: daysFromNow(-2),
      },
    });

    await prisma.payment.create({
      data: {
        gymId: gym1.id,
        branchId: gym1Main.id,
        memberId: member2.id,
        invoiceId: inv2.id,
        amount: 1500,
        method: PaymentMethod.CASH,
        status: PaymentStatus.COMPLETED,
        paidAt: daysFromNow(-2),
      },
    });

    // Attendance records over the past few days
    await prisma.attendance.createMany({
      data: [
        {
          gymId: gym1.id,
          branchId: gym1Main.id,
          memberId: member1.id,
          membershipId: ms1.id,
          checkInAt: daysFromNow(-2),
          checkOutAt: new Date(daysFromNow(-2).getTime() + 75 * 60 * 1000),
          method: AttendanceMethod.QR,
        },
        {
          gymId: gym1.id,
          branchId: gym1Main.id,
          memberId: member2.id,
          membershipId: ms2.id,
          checkInAt: daysFromNow(-1),
          checkOutAt: new Date(daysFromNow(-1).getTime() + 60 * 60 * 1000),
          method: AttendanceMethod.MANUAL,
        },
        {
          gymId: gym1.id,
          branchId: gym1Main.id,
          memberId: member1.id,
          membershipId: ms1.id,
          checkInAt: new Date(),
          method: AttendanceMethod.QR,
        },
      ],
    });
  }

  // ===========================================================================
  // TENANT 2: Apex Barbell Club (Proves strict gym_id tenant isolation)
  // ===========================================================================
  const gym2 = await prisma.gym.upsert({
    where: { slug: 'apex-barbell-club' },
    update: {},
    create: {
      name: 'Apex Barbell Club',
      slug: 'apex-barbell-club',
      email: 'contact@apexbarbell.local',
      phone: '+912226401111',
      address: 'Pali Hill, Bandra West',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'IN',
      gstNumber: '27AABCA9999K1Z2',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
    },
  });

  const gym2Main = await prisma.branch.upsert({
    where: { gymId_code: { gymId: gym2.id, code: 'MAIN' } },
    update: {},
    create: {
      gymId: gym2.id,
      name: 'Bandra West Studio',
      code: 'MAIN',
      address: 'Pali Hill, Bandra West',
      city: 'Mumbai',
      phone: '+912226401111',
      isMain: true,
    },
  });

  await prisma.user.upsert({
    where: { email: 'owner@apexbarbell.local' },
    update: {},
    create: {
      gymId: gym2.id,
      branchId: gym2Main.id,
      email: 'owner@apexbarbell.local',
      passwordHash,
      fullName: 'Devika Kapoor',
      role: UserRole.GYM_OWNER,
      isEmailVerified: true,
      isActive: true,
    },
  });

  const existingPlans2 = await prisma.membershipPlan.count({ where: { gymId: gym2.id } });
  let planApex = await prisma.membershipPlan.findFirst({ where: { gymId: gym2.id } });
  if (existingPlans2 === 0) {
    planApex = await prisma.membershipPlan.create({
      data: {
        gymId: gym2.id,
        name: 'Barbell Monthly',
        description: 'Strength & Olympic lifting access',
        planType: PlanType.MONTHLY,
        durationDays: 30,
        price: 4000,
        gstRate: 18,
      },
    });
  }

  const apexMember = await prisma.member.upsert({
    where: { gymId_memberCode: { gymId: gym2.id, memberCode: 'AB-0001' } },
    update: {},
    create: {
      gymId: gym2.id,
      branchId: gym2Main.id,
      memberCode: 'AB-0001',
      qrToken: 'qr_ab_0001_kiran_demo',
      fullName: 'Kiran Malhotra',
      email: 'kiran.m@example.com',
      phone: '+919820055555',
      gender: Gender.MALE,
      status: MemberStatus.ACTIVE,
      joinedAt: daysFromNow(-10),
    },
  });

  const existingMs2 = await prisma.memberMembership.count({ where: { gymId: gym2.id } });
  if (existingMs2 === 0 && planApex) {
    await prisma.memberMembership.create({
      data: {
        gymId: gym2.id,
        branchId: gym2Main.id,
        memberId: apexMember.id,
        planId: planApex.id,
        status: MembershipStatus.ACTIVE,
        startDate: daysFromNow(-10),
        endDate: daysFromNow(20),
        priceAtPurchase: planApex.price,
      },
    });
  }

  console.log('Seed complete. Demo credentials (password: ' + demoPassword + '):');
  console.log('  SUPER_ADMIN:    superadmin@gymos.local');
  console.log('  GYM_OWNER (1):  owner@ironpulse.local');
  console.log('  BRANCH_MANAGER: manager@ironpulse.local');
  console.log('  RECEPTIONIST:   reception@ironpulse.local');
  console.log('  TRAINER:        trainer@ironpulse.local');
  console.log('  ACCOUNTANT:     accounts@ironpulse.local');
  console.log('  MEMBER:         arjun.member@ironpulse.local');
  console.log('  GYM_OWNER (2):  owner@apexbarbell.local');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
