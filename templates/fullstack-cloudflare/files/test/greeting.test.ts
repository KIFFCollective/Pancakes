import { describe, expect, it } from "vite-plus/test";
import { greeting } from "../server/services/greeting.ts";

describe("greeting", () => {
  it("adds the name when given", () => {
    expect(greeting("Hello", "Ada")).toBe("Hello, Ada!");
  });

  it("returns the base alone without a name", () => {
    expect(greeting("Hello")).toBe("Hello");
  });
});
