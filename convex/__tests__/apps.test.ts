import { convexTest } from "convex-test";
import { afterEach, describe, it, expect } from "vitest";
import schema from "../schema";
import { modules } from "./test.setup";
import { hashApiKey } from "../_lib/apiKeyUtils";

async function seedUser(
  t: ReturnType<typeof convexTest>,
  opts?: { plan?: "free" | "pro" },
) {
  const plan = opts?.plan ?? "free";
  const apiKey = `artifact_${"b".repeat(64)}`;
  const apiKeyHash = await hashApiKey(apiKey);

  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      email: "app-test@example.com",
      apiKeyHash,
      plan,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });

  return { userId, apiKey, apiKeyHash };
}

const ORIGINAL_APP_URL = process.env.NEXT_PUBLIC_APP_URL;

afterEach(() => {
  if (ORIGINAL_APP_URL === undefined) {
    delete process.env.NEXT_PUBLIC_APP_URL;
    return;
  }
  process.env.NEXT_PUBLIC_APP_URL = ORIGINAL_APP_URL;
});

const MINIMAL_APP_SPEC = {
  routes: {
    "/": {
      page: {
        root: "h",
        elements: {
          h: { type: "Heading", props: { level: 1, children: "Hello" }, children: [] },
        },
      },
    },
  },
};

const MULTI_ROUTE_SPEC = {
  metadata: { title: "Test App" },
  routes: {
    "/": {
      page: {
        root: "home",
        elements: {
          home: { type: "Text", props: { children: "Home" }, children: [] },
        },
      },
    },
    "/about": {
      page: {
        root: "about",
        elements: {
          about: { type: "Text", props: { children: "About" }, children: [] },
        },
      },
    },
  },
};

const INVALID_COMPONENT_APP_SPEC = {
  routes: {
    "/": {
      page: {
        root: "bad",
        elements: {
          bad: { type: "NotARealComponent", props: {}, children: [] },
        },
      },
    },
  },
};

const INVALID_LAYOUT_APP_SPEC = {
  layouts: {
    shell: {
      root: "frame",
      elements: {
        frame: {
          type: "Card",
          props: { title: "Shell without slot" },
          children: [],
        },
      },
    },
  },
  routes: {
    "/": {
      layout: "shell",
      page: {
        root: "home",
        elements: {
          home: { type: "Text", props: { children: "Home" }, children: [] },
        },
      },
    },
  },
};

const THEMED_APP_SPEC = {
  ...MINIMAL_APP_SPEC,
  theme: {
    colors: {
      background: "#000000",
      foreground: "#ffffff",
      primary: "#ff0000",
    },
    radius: "1rem",
    typography: {
      sans: "\"SF Pro Text\", ui-sans-serif",
      display: "\"SF Pro Display\", ui-sans-serif",
    },
    routeAccents: {
      phone: "#00ff00",
    },
  },
};

const INVALID_THEME_APP_SPEC = {
  ...MINIMAL_APP_SPEC,
  theme: {
    colors: {
      background: "banana",
    },
  },
};

// ---------------------------------------------------------------------------
// POST /v1/apps
// ---------------------------------------------------------------------------
describe("POST /v1/apps", () => {
  it("creates an app from valid NextAppSpec (201)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_APP_SPEC),
    });

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.id).toBeDefined();
    expect(body.url).toContain(`/app/${body.id}`);
    expect(body.routes).toEqual(["/"]);
  });

  it("returns frontend-scoped app URLs without title slugs", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://dev.artifact.ianhsiao.me";

    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const createResponse = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MULTI_ROUTE_SPEC),
    });

    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created.url).toBe(`https://dev.artifact.ianhsiao.me/app/${created.id}`);

    const listResponse = await t.fetch("/v1/apps", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    expect(listResponse.status).toBe(200);
    const listed = await listResponse.json();
    expect(listed[0].url).toBe(`https://dev.artifact.ianhsiao.me/app/${created.id}`);

    const updateResponse = await t.fetch(`/v1/apps/${created.id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MULTI_ROUTE_SPEC),
    });

    expect(updateResponse.status).toBe(200);
    const updated = await updateResponse.json();
    expect(updated.url).toBe(`https://dev.artifact.ianhsiao.me/app/${created.id}`);
  });

  it("accepts and normalizes shadcn-style app themes", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(THEMED_APP_SPEC),
    });

    expect(response.status).toBe(201);
    const body = await response.json();

    const storedApp = await t.run(async (ctx) => {
      return await ctx.db
        .query("apps")
        .withIndex("by_appId", (q) => q.eq("appId", body.id))
        .unique();
    });

    const theme = (storedApp?.spec as { theme?: Record<string, unknown> } | undefined)?.theme as {
      colors?: Record<string, string>;
      radius?: string;
      typography?: Record<string, string>;
      routeAccents?: Record<string, string>;
    };

    expect(theme.colors?.background).toBe("0 0% 0%");
    expect(theme.colors?.foreground).toBe("0 0% 100%");
    expect(theme.colors?.primary).toBe("0 100% 50%");
    expect(theme.radius).toBe("1rem");
    expect(theme.typography?.sans).toBe("\"SF Pro Text\", ui-sans-serif");
    expect(theme.typography?.display).toBe("\"SF Pro Display\", ui-sans-serif");
    expect(theme.routeAccents?.phone).toBe("120 100% 50%");
  });

  it("returns routes list for multi-route specs", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MULTI_ROUTE_SPEC),
    });

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.routes).toContain("/");
    expect(body.routes).toContain("/about");
  });

  it("returns 400 for spec without routes", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ metadata: { title: "No routes" } }),
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toMatch(/routes/i);
  });

  it("returns 400 for specs with unknown component types", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(INVALID_COMPONENT_APP_SPEC),
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toMatch(/component|type|validation/i);
  });

  it("returns 400 for layouts without a Slot component", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(INVALID_LAYOUT_APP_SPEC),
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toMatch(/slot|layout|validation/i);
  });

  it("returns 400 for themes with unsupported color values", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(INVALID_THEME_APP_SPEC),
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toMatch(/theme|color/i);
  });

  it("returns 400 for empty body", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: "",
    });

    expect(response.status).toBe(400);
  });

  it("returns 401 without auth", async () => {
    const t = convexTest(schema, modules);

    const response = await t.fetch("/v1/apps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(MINIMAL_APP_SPEC),
    });

    expect(response.status).toBe(401);
  });

  it("enforces shared quota with artifacts (402)", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t, { plan: "free" });

    // Seed 3 artifacts (fills the free tier quota)
    for (let i = 0; i < 3; i++) {
      const storageId = await t.run(async (ctx) => {
        return await ctx.storage.store(
          new Blob([`<html>${i}</html>`], { type: "text/html" }),
        );
      });
      await t.run(async (ctx) => {
        await ctx.db.insert("artifacts", {
          artifactId: `art${i}${Date.now()}`,
          ownerId: userId,
          storageId,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          viewCount: 0,
        });
      });
    }

    const response = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_APP_SPEC),
    });

    expect(response.status).toBe(402);
  });

  it("emits app_created event", async () => {
    const t = convexTest(schema, modules);
    const { userId, apiKey } = await seedUser(t);

    await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_APP_SPEC),
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    const created = events.filter((e) => e.type === "app_created");
    expect(created).toHaveLength(1);
    expect(created[0].userId).toEqual(userId);
  });
});

// ---------------------------------------------------------------------------
// GET /v1/apps
// ---------------------------------------------------------------------------
describe("GET /v1/apps", () => {
  it("lists user's apps", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    // Create an app
    await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MULTI_ROUTE_SPEC),
    });

    const response = await t.fetch("/v1/apps", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    expect(response.status).toBe(200);
    const apps = await response.json();
    expect(apps).toHaveLength(1);
    expect(apps[0].routes).toContain("/");
    expect(apps[0].routes).toContain("/about");
  });
});

// ---------------------------------------------------------------------------
// PUT /v1/apps/:id
// ---------------------------------------------------------------------------
describe("PUT /v1/apps/:id", () => {
  it("updates an app spec (200)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const createRes = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_APP_SPEC),
    });
    const { id } = await createRes.json();

    const updateRes = await t.fetch(`/v1/apps/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MULTI_ROUTE_SPEC),
    });

    expect(updateRes.status).toBe(200);
    const body = await updateRes.json();
    expect(body.updated).toBe(true);
  });

  it("returns 404 for unknown app", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps/nonexistent", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_APP_SPEC),
    });

    expect(response.status).toBe(404);
  });

  it("returns 400 when updating an app with an invalid NextAppSpec", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const createRes = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_APP_SPEC),
    });
    const { id } = await createRes.json();

    const response = await t.fetch(`/v1/apps/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(INVALID_LAYOUT_APP_SPEC),
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toMatch(/slot|layout|validation/i);
  });
});

// ---------------------------------------------------------------------------
// DELETE /v1/apps/:id
// ---------------------------------------------------------------------------
describe("DELETE /v1/apps/:id", () => {
  it("soft-deletes an app (200)", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const createRes = await t.fetch("/v1/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(MINIMAL_APP_SPEC),
    });
    const { id } = await createRes.json();

    const deleteRes = await t.fetch(`/v1/apps/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    expect(deleteRes.status).toBe(200);
    const body = await deleteRes.json();
    expect(body.deleted).toBe(true);

    // Verify it's gone from the list
    const listRes = await t.fetch("/v1/apps", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const apps = await listRes.json();
    expect(apps).toHaveLength(0);
  });

  it("returns 404 for unknown app", async () => {
    const t = convexTest(schema, modules);
    const { apiKey } = await seedUser(t);

    const response = await t.fetch("/v1/apps/nonexistent", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    expect(response.status).toBe(404);
  });
});
