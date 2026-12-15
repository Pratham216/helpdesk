import { describe, expect, it } from "vitest";
import { isBreached, responseDueAt, SLA_HOURS, slaState } from "../src/domain/sla.js";

const created = new Date("2026-12-15T09:00:00.000Z");
const hours = (h: number) => new Date(created.getTime() + h * 60 * 60 * 1000);

describe("SLA breach calculation", () => {
  it("uses 2h / 8h / 24h / 72h deadlines by priority", () => {
    expect(SLA_HOURS).toEqual({ critical: 2, high: 8, medium: 24, low: 72 });
    expect(responseDueAt(created, "critical")).toEqual(hours(2));
    expect(responseDueAt(created, "high")).toEqual(hours(8));
    expect(responseDueAt(created, "medium")).toEqual(hours(24));
    expect(responseDueAt(created, "low")).toEqual(hours(72));
  });

  it("is not breached before the deadline when nobody has responded", () => {
    const due = responseDueAt(created, "critical");
    expect(isBreached({ responseDueAt: due }, hours(1.99))).toBe(false);
  });

  it("is not breached exactly at the deadline", () => {
    const due = responseDueAt(created, "critical");
    expect(isBreached({ responseDueAt: due }, hours(2))).toBe(false);
  });

  it("is breached once the deadline passes with no response", () => {
    const due = responseDueAt(created, "critical");
    expect(isBreached({ responseDueAt: due }, hours(2.01))).toBe(true);
  });

  it("is not breached when the response came in time, however late it is now", () => {
    const due = responseDueAt(created, "high");
    expect(isBreached({ responseDueAt: due, firstRespondedAt: hours(7) }, hours(500))).toBe(false);
  });

  it("stays breached when the response came after the deadline", () => {
    const due = responseDueAt(created, "high");
    expect(isBreached({ responseDueAt: due, firstRespondedAt: hours(9) }, hours(9))).toBe(true);
  });

  it("reports time remaining only while waiting for a response", () => {
    const due = responseDueAt(created, "medium");
    expect(slaState({ responseDueAt: due }, hours(20)).msRemaining).toBe(4 * 60 * 60 * 1000);
    expect(slaState({ responseDueAt: due }, hours(30)).msRemaining).toBe(-6 * 60 * 60 * 1000);
    expect(slaState({ responseDueAt: due, firstRespondedAt: hours(1) }, hours(30)).msRemaining).toBeNull();
  });
});
