export type Platform = "99Food" | "iFood";
export type Delivery = { id: string; platform: Platform; cents: number; createdAt: number };
export const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export function parseBRL(value: string): number | null {
  const normalized = value.trim().replace(/^R\$\s*/, "");
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(normalized) && !/^\d+\.\d{1,2}$/.test(normalized)) return null;
  const decimal = normalized.includes(",") ? normalized.replaceAll(".", "").replace(",", ".") : normalized;
  const cents = Math.round(Number(decimal) * 100);
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : null;
}

export const money = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
export const isRecent = (record: Delivery, now: number) => record.createdAt >= now - RETENTION_MS;
export function dailyTotals(records: Delivery[], now: number) {
  const date = new Date(now).toDateString();
  const today = records.filter(record => new Date(record.createdAt).toDateString() === date);
  return {
    food99: today.filter(record => record.platform === "99Food").length,
    ifood: today.filter(record => record.platform === "iFood").length,
    count: today.length,
    cents: today.reduce((total, record) => total + record.cents, 0),
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("confirmacao-entregas", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("deliveries", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Feche outras abas do app e tente novamente."));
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