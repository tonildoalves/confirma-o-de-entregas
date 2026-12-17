export type Platform = "99Food" | "iFood" | "Entregas da Casa";
export type Delivery = { id: string; platform: Platform; cents: number; createdAt: number };
export const RETENTION_MS = 10 * 24 * 60 * 60 * 1000;

export function parseBRL(value: string): number | null {
  const normalized = value.trim().replace(/^R\$\s*/, "");
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(normalized) && !/^\d+\.\d{1,2}$/.test(normalized)) return null;
  const decimal = normalized.includes(",") ? normalized.replaceAll(".", "").replace(",", ".") : normalized;
  const cents = Math.round(Number(decimal) * 100);
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : null;
}

export const money = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
export const isRecent = (record: Delivery, now: number) => record.createdAt >= now - RETENTION_MS;
export function operationalDayStart(timestamp: number) {
  const date = new Date(timestamp);
  date.setHours(3, 0, 0, 0);
  if (timestamp < date.getTime()) date.setDate(date.getDate() - 1);
  return date.getTime();
}

export function getOperationalDateKey(timestamp: number) {
  const date = new Date(operationalDayStart(timestamp));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export const localDateKey = getOperationalDateKey;

export function platformHistory(records: Delivery[], platform: Platform) {
  const groups = new Map<string, Delivery[]>();
  for (const record of records.filter(record => record.platform === platform).sort((a, b) => b.createdAt - a.createdAt)) {
    const key = localDateKey(record.createdAt);
    const group = groups.get(key) ?? [];
    group.push(record);
    groups.set(key, group);
  }
  return Array.from(groups, ([date, records]) => ({ date, records }));
}

export function daySummary(records: Delivery[], now: number, allowances: Record<string, number>) {
  const today = records.filter(record => localDateKey(record.createdAt) === localDateKey(now));
  const food99Cents = today.filter(record => record.platform === "99Food").reduce((sum, record) => sum + record.cents, 0);
  const ifoodCents = today.filter(record => record.platform === "iFood").reduce((sum, record) => sum + record.cents, 0);
  const houseCents = today.filter(record => record.platform === "Entregas da Casa").reduce((sum, record) => sum + record.cents, 0);
  const allowanceCents = allowances[localDateKey(now)] ?? 0;
  return { food99Cents, ifoodCents, houseCents, allowanceCents, totalCents: allowanceCents + food99Cents + ifoodCents + houseCents };
}
export function dailyTotals(records: Delivery[], now: number) {
  const date = getOperationalDateKey(now);
  const today = records.filter(record => getOperationalDateKey(record.createdAt) === date);
  return {
    food99: today.filter(record => record.platform === "99Food").length,
    ifood: today.filter(record => record.platform === "iFood").length,
    house: today.filter(record => record.platform === "Entregas da Casa").length,
    count: today.length,
    cents: today.reduce((total, record) => total + record.cents, 0),
  };
}

export function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("confirmacao-entregas", 3);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("deliveries")) db.createObjectStore("deliveries", { keyPath: "id" });
      if (!db.objectStoreNames.contains("allowances")) db.createObjectStore("allowances", { keyPath: "date" });
      if (!db.objectStoreNames.contains("work")) db.createObjectStore("work", { keyPath: "id" });
      if (!db.objectStoreNames.contains("shifts")) db.createObjectStore("shifts", { keyPath: "id" });
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Feche outras abas do app e tente novamente."));
  });
}

export async function readAllowance(date: string, cents?: number): Promise<number> {
  if (cents !== undefined && (!Number.isSafeInteger(cents) || cents < 0)) throw new Error("Valor monetário inválido.");
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("allowances", cents === undefined ? "readonly" : "readwrite");
    const store = transaction.objectStore("allowances");
    if (cents !== undefined) store.put({ date, cents });
    const request = store.get(date);
    let value = 0;
    request.onsuccess = () => { value = request.result?.cents ?? 0; };
    transaction.oncomplete = () => { db.close(); resolve(value); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Não foi possível salvar a diária.")); };
  });
}


export type WorkPreferences = { company: string; weekStartsOn: number; companies: string[] };
export type WeeklySummary = { start: number; end: number; allowanceCents: number; food99Cents: number; ifoodCents: number; houseCents: number; totalCents: number };

export async function readWorkSetup(): Promise<{ preferences: WorkPreferences; companies: string[]; allowances: Record<string, number> }> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["work", "allowances"], "readonly");
    const workStore = transaction.objectStore("work");
    const workRequest = workStore.get("preferences");
    const legacyRequest = workStore.get("config");
    const companiesRequest = workStore.get("companies");
    const allowanceRequest = transaction.objectStore("allowances").getAll();
    transaction.oncomplete = () => {
      const saved = workRequest.result?.value as Partial<WorkPreferences> | undefined;
      const legacy = legacyRequest.result?.value as { company?: string; weekStartsOn?: number } | undefined;
      const source = saved ?? legacy;
      const rawDay = source?.weekStartsOn;
      const companies = Array.isArray(companiesRequest.result?.value)
        ? companiesRequest.result.value.filter((name: unknown): name is string => typeof name === "string")
        : [];
      const preferences: WorkPreferences = {
        company: typeof source?.company === "string" ? source.company : "",
        weekStartsOn: Number.isInteger(rawDay) && (rawDay as number) >= 0 && (rawDay as number) <= 6 ? rawDay as number : 0,
        companies,
      };
      const allowances = Object.fromEntries((allowanceRequest.result as { date: string; cents: number }[]).map(row => [row.date, row.cents]));
      db.close();
      resolve({ preferences, companies, allowances });
    };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Não foi possível carregar as configurações.")); };
  });
}

export async function saveDailySetup(date: string, cents: number, company: string, weekStartsOn: number): Promise<void> {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new Error("Valor da diária inválido.");
  if (!company.trim()) throw new Error("Informe o nome da empresa.");
  if (!Number.isInteger(weekStartsOn) || weekStartsOn < 0 || weekStartsOn > 6) throw new Error("Escolha o início da semana.");
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["work", "allowances"], "readwrite");
    const workStore = transaction.objectStore("work");
    const existingRequest = workStore.get("companies");
    existingRequest.onsuccess = () => {
      const existing = Array.isArray(existingRequest.result?.value)
        ? existingRequest.result.value.filter((name: unknown): name is string => typeof name === "string")
        : [];
      const companies = Array.from(new Set([...existing, company.trim()]));
      workStore.put({ id: "companies", value: companies });
      workStore.put({ id: "preferences", value: { company: company.trim(), weekStartsOn } });
    };
    transaction.objectStore("allowances").put({ date, cents });
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Não foi possível salvar as configurações.")); };
  });
}


export async function deleteSavedCompany(company: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("work", "readwrite");
    const store = transaction.objectStore("work");
    const request = store.get("companies");
    request.onsuccess = () => {
      const existing = Array.isArray(request.result?.value) ? request.result.value.filter((name: unknown): name is string => typeof name === "string") : [];
      store.put({ id: "companies", value: existing.filter((name: string) => name !== company) });
      const prefs = store.get("preferences");
      prefs.onsuccess = () => {
        const value = prefs.result?.value as { company?: string; weekStartsOn?: number } | undefined;
        if (value?.company === company) store.put({ id: "preferences", value: { ...value, company: "" } });
      };
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Não foi possível excluir a empresa.")); };
  });
}

export function weeklySummary(records: Delivery[], allowances: Record<string, number>, now: number, weekStartsOn: number): WeeklySummary {
  const startDate = new Date(operationalDayStart(now));
  startDate.setHours(3, 0, 0, 0);
  startDate.setDate(startDate.getDate() - (startDate.getDay() - weekStartsOn + 7) % 7);
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + 7);
  const start = startDate.getTime();
  const end = endDate.getTime();
  const startKey = localDateKey(start);
  const endKey = localDateKey(end);
  const inWeek = records.filter(record => record.createdAt >= start && record.createdAt < end);
  const allowanceCents = Object.entries(allowances).filter(([date]) => date >= startKey && date < endKey).reduce((sum, [, value]) => sum + value, 0);
  const food99Cents = inWeek.filter(record => record.platform === "99Food").reduce((sum, record) => sum + record.cents, 0);
  const ifoodCents = inWeek.filter(record => record.platform === "iFood").reduce((sum, record) => sum + record.cents, 0);
  const houseCents = inWeek.filter(record => record.platform === "Entregas da Casa").reduce((sum, record) => sum + record.cents, 0);
  return { start, end, allowanceCents, food99Cents, ifoodCents, houseCents, totalCents: allowanceCents + food99Cents + ifoodCents + houseCents };
}

// Every read/mutation prunes expired rows in the same committed transaction.
export type BackupData = {
  version: 1;
  exportedAt: number;
  deliveries: Delivery[];
  allowances: { date: string; cents: number }[];
  work: { id: string; value: unknown }[];
  shifts: unknown[];
};

export async function exportBackup(): Promise<BackupData> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["deliveries", "allowances", "work", "shifts"], "readonly");
    const requests = [
      transaction.objectStore("deliveries").getAll(),
      transaction.objectStore("allowances").getAll(),
      transaction.objectStore("work").getAll(),
      transaction.objectStore("shifts").getAll(),
    ];
    transaction.oncomplete = () => {
      db.close();
      const [deliveriesRequest, allowancesRequest, workRequest, shiftsRequest] = requests;
      resolve({
        version: 1,
        exportedAt: Date.now(),
        deliveries: (deliveriesRequest?.result ?? []) as Delivery[],
        allowances: allowancesRequest?.result ?? [],
        work: workRequest?.result ?? [],
        shifts: shiftsRequest?.result ?? [],
      });
    };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Não foi possível exportar o backup.")); };
  });
}

export async function readDeliveries(change?: { add: Delivery } | { remove: string }): Promise<Delivery[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("deliveries", "readwrite");
    const store = transaction.objectStore("deliveries");
    if (change && "add" in change) store.add(change.add);
    if (change && "remove" in change) store.delete(change.remove);
    const request = store.getAll();
    let records: Delivery[] = [];
    request.onsuccess = () => {
      const now = Date.now();
      const all = request.result as Delivery[];
      records = all.filter(record => isRecent(record, now)).sort((a, b) => b.createdAt - a.createdAt);
      for (const record of all) if (!isRecent(record, now)) store.delete(record.id);
    };
    transaction.oncomplete = () => { db.close(); resolve(records); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Não foi possível salvar neste aparelho.")); };
    transaction.onerror = () => { /* onabort handles failure; never claim a record was saved early. */ };
  });
}