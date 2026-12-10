import { describe, expect, it } from "vitest";

import { explainMatch, signalLevel } from "@/lib/campus";

describe("match explanation", () => {
  it("names a signal Strong from 70, Partial from 40, otherwise Weak", () => {
    expect(signalLevel(100)).toBe("Strong");
    expect(signalLevel(70)).toBe("Strong");
    expect(signalLevel(69)).toBe("Partial");
    expect(signalLevel(40)).toBe("Partial");
    expect(signalLevel(39)).toBe("Weak");
    expect(signalLevel(Number.NaN)).toBe("Weak");
  });
  it("explains description, appearance, place and time in that order", () => {
    const signals = explainMatch({ semantic: 95, visual: 55, location: 100, time: 10 });
    expect(signals.map((s) => s.label)).toEqual(["Description", "Appearance", "Place", "Time"]);
    expect(signals.map((s) => s.level)).toEqual(["Strong", "Partial", "Strong", "Weak"]);
    expect(signals[3]?.text).toBe("The timing does not fit well.");
  });
});
