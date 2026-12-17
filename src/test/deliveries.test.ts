import { describe, expect, it } from "vitest";
import { dailyTotals, daySummary, getOperationalDateKey, localDateKey, platformHistory, isRecent, parseBRL, RETENTION_MS, weeklySummary, type Delivery } from "@/lib/deliveries";
import { offlineDisabled } from "@/lib/offline";

describe("delivery rules", () => {
  it("assigns every platform to the local operational day with a 03:00 cutoff across calendar boundaries", () => {
    const cases = [
      [new Date(2026, 0, 31, 23, 59), "2026-01-31"],
      [new Date(2026, 1, 1, 0, 30), "2026-01-31"],
      [new Date(2026, 1, 1, 2, 59, 59), "2026-01-31"],
      [new Date(2026, 1, 1, 3, 0), "2026-02-01"],
      [new Date(2026, 1, 2, 1, 0), "2026-02-01"],
      [new Date(2026, 0, 1, 1, 0), "2025-12-31"],
    ] as const;
    for (const [date, key] of cases) expect(getOperationalDateKey(date.getTime())).toBe(key);
    const previousMonday = new Date(2026, 0, 5, 23, 59).getTime();
    const afterMidnight = new Date(2026, 0, 6, 0, 30).getTime();
    expect(getOperationalDateKey(previousMonday)).toBe(getOperationalDateKey(afterMidnight));
    const now = new Date(2026, 0, 6, 3, 0).getTime();
    const records: Delivery[] = (["99Food", "iFood", "Entregas da Casa"] as const).map((platform, index) => ({ id: String(index), platform, cents: 100, createdAt: afterMidnight }));
    expect(dailyTotals(records, now).count).toBe(3);
    expect(daySummary(records, now, {}).totalCents).toBe(300);
    expect(platformHistory(records, "iFood")[0]?.date).toBe("2026-01-05");
  });

  it("includes today's allowance exactly once without counting it as a delivery or carrying it to another date", () => {
    const now = new Date(2026, 10, 10, 12).getTime();
    const tomorrow = new Date(2026, 10, 11, 12).getTime();
    const yesterday = new Date(2026, 10, 9, 12).getTime();
    const records: Delivery[] = [{ id: "1", platform: "99Food", cents: 1235, createdAt: now }, { id: "2", platform: "iFood", cents: 850, createdAt: now }];
    const allowances = { [localDateKey(now)]: 8000 };
    expect(daySummary(records, now, allowances)).toEqual({ allowanceCents: 8000, food99Cents: 1235, ifoodCents: 850, houseCents: 0, totalCents: 10085 });
    expect(dailyTotals(records, now).count).toBe(2);
    expect(daySummary(records, now, { ...allowances, [localDateKey(now)]: 9000 }).totalCents).toBe(11085);
    expect(daySummary(records, tomorrow, allowances).totalCents).toBe(0);
    expect(daySummary(records, yesterday, allowances).totalCents).toBe(0);
    expect(daySummary(records.slice(1), now, allowances).totalCents).toBe(8850);
  });
  it("groups retained histories by local date and platform without duplicates", () => {
    const now = new Date(2026, 10, 10, 12).getTime();
    const yesterday = new Date(2026, 10, 9, 12).getTime();
    const records: Delivery[] = [{ id: "1", platform: "99Food", cents: 100, createdAt: now }, { id: "2", platform: "iFood", cents: 200, createdAt: now }, { id: "3", platform: "99Food", cents: 300, createdAt: yesterday }];
    const groups = platformHistory(records, "99Food");
    expect(groups.map(group => group.date)).toEqual(["2026-11-10", "2026-11-09"]);
    expect(groups.flatMap(group => group.records.map(record => record.id))).toEqual(["1", "3"]);
    expect(platformHistory(records, "iFood").flatMap(group => group.records.map(record => record.id))).toEqual(["2"]);
  });
  it("counts and sums house deliveries alongside both legacy platforms and the allowance", () => {
    const now = new Date(2026, 10, 21, 12).getTime();
    const records: Delivery[] = [
      { id: "99", platform: "99Food", cents: 1235, createdAt: now },
      { id: "ifood", platform: "iFood", cents: 850, createdAt: now },
      { id: "house", platform: "Entregas da Casa", cents: 1500, createdAt: now },
      { id: "house-free", platform: "Entregas da Casa", cents: 0, createdAt: now },
      { id: "house-old", platform: "Entregas da Casa", cents: 2000, createdAt: now - 86400000 },
    ];
    expect(dailyTotals(records, now)).toEqual({ food99: 1, ifood: 1, house: 2, count: 4, cents: 3585 });
    expect(daySummary(records, now, { [localDateKey(now)]: 8000 })).toEqual({ food99Cents: 1235, ifoodCents: 850, houseCents: 1500, allowanceCents: 8000, totalCents: 11585 });
    const remaining = records.filter(record => record.id !== "house");
    expect(dailyTotals(remaining, now)).toEqual({ food99: 1, ifood: 1, house: 1, count: 3, cents: 2085 });
    expect(daySummary(remaining, now, { [localDateKey(now)]: 8000 }).totalCents).toBe(10085);
  });
  it("isolates house history by local date and preserves the two existing platform histories", () => {
    const now = new Date(2026, 10, 21, 12).getTime();
    const records: Delivery[] = [
      { id: "99", platform: "99Food", cents: 100, createdAt: now },
      { id: "ifood", platform: "iFood", cents: 200, createdAt: now },
      { id: "house", platform: "Entregas da Casa", cents: 300, createdAt: now },
      { id: "house-yesterday", platform: "Entregas da Casa", cents: 400, createdAt: now - 86400000 },
    ];
    const groups = platformHistory(records, "Entregas da Casa");
    expect(groups.map(group => group.date)).toEqual(["2026-11-21", "2026-11-20"]);
    expect(groups.flatMap(group => group.records.map(record => record.id))).toEqual(["house", "house-yesterday"]);
    expect(platformHistory(records, "99Food").flatMap(group => group.records.map(record => record.id))).toEqual(["99"]);
    expect(platformHistory(records, "iFood").flatMap(group => group.records.map(record => record.id))).toEqual(["ifood"]);
  });
  it("applies the same ten-day retention boundary to house deliveries", () => {
    const now = new Date(2026, 10, 21, 12).getTime();
    const record: Delivery = { id: "house", platform: "Entregas da Casa", cents: 1500, createdAt: now - RETENTION_MS };
    expect(isRecent(record, now)).toBe(true);
    expect(isRecent({ ...record, createdAt: record.createdAt - 1 }, now)).toBe(false);
  });
  it("calculates a configurable seven-day week and counts each daily allowance once", () => {
    const now = new Date(2026, 10, 21, 12).getTime(); // Saturday
    const records: Delivery[] = [
      { id: "99", platform: "99Food", cents: 1200, createdAt: now },
      { id: "ifood", platform: "iFood", cents: 800, createdAt: new Date(2026, 10, 18, 12).getTime() },
      { id: "outside", platform: "99Food", cents: 5000, createdAt: new Date(2026, 10, 15, 12).getTime() },
    ];
    const allowances = { "2026-11-16": 7000, "2026-11-20": 7000, "2026-11-15": 9000 };
    const week = weeklySummary(records, allowances, now, 1); // Monday through Sunday
    expect(new Date(week.start).getDay()).toBe(1);
    expect(new Date(week.end).getDay()).toBe(1);
    expect(week.allowanceCents).toBe(14000);
    expect(week.food99Cents).toBe(1200);
    expect(week.ifoodCents).toBe(800);
    expect(week.totalCents).toBe(16000);
    const wednesday = weeklySummary(records, allowances, now, 3); // Wednesday through Tuesday
    expect(new Date(wednesday.start).getDay()).toBe(3);
    expect(wednesday.allowanceCents).toBe(7000);
    expect(wednesday.totalCents).toBe(15000);
  });
  it("requires a value and accepts reais with cents", () => {
    expect(parseBRL("")).toBeNull();
    expect(parseBRL("R$ 12,35")).toBe(1235);
    expect(parseBRL("8.50")).toBe(850);
    expect(parseBRL("1.234,56")).toBe(123456);
    expect(parseBRL("0,00")).toBe(0);
    expect(parseBRL("-1,00")).toBeNull();
    expect(parseBRL("12,345")).toBeNull();
  });
  it("counts each platform and sums only today's deliveries", () => {
    const now = new Date(2026, 10, 10, 12).getTime();
    const records: Delivery[] = [
      { id: "1", platform: "99Food", cents: 1235, createdAt: now },
      { id: "2", platform: "iFood", cents: 850, createdAt: now },
      { id: "3", platform: "iFood", cents: 2000, createdAt: new Date(2026, 10, 9, 23).getTime() },
    ];
    expect(dailyTotals(records, now)).toEqual({ food99: 1, ifood: 1, house: 0, count: 2, cents: 2085 });
    expect(dailyTotals(records.filter(record => record.id !== "1"), now)).toEqual({ food99: 0, ifood: 1, house: 0, count: 1, cents: 850 });
  });
  it("keeps recent records and expires only records older than ten full days", () => {
    const now = new Date(2026, 10, 10, 12).getTime();
    expect(RETENTION_MS).toBe(864000000);
    const record: Delivery = { id: "1", platform: "99Food", cents: 1000, createdAt: now - RETENTION_MS };
    expect(isRecent(record, now)).toBe(true);
    expect(isRecent({ ...record, createdAt: record.createdAt - 1 }, now)).toBe(false);
    expect(isRecent({ ...record, createdAt: now - 1000 }, now)).toBe(true);
  });
});

it("permits published offline use but refuses development, preview, iframe and kill-switch contexts", () => {
  expect(offlineDisabled("confirma-entregas.lovable.app", true, false, "")).toBe(false);
  expect(offlineDisabled("localhost", false, false, "")).toBe(true);
  expect(offlineDisabled("id-preview--test.lovable.app", true, false, "")).toBe(true);
  expect(offlineDisabled("preview-v2--shop.example.com", true, false, "")).toBe(false);
  expect(offlineDisabled("example.com", true, true, "")).toBe(true);
  expect(offlineDisabled("example.com", true, false, "?sw=off")).toBe(true);
});