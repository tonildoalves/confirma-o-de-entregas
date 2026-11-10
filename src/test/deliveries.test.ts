import { describe, expect, it } from "vitest";
import { dailyTotals, isRecent, parseBRL, RETENTION_MS, type Delivery } from "@/lib/deliveries";
import { offlineDisabled } from "@/lib/offline";

describe("delivery rules", () => {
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
    expect(dailyTotals(records, now)).toEqual({ food99: 1, ifood: 1, count: 2, cents: 2085 });
    expect(dailyTotals(records.filter(record => record.id !== "1"), now)).toEqual({ food99: 0, ifood: 1, count: 1, cents: 850 });
  });
  it("keeps recent records and expires only records older than seven full days", () => {
    const now = new Date(2026, 10, 10, 12).getTime();
    expect(RETENTION_MS).toBe(604800000);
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