import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { resolveShellRoute, shellRoutes } from "../../src/app/shellRoutes.ts";
import {
  preloadShellRoute,
  shellPanels,
  shellPreloadIds,
} from "../../src/app/shellRouteLoaders.ts";
import {
  FEATURE_ENTRIES,
  ROUTE_ENTRIES,
  ROUTES,
} from "../../packages/creation-contracts/routeRegistry.ts";
import {
  featureFlagEnvKey,
  isFeatureEntryEnabled,
} from "../../src/app/featureFlags.ts";
import {
  mobilePath,
  mobileRootScreens,
  mobileRouteAllowed,
  mobileRoutes,
} from "../../mobile/src/application/mobileRoutes.ts";
import { safeNativePath } from "../../mobile/src/application/nativeLinks.ts";

function assertSameEntries(
  actual: readonly string[],
  expected: readonly string[],
) {
  assert.deepEqual([...actual].sort(), [...expected].sort());
}

test("Desktop and Web share every route, lazy binding and preload ID", async () => {
  const expected = ROUTE_ENTRIES.filter(([, route]) => route.shell);
  assertSameEntries(
    Object.keys(shellRoutes),
    expected.map(([id]) => id),
  );
  for (const [routeId, route] of expected) {
    assert.deepEqual(resolveShellRoute(route.path).route, {
      routeId,
      ...route,
      preloadId: route.load,
    });
  }
  const lazyIds = expected.flatMap(([, { load }]) => (load ? [load] : []));
  assertSameEntries(shellPreloadIds, lazyIds);
  assertSameEntries(Object.keys(shellPanels), lazyIds);
  assert.equal(
    typeof (await preloadShellRoute(ROUTES.help.load)).default,
    "function",
  );
  assert.equal(resolveShellRoute("chat").route.requires, "projectOrCreate");
  assert.equal(resolveShellRoute("workspace").route.requires, undefined);
  assert.equal(resolveShellRoute("comfyui").detail, "comfy");
  assert.equal(resolveShellRoute("favorites").route.routeId, "tags");
  assert.equal(resolveShellRoute("skills/partners").detail, "partners");
  assert.equal(resolveShellRoute("unknown").route.routeId, "help");
});

test("the Mobile projection matches every real Expo screen and native link guard", () => {
  const files = readdirSync(new URL("../../mobile/src/app/", import.meta.url), {
    recursive: true,
  })
    .map((name) => name.replaceAll("\\", "/"))
    .filter((name) => name.endsWith(".tsx") && !/(?:^|\/)(?:_|\+)/.test(name))
    .map((name) => name.slice(0, -4));
  const screens = mobileRoutes.map(({ screen }) => screen);
  assertSameEntries(screens, files);
  assert.throws(() => assertSameEntries(screens.slice(1), files));
  assert.throws(() =>
    assertSameEntries([...screens, "(workspace)/extra"], files),
  );
  assertSameEntries(
    mobileRoutes.map(({ routeId }) => routeId),
    ROUTE_ENTRIES.filter(([, route]) => route.mobile).map(([id]) => id),
  );
  assert.equal(
    new Set(mobileRoutes.map(({ path }) => path)).size,
    screens.length,
  );
  for (const route of mobileRoutes) {
    assert.equal(route.title, ROUTES[route.routeId].title);
    assert.equal(route.preloadId, route.path);
    assert.equal(
      route.guard,
      route.routeId === "login"
        ? "signedOut"
        : route.routeId === "link-error"
          ? "public"
          : "workspace",
    );
    const path = route.path.replace("[id]", "owned");
    const empty = {
      tasks: new Set<string>(),
      assets: new Set<string>(),
      connections: new Set<string>(),
    };
    const owned = route.owns
      ? { ...empty, [route.owns]: new Set(["owned"]) }
      : empty;
    assert.equal(safeNativePath(path, owned), path);
    if (route.owns) assert.equal(safeNativePath(path, empty), "/link-error");
  }
});

test("Mobile host guards and hrefs follow the configured Expo route records", () => {
  assert.deepEqual(
    mobileRootScreens.map(({ screen, guard }) => [screen, guard]),
    [
      ["login", "signedOut"],
      ["(workspace)", "workspace"],
      ["link-error", "public"],
    ],
  );
  for (const auth of ["local", "ready", "signedOut"]) {
    assert.deepEqual(
      mobileRootScreens
        .filter(({ guard }) => mobileRouteAllowed(guard, auth))
        .map(({ screen }) => screen),
      [auth === "signedOut" ? "login" : "(workspace)", "link-error"],
    );
  }
  assert.equal(mobilePath("task-detail"), "/tasks/[id]");
  assert.equal(mobilePath("task-detail", "task:owner"), "/tasks/task%3Aowner");
  assert.equal(mobilePath("connection-detail", "new"), "/connections/new");
  assert.equal(mobilePath("skills"), "/extensions");
});

test("every enabled or gated feature entry belongs to a registered route and has a shell consumer", () => {
  const actual = new Set<string>();
  for (const dir of ["../../src/components/", "../../src/app/"]) {
    const root = new URL(dir, import.meta.url);
    for (const file of readdirSync(root, { recursive: true })) {
      if (!/\.tsx?$/.test(file)) continue;
      const source = readFileSync(
        new URL(file.replaceAll("\\", "/"), root),
        "utf8",
      );
      for (const [, entry] of source.matchAll(
        /\bisFeatureEntryEnabled\(\s*"([^"]+)"/g,
      ))
        actual.add(entry);
    }
  }
  const entries = Object.values(FEATURE_ENTRIES).flatMap(({ entry }) =>
    entry ? [entry] : [],
  );
  assertSameEntries([...actual], entries);
  for (const [flag, { entry, enabled }] of Object.entries(FEATURE_ENTRIES) as [
    keyof typeof FEATURE_ENTRIES,
    (typeof FEATURE_ENTRIES)[keyof typeof FEATURE_ENTRIES],
  ][]) {
    if (!entry) continue;
    assert.ok(Object.hasOwn(shellRoutes, entry.split("/")[0]));
    assert.equal(isFeatureEntryEnabled(entry, {}), enabled);
    assert.equal(
      isFeatureEntryEnabled(entry, {
        [featureFlagEnvKey(flag)]: enabled ? "0" : "1",
      }),
      !enabled,
    );
    assert.equal(
      mobileRoutes.some(({ path }) => path === "/" + entry),
      false,
    );
  }
});
