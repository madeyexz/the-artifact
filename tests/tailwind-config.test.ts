import { describe, expect, it } from "vitest";
import config from "@/tailwind.config";

describe("tailwind config", () => {
  it("scans the json-render shadcn package for utility classes", () => {
    expect(config.content).toContain(
      "./node_modules/@json-render/shadcn/dist/**/*.{js,mjs}",
    );
  });

  it("defines the semantic colors used by shadcn components", () => {
    const colors = config.theme?.extend?.colors as Record<string, unknown>;

    expect(colors.background).toBeDefined();
    expect(colors.foreground).toBeDefined();
    expect(colors.card).toBeDefined();
    expect(colors["card-foreground"]).toBeDefined();
    expect(colors.popover).toBeDefined();
    expect(colors["popover-foreground"]).toBeDefined();
    expect(colors.primary).toBeDefined();
    expect(colors["primary-foreground"]).toBeDefined();
    expect(colors.secondary).toBeDefined();
    expect(colors["secondary-foreground"]).toBeDefined();
    expect(colors.muted).toBeDefined();
    expect(colors["muted-foreground"]).toBeDefined();
    expect(colors.accent).toBeDefined();
    expect(colors["accent-foreground"]).toBeDefined();
    expect(colors.destructive).toBeDefined();
    expect(colors["destructive-foreground"]).toBeDefined();
    expect(colors.border).toBeDefined();
    expect(colors.input).toBeDefined();
    expect(colors.ring).toBeDefined();
  });
});
