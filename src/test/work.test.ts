import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localDateKey, readDeliveries, RETENTION_MS, type Delivery } from "@/lib/deliveries";
import { readWork, shiftSnapshot, weeklySummary, weekRange, type ActiveShift, type WorkConfig } from "@/lib/work";

const now = new Date(2026, 10, 21, 12).getTime();
const config: WorkConfig = { company: "Empresa", shift: "Manhã", dailyCents: 8000, weekStartsOn: 1 };
beforeEach(() => { vi.stubGlobal("indexedDB", new IDBFactory()); vi.spyOn(Date, "now").mockReturnValue(now); });

describe("local work rules", () => {
  it("starts the local week on each configured weekday", () => {
    for (let weekday = 0; weekday < 7; weekday++) {
      const range = weekRange(now, weekday);
      expect(new Date(range.start).getDay()).toBe(weekday);
      expect(new Date(range.start).getHours()).toBe(3);
      expect(range.start).toBeLessThanOrEqual(now);
      expect(range.end).toBeGreaterThan(now);
    }
    expect(localDateKey(weekRange(now, 1).start)).toBe("2026-11-16");
    expect(localDateKey(weekRange(now, 0).start)).toBe("2026-11-15");
  });
  it("includes only registered allowances once and platform records inside the week", () => {
    const records: Delivery[] = [
      { id: "99", platform: "99Food", cents: 1250, createdAt: now },
      { id: "i", platform: "iFood", cents: 850, createdAt: now },
      { id: "h", platform: "Entregas da Casa", cents: 1500, createdAt: now },
      { id: "old", platform: "99Food", cents: 500, createdAt: new Date(2026, 10, 15, 12).getTime() },
    ];
    const summary = weeklySummary(records, { "2026-11-21": 8000, "2026-11-20": 9000, "2026-11-15": 10000 }, now, 1);
    expect(summary.count).toBe(3);
    expect(summary.allowanceCents).toBe(17000);
    expect(summary.totalCents).toBe(20600);
    expect(summary.platforms["Entregas da Casa"]).toEqual({ count: 1, cents: 1500 });
  });
  it("keeps immutable shift totals and assigns a date allowance to only one closed shift", () => {
    const active: ActiveShift = { id: "a", startedAt: now - 3600000, config };
    const record: Delivery = { id: "d", platform: "99Food", cents: 1250, createdAt: now - 1000 };
    const first = shiftSnapshot(active, now, [record], { [localDateKey(now)]: 8000 }, []);
    expect(first.totalCents).toBe(9250);
    expect(first.count).toBe(1);
    const second = shiftSnapshot({ ...active, id: "b", startedAt: now }, now + 3600000, [record], { [localDateKey(now)]: 8000 }, [first]);
    expect(second.totalCents).toBe(0);
    expect(second.count).toBe(0);
    expect(first.totalCents).toBe(9250);
  });
  it("upgrades v2 without deleting valid legacy data, reuses the allowance, persists active state and closes only once", async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("confirmacao-entregas", 2);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("deliveries", { keyPath: "id" });
        request.result.createObjectStore("allowances", { keyPath: "date" });
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(["deliveries", "allowances"], "readwrite");
        tx.objectStore("deliveries").put({ id: "legacy", platform: "iFood", cents: 850, createdAt: now - 8 * 86400000 });
        tx.objectStore("deliveries").put({ id: "expired", platform: "99Food", cents: 100, createdAt: now - RETENTION_MS - 1 });
        tx.objectStore("allowances").put({ date: localDateKey(now), cents: 7000 });
        tx.oncomplete = () => { db.close(); resolve(); };
      };
    });
    const original = await readWork();
    expect(original.allowances[localDateKey(now)]).toBe(7000);
    expect((await readDeliveries()).map(row => row.id)).toEqual(["legacy"]);
    await readWork({ config, date: localDateKey(now) });
    const started = await readWork({ start: true });
    expect((await readWork()).active).toEqual(started.active);
    await expect(readWork({ start: true })).rejects.toThrow("Já existe");
    const id = started.active?.id;
    if (!id) throw new Error("Missing active shift");
    const closed = await readWork({ end: id });
    expect(closed.active).toBeNull();
    expect(closed.shifts[0]?.totalCents).toBe(8000);
    expect(closed.allowances[localDateKey(now)]).toBe(8000);
    await expect(readWork({ end: id })).rejects.toThrow("já foi encerrado");
    expect((await readWork()).shifts).toHaveLength(1);
    expect((await readDeliveries())[0]?.id).toBe("legacy");
  });
  it("expires closed summaries after ten days but never expires the active shift", async () => {
    await readWork({ config, date: localDateKey(now) });
    const started = await readWork({ start: true });
    vi.spyOn(Date, "now").mockReturnValue(now + RETENTION_MS + 1);
    expect((await readWork()).active?.id).toBe(started.active?.id);
    const id = started.active?.id;
    if (!id) throw new Error("Missing active shift");
    const closedAt = now + RETENTION_MS + 1;
    await readWork({ end: id });
    vi.spyOn(Date, "now").mockReturnValue(closedAt + RETENTION_MS);
    expect((await readWork()).shifts).toHaveLength(1);
    vi.spyOn(Date, "now").mockReturnValue(closedAt + RETENTION_MS + 1);
    expect((await readWork()).shifts).toHaveLength(0);
  });
});
it("closes the day without a saved company or shift: 99Food + iFood + Da Casa + diária, once", async () => {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("confirmacao-entregas");
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  const { openDB } = await import("@/lib/deliveries");
  const db = await openDB();
  await new Promise<void>(resolve => {
    const tx = db.transaction(["deliveries", "allowances"], "readwrite");
    tx.objectStore("deliveries").put({ id: "a", platform: "99Food", cents: 1400, createdAt: now - 7200000 });
    tx.objectStore("deliveries").put({ id: "b", platform: "iFood", cents: 6100, createdAt: now - 3600000 });
    tx.objectStore("deliveries").put({ id: "c", platform: "Entregas da Casa", cents: 600, createdAt: now - 60000 });
    tx.objectStore("allowances").put({ date: localDateKey(now), cents: 6000 });
    tx.oncomplete = () => { db.close(); resolve(); };
  });
  const started = await readWork({ start: true });
  const closed = await readWork({ end: started.active?.id ?? "" });
  expect(closed.shifts).toHaveLength(1);
  expect(closed.shifts[0]?.totalCents).toBe(14100);
  expect((await readDeliveries())).toHaveLength(3);
});
