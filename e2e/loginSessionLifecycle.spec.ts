import { expect, test } from "@playwright/test";
import fs from "node:fs";
import ts from "typescript";

const read = (file: string) => fs.readFileSync(file, "utf8");

test("serializes profile replacement before the SDK can log in to a new server", () => {
  const storage = read("src/utils/storage.ts");
  const login = read("src/pages/login/LoginForm.tsx");
  const logout = read("src/store/user.ts");
  const startup = read("src/layout/MainContentWrap.tsx");

  expect(storage).toContain("export const setIMProfile = async");
  expect(storage).toContain("export const clearIMProfile = async");
  expect(login).toContain("await setIMProfile({ chatToken, imToken, userID })");
  expect(logout).toContain("await clearIMProfile()");
  expect(startup).toContain("await clearIMProfile()");
  expect(startup).toContain("sessionReady");
  expect(startup).not.toContain("finally {");
});

test("does not block a tray quit on a renderer-only logout acknowledgement", () => {
  const appManage = read("electron/main/appManage.ts");

  expect(appManage).not.toContain('app.on("before-quit"');
  expect(appManage).not.toContain("requestLogoutBeforeQuit");
});

test("does not send a previous server token with an anonymous login request", () => {
  const request = read("src/utils/request.ts");

  expect(request).toContain("const isLoginRequest =");
  expect(request).toContain("if (!isLoginRequest(config.url))");
});

test("reinitializes the SDK after the previous logout when the server changes", () => {
  const globalEvents = read("src/layout/useGlobalEvents.tsx");

  expect(globalEvents).toContain("await waitForPendingIMSDKLogout()");
  expect(globalEvents).toContain("await ensureIMSDKServer(");
  expect(globalEvents.indexOf("await waitForPendingIMSDKLogout()")).toBeLessThan(
    globalEvents.indexOf("await ensureIMSDKServer("),
  );
  expect(globalEvents).toContain("() => IMSDK.unInitSDK()");
});

test("shares the pending SDK logout with a subsequent login", async () => {
  let finishLogout!: () => void;
  const pendingLogout = new Promise<void>((resolve) => (finishLogout = resolve));
  const calls: string[] = [];
  const source = ts.transpileModule(read("src/utils/imSessionLifecycle.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports: Record<string, unknown> = {};
  new Function("exports", source)(exports);
  const { startIMSDKLogout, waitForPendingIMSDKLogout } = exports as {
    startIMSDKLogout: (
      logout: () => Promise<void>,
      onError: (error: unknown) => void,
    ) => Promise<void>;
    waitForPendingIMSDKLogout: () => Promise<void>;
  };

  const first = startIMSDKLogout(
    () => {
      calls.push("first logout");
      return pendingLogout;
    },
    () => calls.push("logout error"),
  );
  const second = startIMSDKLogout(
    () => {
      calls.push("second logout");
      return Promise.resolve();
    },
    () => calls.push("logout error"),
  );
  let waitCompleted = false;
  const wait = waitForPendingIMSDKLogout().then(() => {
    waitCompleted = true;
  });

  expect(first).toBe(second);
  expect(calls).toEqual(["first logout"]);
  await new Promise(setImmediate);
  expect(waitCompleted).toBe(false);

  finishLogout();
  await Promise.all([first, second, wait]);
  expect(waitCompleted).toBe(true);
  expect(waitForPendingIMSDKLogout()).toBeUndefined();
});

test("only uninitializes the native SDK when its server changes", async () => {
  const source = ts.transpileModule(read("src/utils/imSessionLifecycle.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports: Record<string, unknown> = {};
  new Function("exports", source)(exports);
  const { ensureIMSDKServer } = exports as {
    ensureIMSDKServer: (
      serverKey: string,
      unInitSDK: () => Promise<unknown>,
      initSDK: () => Promise<unknown>,
    ) => Promise<void>;
  };
  const calls: string[] = [];

  await ensureIMSDKServer(
    "http://server-a:10002|ws://server-a:20001",
    async () => calls.push("uninit"),
    async () => calls.push("init a"),
  );
  await ensureIMSDKServer(
    "http://server-a:10002|ws://server-a:20001",
    async () => calls.push("uninit"),
    async () => calls.push("init a again"),
  );
  await ensureIMSDKServer(
    "http://server-b:10002|ws://server-b:20001",
    async () => calls.push("uninit"),
    async () => calls.push("init b"),
  );

  expect(calls).toEqual(["init a", "uninit", "init b"]);
});

test("returns to login after server revocation without waiting for or uninitializing the SDK", async () => {
  const calls: string[] = [];
  let finishServerLogout!: () => void;
  let finishSdkLogout!: () => void;
  const serverLogout = new Promise<void>((resolve) => (finishServerLogout = resolve));
  const sdkLogout = new Promise<void>((resolve) => (finishSdkLogout = resolve));
  const state = {
    getState: () => ({ clearContactStore: () => calls.push("clear contacts") }),
  };
  const modules: Record<string, unknown> = {
    i18next: { t: (key: string) => key },
    zustand: {
      create: () => (initialize: Function) => {
        let store: Record<string, unknown> = {};
        const set = (update: unknown) => {
          Object.assign(store, typeof update === "function" ? update(store) : update);
        };
        store = initialize(set, () => store);
        return { getState: () => store };
      },
    },
    "@/api/login": {
      logoutSession: () => {
        calls.push("server logout");
        return serverLogout;
      },
    },
    "@/api/organization": {},
    "@/utils/imSessionLifecycle": {
      startIMSDKLogout: (
        logout: () => Promise<void>,
        onError: (error: unknown) => void,
      ) => logout().catch(onError),
    },
    "@/layout/MainContentWrap": {
      IMSDK: {
        logout: () => {
          calls.push("sdk logout");
          return sdkLogout;
        },
      },
    },
    "@/routes": { default: { navigate: () => calls.push("navigate") } },
    "@/utils/common": { feedbackToast: () => undefined },
    "@/utils/screenshotShortcut": { DEFAULT_SCREENSHOT_SHORTCUT: "" },
    "@/utils/storage": {
      getLocale: () => "en-US",
      markManualLogout: () => calls.push("manual logout"),
      clearIMProfile: async () => calls.push("clear profile"),
    },
    "./contact": { useContactStore: state },
    "./conversation": {
      useConversationStore: {
        getState: () => ({
          clearConversationStore: () => calls.push("clear conversations"),
        }),
      },
    },
  };
  const source = ts.transpileModule(read("src/store/user.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports: Record<string, unknown> = {};
  new Function("require", "exports", "window", source)(
    (name: string) => modules[name],
    exports,
    { electronAPI: {} },
  );
  const userStore = exports.useUserStore as {
    getState: () => { userLogout: (force: boolean, manual: boolean) => Promise<void> };
  };

  let completed = false;
  const logout = userStore
    .getState()
    .userLogout(false, true)
    .then(() => {
      completed = true;
    });
  await new Promise(setImmediate);
  expect(calls).toEqual(["server logout", "sdk logout"]);
  expect(completed).toBe(false);

  finishServerLogout();
  await new Promise(setImmediate);
  expect(completed).toBe(true);
  expect(calls).toEqual([
    "server logout",
    "sdk logout",
    "manual logout",
    "clear profile",
    "clear contacts",
    "clear conversations",
    "navigate",
  ]);

  finishSdkLogout();
  await logout;
});
