import { describe, expect, it } from "vitest";
import { decimalToKobo, koboToDecimal } from "./money.js";

describe("decimalToKobo", () => {
  it("converts provider amounts to kobo", () => {
    expect(decimalToKobo("50000.00")).toBe(5_000_000);
    expect(decimalToKobo("9850.00")).toBe(985_000);
    expect(decimalToKobo("750")).toBe(75_000);
    expect(decimalToKobo("0.5")).toBe(50);
    expect(decimalToKobo("0.05")).toBe(5);
  });

  it("accepts Bachs' zero-padded amounts", () => {
    expect(decimalToKobo("100000.000000000000000000")).toBe(10_000_000);
  });

  it("refuses sub-kobo precision instead of rounding", () => {
    expect(() => decimalToKobo("10.005")).toThrow(/sub-kobo/);
  });

  it("refuses anything that isn't a plain positive decimal", () => {
    for (const bad of ["", "abc", "-5.00", "1,000.00", "1e5", "5."]) {
      expect(() => decimalToKobo(bad)).toThrow(/Invalid/);
    }
  });

  it("refuses amounts too large to hold exactly", () => {
    expect(() => decimalToKobo("999999999999999999.00")).toThrow(/too large/);
  });
});

describe("koboToDecimal", () => {
  it("converts kobo to provider amounts", () => {
    expect(koboToDecimal(5_000_000)).toBe("50000.00");
    expect(koboToDecimal(5)).toBe("0.05");
    expect(koboToDecimal(0)).toBe("0.00");
  });

  it("refuses fractional or negative kobo", () => {
    expect(() => koboToDecimal(1.5)).toThrow();
    expect(() => koboToDecimal(-100)).toThrow();
  });

  it("round-trips", () => {
    for (const amount of ["0.01", "49250.00", "250000.00"]) {
      expect(koboToDecimal(decimalToKobo(amount))).toBe(amount);
    }
  });
});
