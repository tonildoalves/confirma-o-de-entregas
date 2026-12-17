import { localDateKey, openDB, operationalDayStart, RETENTION_MS, type Delivery, type Platform } from "@/lib/deliveries";

export const SHIFT_NAMES = ["Manhã", "Tarde", "Noite", "Integral"] as const;
export const WEEKDAYS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"] as const;
export type WorkConfig = { company: string; shift: typeof SHIFT_NAMES[number]; dailyCents: number; weekStartsOn: number };
export type ActiveShift = { id: string; startedAt: number; config: WorkConfig };
export type PlatformAmounts = Record<Platform, { count: number; cents: number }>;
export type Summary = { platforms: PlatformAmounts; allowanceCents: number; count: number; totalCents: number };
export type ClosedShift = ActiveShift & Summary & { endedAt: number; allowanceDates: string[] };
export type WorkState = { config: WorkConfig | null; active: ActiveShift | null; shifts: ClosedShift[]; allowances: Record<string, number> };

export function validConfig(config: WorkConfig) {
  return Boolean(config.company.trim()) && SHIFT_NAMES.includes(config.shift) && Number.isSafeInteger(config.dailyCents) && config.dailyCents >= 0 && Number.isInteger(config.weekStartsOn) && config.weekStartsOn >= 0 && config.weekStartsOn <= 6;
}

export function summarize(records: Delivery[], allowances: Record<string, number>): Summary {
  const platforms: PlatformAmounts = { "99Food": { count: 0, cents: 0 }, "iFood": { count: 0, cents: 0 }, "Entregas da Casa": { count: 0, cents: 0 } };
  for (const record of records) { platforms[record.platform].count += 1; platforms[record.platform].cents += record.cents; }
  const allowanceCents = Object.values(allowances).reduce((sum, cents) => sum + cents, 0);
  return { platforms, allowanceCents, count: records.length, totalCents: records.reduce((sum, record) => sum + record.cents, allowanceCents) };
}

export function weekRange(now: number, startsOn: number) {
  const start = new Date(operationalDayStart(now));
  start.setHours(3, 0, 0, 0);
  start.setDate(start.getDate() - (start.getDay() - startsOn + 7) % 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start: start.getTime(), end: end.getTime() };
}

export function weeklySummary(records: Delivery[], allowances: Record<string, number>, now: number, startsOn: number) {
  const range = weekRange(now, startsOn);
  const startKey = localDateKey(range.start);
  const endKey = localDateKey(range.end);
  const daily = Object.fromEntries(Object.entries(allowances).filter(([date]) => date >= startKey && date < endKey));
  return { ...summarize(records.filter(record => record.createdAt >= range.start && record.createdAt < range.end), daily), ...range };
}

export function shiftSnapshot(active: ActiveShift, endedAt: number, records: Delivery[], allowances: Record<string, number>, previous: ClosedShift[]): ClosedShift {
  if (endedAt < active.startedAt) throw new Error("O horário de encerramento é anterior ao início.");
  const used = new Set(previous.flatMap(shift => shift.allowanceDates));
  const daily = Object.fromEntries(Object.entries(allowances).filter(([date]) => date >= localDateKey(active.startedAt) && date <= localDateKey(endedAt) && !used.has(date)));
  return { ...active, endedAt, ...summarize(records.filter(record => record.createdAt >= active.startedAt && record.createdAt < endedAt), daily), allowanceDates: Object.keys(daily) };
}

function localDayStart(now: number) { return operationalDayStart(now); }

// Date-only allowances remain while any portion of that local day is inside retention.
function expiredDate(date: string, now: number) {
  const [year, month, day] = date.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) return false;
  return new Date(year, month - 1, day + 1).getTime() <= now - RETENTION_MS;
}

export async function readWork(change?: { config: WorkConfig; date: string } | { start: true } | { end: string }): Promise<WorkState> {
  if (change && "config" in change && !validConfig(change.config)) throw new Error("Confira a empresa, o turno e os valores.");
  if (change && "config" in change && change.date !== localDateKey(Date.now())) throw new Error("O dia mudou. Reabra a configuração.");
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["work", "shifts", "allowances", "deliveries"], "readwrite");
    const work = tx.objectStore("work"), shiftsStore = tx.objectStore("shifts"), allowanceStore = tx.objectStore("allowances"), deliveriesStore = tx.objectStore("deliveries");
    const requests = [work.get("config"), work.get("active"), shiftsStore.getAll(), allowanceStore.getAll(), deliveriesStore.getAll()];
    let remaining = requests.length;
    let result: WorkState | null = null;
    let failure: Error | null = null;
    for (const request of requests) request.onsuccess = () => {
      remaining -= 1;
      if (remaining !== 0) return;
      const now = Date.now();
      let config = (requests[0]?.result?.value ?? null) as WorkConfig | null;
      let active = (requests[1]?.result?.value ?? null) as ActiveShift | null;
      const allShifts = (requests[2]?.result ?? []) as ClosedShift[];
      const shifts = allShifts.filter(shift => shift.endedAt >= now - RETENTION_MS);
      for (const shift of allShifts) if (shift.endedAt < now - RETENTION_MS) shiftsStore.delete(shift.id);
      const daily = (requests[3]?.result ?? []) as { date: string; cents: number }[];
      const allowances: Record<string, number> = {};
      for (const row of daily) { if (expiredDate(row.date, now)) allowanceStore.delete(row.date); else allowances[row.date] = row.cents; }
      const rows = (requests[4]?.result ?? []) as Delivery[];
      const records = rows.filter(row => row.createdAt >= now - RETENTION_MS);
      for (const row of rows) if (row.createdAt < now - RETENTION_MS) deliveriesStore.delete(row.id);
      try {
        if (change && "config" in change) {
          config = { ...change.config, company: change.config.company.trim() };
          work.put({ id: "config", value: config });
          allowanceStore.put({ date: change.date, cents: config.dailyCents });
          allowances[change.date] = config.dailyCents;
        }
        if (change && "start" in change) {
          if (active) throw new Error("Já existe um turno ativo. Encerre-o antes de iniciar outro.");
          // Daily closing must not require a saved company/shift; fall back to a neutral config.
          const used = config ?? { company: "Trabalho diário", shift: "Integral", dailyCents: allowances[localDateKey(now)] ?? 0, weekStartsOn: 1 };
          active = { id: crypto.randomUUID(), startedAt: localDayStart(now), config: { ...used } };
          work.put({ id: "active", value: active });
        }
        if (change && "end" in change) {
          if (!active || active.id !== change.end) throw new Error("Este turno já foi encerrado ou mudou. Reabra a página.");
          const closed = shiftSnapshot(active, now, records, allowances, shifts);
          shiftsStore.add(closed);
          shifts.unshift(closed);
          work.delete("active");
          active = null;
        }
        result = { config, active, shifts: shifts.sort((a, b) => b.endedAt - a.endedAt), allowances };
      } catch (error) { failure = error instanceof Error ? error : new Error("Não foi possível salvar o turno."); tx.abort(); }
    };
    tx.oncomplete = () => { db.close(); if (result) resolve(result); else reject(new Error("Não foi possível ler o trabalho.")); };
    tx.onabort = () => { db.close(); reject(failure ?? tx.error ?? new Error("Não foi possível salvar neste aparelho.")); };
  });
}