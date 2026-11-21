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
export function localDateKey(timestamp: number) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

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
  const date = new Date(now).toDateString();
  const today = records.filter(record => new Date(record.createdAt).toDateString() === date);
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

// Every read/mutation prunes expired rows in the same committed transaction.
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