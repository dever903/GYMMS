import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AppError } from '../utils/errors';
import { prisma } from './prisma';

const BIOMETRIC_STATE_FILE = path.resolve(process.cwd(), '.dev-biometric-state.json');
const BIOMETRIC_STATE_KEY = 'biometric_state_v1';
const MAX_ATTENDANCE = 5000;
const MAX_COMMANDS = 2000;
const HEARTBEAT_PERSIST_DEBOUNCE_MS = 10_000;

function isPersistEnabled(): boolean {
  return !process.env.VITEST && process.env.DEV_IN_MEMORY_DB === 'true';
}

function isDbMode(): boolean {
  return (
    !process.env.VITEST &&
    process.env.DEV_IN_MEMORY_DB !== 'true' &&
    Boolean(process.env.DATABASE_URL)
  );
}

export type BiometricBrand = 'ESSL' | 'ZKTECO' | 'OTHER';
export type BiometricConnectionType = 'ADMS' | 'LAN_BRIDGE' | 'USB';
export type BiometricCommandAction = 'ENABLE' | 'BLOCK' | 'SET_EXPIRY' | 'DELETE' | 'SYNC';
export type BiometricCommandStatus = 'PENDING' | 'SENT' | 'EXECUTED' | 'FAILED';

export interface BiometricDevice {
  id: string;
  gymId: string;
  name: string;
  brand: BiometricBrand;
  serialNumber: string;
  connectionType: BiometricConnectionType;
  branchName?: string;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface BiometricAttendance {
  id: string;
  gymId: string;
  deviceId: string;
  deviceSn: string;
  memberId?: string;
  memberCode?: string;
  memberName?: string;
  pin: string;
  punchedAt: string;
  verifyMode: string;
}

export interface BiometricCommand {
  id: string;
  gymId: string;
  deviceId: string;
  deviceSn: string;
  cmdId: string;
  memberId?: string;
  pin: string;
  action: BiometricCommandAction;
  commandText: string;
  status: BiometricCommandStatus;
  returnCode?: string;
  createdAt: string;
  updatedAt: string;
}

interface BiometricState {
  devices: BiometricDevice[];
  attendance: BiometricAttendance[];
  commands: BiometricCommand[];
  nextCmdSeq: number;
}

const state: BiometricState = {
  devices: [],
  attendance: [],
  commands: [],
  nextCmdSeq: 1,
};

let dbPersistTimer: NodeJS.Timeout | null = null;

function writeDevFile(): void {
  if (!isPersistEnabled()) return;
  try {
    fs.writeFileSync(BIOMETRIC_STATE_FILE, JSON.stringify(state), 'utf8');
  } catch {
    // ignore dev persistence error
  }
}

function writeDb(): void {
  if (!isDbMode()) return;
  const payload = {
    devices: state.devices,
    attendance: state.attendance.slice(0, MAX_ATTENDANCE),
    commands: state.commands.slice(0, MAX_COMMANDS),
    nextCmdSeq: state.nextCmdSeq,
  };
  void prisma.systemSettingsStore
    .upsert({
      where: { key: BIOMETRIC_STATE_KEY },
      create: { key: BIOMETRIC_STATE_KEY, valueJson: payload as unknown as object },
      update: { valueJson: payload as unknown as object },
    })
    .catch((err) => {
      console.warn(
        '[BiometricStore] Failed to persist state:',
        err instanceof Error ? err.message : err
      );
    });
}

function persist(debounced = false): void {
  writeDevFile();
  if (!isDbMode()) return;
  if (!debounced) {
    if (dbPersistTimer) {
      clearTimeout(dbPersistTimer);
      dbPersistTimer = null;
    }
    writeDb();
    return;
  }
  if (dbPersistTimer) return;
  dbPersistTimer = setTimeout(() => {
    dbPersistTimer = null;
    writeDb();
  }, HEARTBEAT_PERSIST_DEBOUNCE_MS);
  dbPersistTimer.unref?.();
}

function hydrateFromDevFile(): void {
  if (!isPersistEnabled()) return;
  try {
    if (!fs.existsSync(BIOMETRIC_STATE_FILE)) return;
    applyHydratedState(JSON.parse(fs.readFileSync(BIOMETRIC_STATE_FILE, 'utf8')));
  } catch {
    // ignore
  }
}

function applyHydratedState(raw: unknown): void {
  if (!raw || typeof raw !== 'object') return;
  const data = raw as Partial<BiometricState>;
  if (Array.isArray(data.devices)) state.devices = data.devices;
  if (Array.isArray(data.attendance)) {
    state.attendance = data.attendance.slice(0, MAX_ATTENDANCE);
  }
  if (Array.isArray(data.commands)) {
    state.commands = data.commands.slice(0, MAX_COMMANDS);
  }
  if (typeof data.nextCmdSeq === 'number' && Number.isFinite(data.nextCmdSeq) && data.nextCmdSeq > 0) {
    state.nextCmdSeq = Math.max(state.nextCmdSeq, Math.floor(data.nextCmdSeq));
  }
}

hydrateFromDevFile();

export async function hydrateBiometricFromDb(): Promise<void> {
  if (!isDbMode()) return;
  try {
    const row = await prisma.systemSettingsStore.findUnique({
      where: { key: BIOMETRIC_STATE_KEY },
    });
    if (row?.valueJson) {
      applyHydratedState(row.valueJson);
    }
  } catch (err) {
    console.warn(
      '[BiometricStore] DB hydration skipped/failed:',
      err instanceof Error ? err.message : err
    );
  }
}

export function normalizeSerialNumber(sn: string): string {
  return sn.trim().toUpperCase();
}

/** Strip control characters, tabs, and newlines to prevent ADMS command injection. */
export function sanitizeAdmsField(value: string, maxLen = 48): string {
  return value.replace(/[\r\n\t\0]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/** Sanitize a biometric PIN to safe alphanumeric/underscore/hyphen characters. */
export function sanitizePin(pin: string): string {
  const cleaned = pin.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  return cleaned || '0';
}

/** Derive a compact PIN from a gym memberCode (prefers trailing numeric sequence). */
export function memberCodeToPin(memberCode: string): string {
  const digits = memberCode.match(/\d+/g);
  if (digits && digits.length > 0) {
    const last = digits[digits.length - 1].replace(/^0+(?=\d)/, '');
    return last.slice(0, 24) || '0';
  }
  return sanitizePin(memberCode);
}

function formatYmdIst(date?: Date | string | null): string {
  if (!date) return '2099-12-31';
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) return '2099-12-31';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed);
}

export function buildAdmsCommandText(input: {
  action: BiometricCommandAction;
  pin: string;
  name?: string;
  endDate?: Date | string | null;
}): string {
  const pin = sanitizePin(input.pin);
  const name = sanitizeAdmsField(input.name || 'Member', 48) || 'Member';
  if (input.action === 'DELETE') {
    return `DATA DELETE USERINFO PIN=${pin}`;
  }
  if (input.action === 'BLOCK') {
    return `DATA UPDATE USERINFO PIN=${pin}\tName=${name}\tPri=0\tVerify=0\tEndDateTime=2000-01-01`;
  }
  const endYmd = formatYmdIst(input.endDate);
  return `DATA UPDATE USERINFO PIN=${pin}\tName=${name}\tPri=0\tVerify=0\tEndDateTime=${endYmd}`;
}

export function listDevicesForGym(gymId: string): BiometricDevice[] {
  return state.devices.filter((d) => d.gymId === gymId);
}

export function listAllDevices(): BiometricDevice[] {
  return [...state.devices];
}

export function findDeviceBySn(sn: string): BiometricDevice | undefined {
  const normalized = normalizeSerialNumber(sn);
  if (!normalized) return undefined;
  return state.devices.find((d) => d.serialNumber === normalized);
}

export function findDeviceById(id: string, gymId?: string): BiometricDevice | undefined {
  return state.devices.find((d) => d.id === id && (!gymId || d.gymId === gymId));
}

export function registerDevice(input: {
  gymId: string;
  name: string;
  brand?: BiometricBrand;
  serialNumber: string;
  connectionType?: BiometricConnectionType;
  branchName?: string;
}): BiometricDevice {
  const serialNumber = normalizeSerialNumber(input.serialNumber);
  if (!serialNumber) {
    throw new AppError(400, 'INVALID_SERIAL', 'Device serial number is required');
  }
  if (state.devices.some((d) => d.serialNumber === serialNumber)) {
    throw new AppError(
      409,
      'DUPLICATE_SERIAL',
      `Device serial number ${serialNumber} is already registered`
    );
  }
  const device: BiometricDevice = {
    id: `bio_dev_${crypto.randomBytes(6).toString('hex')}`,
    gymId: input.gymId,
    name: sanitizeAdmsField(input.name, 80) || 'Biometric Terminal',
    brand: input.brand ?? 'ESSL',
    serialNumber,
    connectionType: input.connectionType ?? 'ADMS',
    ...(input.branchName ? { branchName: sanitizeAdmsField(input.branchName, 80) } : {}),
    lastSeenAt: null,
    createdAt: new Date().toISOString(),
  };
  state.devices.unshift(device);
  persist();
  return device;
}

export function deleteDevice(id: string, gymId?: string): boolean {
  const idx = state.devices.findIndex((d) => d.id === id && (!gymId || d.gymId === gymId));
  if (idx === -1) return false;
  state.devices.splice(idx, 1);
  persist();
  return true;
}

export function recordDeviceHeartbeat(sn: string): BiometricDevice | null {
  const device = findDeviceBySn(sn);
  if (!device) return null;
  device.lastSeenAt = new Date().toISOString();
  persist(true);
  return device;
}

export function recordPunchLog(input: {
  gymId: string;
  deviceId: string;
  deviceSn: string;
  memberId?: string;
  memberCode?: string;
  memberName?: string;
  pin: string;
  punchedAt?: string | Date;
  verifyMode?: string;
}): BiometricAttendance {
  const punchedDate = input.punchedAt ? new Date(input.punchedAt) : new Date();
  const punchedAt = Number.isNaN(punchedDate.getTime())
    ? new Date().toISOString()
    : punchedDate.toISOString();
  const entry: BiometricAttendance = {
    id: `bio_att_${crypto.randomBytes(6).toString('hex')}`,
    gymId: input.gymId,
    deviceId: input.deviceId,
    deviceSn: normalizeSerialNumber(input.deviceSn),
    ...(input.memberId ? { memberId: input.memberId } : {}),
    ...(input.memberCode ? { memberCode: input.memberCode } : {}),
    ...(input.memberName ? { memberName: input.memberName } : {}),
    pin: sanitizePin(input.pin),
    punchedAt,
    verifyMode: sanitizeAdmsField(input.verifyMode || 'BIOMETRIC', 32) || 'BIOMETRIC',
  };
  state.attendance.unshift(entry);
  if (state.attendance.length > MAX_ATTENDANCE) {
    state.attendance.length = MAX_ATTENDANCE;
  }
  persist(true);
  return entry;
}

export function listAttendanceForGym(gymId: string, limit = 100): BiometricAttendance[] {
  const cap = Math.max(1, Math.min(limit, MAX_ATTENDANCE));
  const out: BiometricAttendance[] = [];
  for (const row of state.attendance) {
    if (row.gymId === gymId) {
      out.push(row);
      if (out.length >= cap) break;
    }
  }
  return out;
}

export function listAllAttendance(limit = 100): BiometricAttendance[] {
  return state.attendance.slice(0, Math.max(1, Math.min(limit, MAX_ATTENDANCE)));
}

export function queueCommand(input: {
  gymId: string;
  deviceId: string;
  deviceSn: string;
  memberId?: string;
  pin: string;
  action: BiometricCommandAction;
  commandText: string;
}): BiometricCommand {
  const now = new Date().toISOString();
  const cmdId = String(state.nextCmdSeq++);
  const cmd: BiometricCommand = {
    id: `bio_cmd_${crypto.randomBytes(6).toString('hex')}`,
    gymId: input.gymId,
    deviceId: input.deviceId,
    deviceSn: normalizeSerialNumber(input.deviceSn),
    cmdId,
    ...(input.memberId ? { memberId: input.memberId } : {}),
    pin: sanitizePin(input.pin),
    action: input.action,
    commandText: input.commandText,
    status: 'PENDING',
    createdAt: now,
    updatedAt: now,
  };
  state.commands.unshift(cmd);
  if (state.commands.length > MAX_COMMANDS) {
    state.commands.length = MAX_COMMANDS;
  }
  persist();
  return cmd;
}

export function queueMemberBiometricSync(
  gymId: string,
  member: {
    id: string;
    memberCode: string;
    fullName: string;
    endDate?: Date | string | null;
    active: boolean;
  },
  deviceId?: string
): BiometricCommand[] {
  const targets = deviceId
    ? state.devices.filter((d) => d.gymId === gymId && d.id === deviceId)
    : listDevicesForGym(gymId);
  if (targets.length === 0) return [];

  const pin = memberCodeToPin(member.memberCode);
  const action: BiometricCommandAction = member.active ? 'ENABLE' : 'BLOCK';
  const commandText = buildAdmsCommandText({
    action,
    pin,
    name: member.fullName,
    endDate: member.endDate,
  });

  return targets.map((device) =>
    queueCommand({
      gymId,
      deviceId: device.id,
      deviceSn: device.serialNumber,
      memberId: member.id,
      pin,
      action,
      commandText,
    })
  );
}

export function popPendingCommandsForSn(sn: string): BiometricCommand[] {
  const normalized = normalizeSerialNumber(sn);
  if (!normalized) return [];
  const pending: BiometricCommand[] = [];
  const now = new Date().toISOString();
  // Iterate oldest -> newest so device executes commands in enqueue order
  for (let i = state.commands.length - 1; i >= 0; i--) {
    const cmd = state.commands[i];
    if (cmd.deviceSn === normalized && cmd.status === 'PENDING') {
      cmd.status = 'SENT';
      cmd.updatedAt = now;
      pending.push(cmd);
    }
  }
  if (pending.length > 0) persist();
  return pending;
}

export function ackCommand(
  sn: string,
  cmdId: string,
  returnCode: string
): BiometricCommand | null {
  const normalized = normalizeSerialNumber(sn);
  const targetId = String(cmdId).trim();
  const cmd = state.commands.find((c) => c.deviceSn === normalized && c.cmdId === targetId);
  if (!cmd) return null;
  const code = String(returnCode).trim();
  cmd.returnCode = code;
  cmd.status = code === '0' ? 'EXECUTED' : 'FAILED';
  cmd.updatedAt = new Date().toISOString();
  persist();
  return cmd;
}

export function listCommandsForGym(gymId: string, limit = 100): BiometricCommand[] {
  const cap = Math.max(1, Math.min(limit, MAX_COMMANDS));
  const out: BiometricCommand[] = [];
  for (const row of state.commands) {
    if (row.gymId === gymId) {
      out.push(row);
      if (out.length >= cap) break;
    }
  }
  return out;
}

export function listAllCommands(limit = 100): BiometricCommand[] {
  return state.commands.slice(0, Math.max(1, Math.min(limit, MAX_COMMANDS)));
}
