import { describe, expect, it } from "vitest";
import { isStatus, STATUS, STATUSES } from "./status";

describe("status", () => {
  it("has a label and hint for every stage, in order", () => {
    expect(STATUSES[0]).toBe("ready");
    for (const s of STATUSES) {
      expect(STATUS[s].label).not.toBe("");
      expect(STATUS[s].hint).not.toBe("");
    }
  });

  it("accepts only real stages", () => {
    expect(isStatus("applied")).toBe(true);
    expect(isStatus("Applied")).toBe(false);
    expect(isStatus(null)).toBe(false);
    expect(isStatus(undefined)).toBe(false);
  });
});
