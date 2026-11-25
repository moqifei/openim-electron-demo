import assert = require("node:assert/strict");
import fs = require("node:fs");
import Module = require("node:module");
import path = require("node:path");
import vm = require("node:vm");
import { test } from "node:test";
import ts = require("typescript");

import type { ConversationItem } from "@openim/wasm-client-sdk/lib/types/entity";

const makeConversation = (
  conversationID: string,
  latestMsgSendTime: number,
  unreadCount = 0,
): ConversationItem => ({
  conversationID,
  latestMsgSendTime,
  unreadCount,
  conversationType: 1,
  userID: conversationID,
  groupID: "",
  showName: conversationID,
  faceURL: "",
  recvMsgOpt: 0,
  groupAtType: 0,
  latestMsg: "",
  draftText: "",
  draftTextTime: 0,
  burnDuration: 0,
  msgDestructTime: 0,
  isPinned: false,
  isNotInGroup: false,
  isPrivateChat: false,
  isMsgDestruct: false,
  attachedInfo: "",
});

const firstPage = Array.from({ length: 500 }, (_, index) =>
  makeConversation(`recent-${index}`, 1000 - index, index === 0 ? 1 : 0),
);
const oldPin = makeConversation("old-pin", 1);
const nextConversation = makeConversation("next", 2);
const conversations = [...firstPage, oldPin, nextConversation];
const pinnedIDs = ["recent-1", oldPin.conversationID, oldPin.conversationID];
const pageOffsets: number[] = [];
const lookupIDs: string[][] = [];
const pinScopes: string[] = [];

const sdk = {
  async getConversationListSplit({ offset, count }: { offset: number; count: number }) {
    pageOffsets.push(offset);
    return { data: conversations.slice(offset, offset + count) };
  },
  async getMultipleConversation(payload: string) {
    const ids: string[] = JSON.parse(payload);
    lookupIDs.push(ids);
    return {
      data: conversations.filter(({ conversationID }) => ids.includes(conversationID)),
    };
  },
};

const electronAPI = {
  async ipcInvoke(channel: string, scope: string) {
    assert.equal(channel, "getPinnedConversationIDs");
    pinScopes.push(scope);
    return pinnedIDs;
  },
};

Object.assign(globalThis, {
  localStorage: { getItem: () => null },
  window: { electronAPI },
});

// Load the real store and sorting while replacing the renderer and SDK dependencies.
const rendererModules: Record<string, unknown> = {
  "@/layout/MainContentWrap": { IMSDK: sdk },
  "@/utils/common": {
    feedbackToast: ({ error }: { error: unknown }) => {
      throw error;
    },
  },
  "@/utils/config": { getIMHost: () => "im.example.test" },
  "@/utils/storage": { getIMUserID: async () => "account-1" },
  "./user": { useUserStore: { getState: () => ({ selfInfo: {} }) } },
  "@/assets/images/contact/my_groups.png": {},
  "@/api/imApi": {},
  "@/constants/im": {},
  "@/store": {},
  "@/store/contact": {},
  "./common": {},
  "@openim/wasm-client-sdk": {},
  "@/utils/digitalTwinMessage": {},
  "@/utils/agentStreamMessage": {},
  "@/utils/shakeMessage": {},
};
const loadRendererModule = <T>(relativePath: string): T => {
  const filename = path.resolve(__dirname, relativePath);
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  const module = { exports: {} };
  const resolve = Module.createRequire(filename);
  const load = vm.runInThisContext(Module.wrap(outputText), { filename });
  load(
    module.exports,
    (id: string) => {
      return Object.hasOwn(rendererModules, id) ? rendererModules[id] : resolve(id);
    },
    module,
  );
  return module.exports as T;
};
const imCommon = loadRendererModule<typeof import("../src/utils/imCommon")>(
  "../src/utils/imCommon.ts",
);
rendererModules["@/utils/imCommon"] = imCommon;
const { conversationSort } = imCommon;
const { useConversationStore } = loadRendererModule<
  typeof import("../src/store/conversation")
>("../src/store/conversation.ts");

test("fills the first page with old local pins and keeps the SDK offset across refreshes", async () => {
  const { clearConversationStore, getConversationListByReq, updateConversationList } =
    useConversationStore.getState();
  const displayedIDs = () =>
    conversationSort(
      useConversationStore.getState().conversationList,
      undefined,
      new Set(pinnedIDs),
    ).map(({ conversationID }) => conversationID);

  assert.equal(await getConversationListByReq(), true);
  assert.deepEqual(
    pinScopes,
    [JSON.stringify(["im.example.test", "account-1"])],
    "the first-page request should read the local pin list before sorting",
  );
  assert.deepEqual(
    lookupIDs,
    [["old-pin"]],
    "the first-page request should fetch each missing local pin exactly once",
  );
  assert.deepEqual(displayedIDs().slice(0, 3), ["recent-1", "old-pin", "recent-0"]);

  updateConversationList([makeConversation("incoming", 2000)], "push");
  assert.equal(await getConversationListByReq(true), false);
  assert.deepEqual(pageOffsets, [0, 500]);
  assert.equal(
    useConversationStore
      .getState()
      .conversationList.filter(({ conversationID }) => conversationID === "old-pin")
      .length,
    1,
  );
  assert.ok(displayedIDs().includes("next"));

  clearConversationStore();
  assert.equal(
    await getConversationListByReq(true),
    true,
    "a cleared store should restart pagination from the first page",
  );
  assert.deepEqual(pageOffsets, [0, 500, 0]);
  assert.deepEqual(displayedIDs().slice(0, 3), ["recent-1", "old-pin", "recent-0"]);
  assert.deepEqual(lookupIDs, [["old-pin"], ["old-pin"]]);
  assert.equal(await getConversationListByReq(true), false);
  assert.deepEqual(pageOffsets, [0, 500, 0, 500]);
});
