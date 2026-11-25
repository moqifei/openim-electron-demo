import assert = require("assert");
import fs = require("fs");
import path = require("path");

const read = (filePath: string) =>
  fs.readFileSync(path.join(process.cwd(), filePath), "utf8");

const conversationItem = read("src/pages/chat/ConversationSider/ConversationItem.tsx");
const conversationSort = read("src/utils/imCommon.ts");
const conversationSider = read("src/pages/chat/ConversationSider/index.tsx");
const globalEvents = read("src/layout/useGlobalEvents.tsx");
const ipcHandler = read("electron/main/ipcHandlerManage.ts");

assert.ok(
  conversationItem.includes('styles["conversation-item-unread-right"]'),
  "conversation unread count should be rendered on the right side of the row",
);
assert.ok(
  !conversationItem.includes('styles["conversation-item-unread"]'),
  "conversation unread count should no longer be attached to the avatar",
);
assert.match(
  conversationSort,
  /const aUnread = a\.unreadCount > 0;[\s\S]*const bUnread = b\.unreadCount > 0;[\s\S]*if \(aUnread !== bUnread\)/,
  "conversation sorting should place unread conversations before read conversations",
);
assert.match(
  conversationSort.slice(conversationSort.indexOf("export const conversationSort")),
  /pinnedConversationIDs\??\.has\(a\.conversationID\)[\s\S]*?pinnedConversationIDs\??\.has\(b\.conversationID\)[\s\S]*?if \(aPinned !== bPinned\) \{\s*return aPinned \? -1 : 1;\s*\}[\s\S]*?const aUnread = a\.unreadCount > 0/,
  "conversation sorting should use local pins before comparing unread status",
);
assert.doesNotMatch(
  conversationSort.slice(
    conversationSort.indexOf("export const conversationSort"),
    conversationSort.indexOf("export const isGroupSession"),
  ),
  /\b[ab]\.isPinned\b/,
  "conversation sorting should ignore the server pin flag",
);
assert.match(ipcHandler, /IpcRenderToMain\.getPinnedConversationIDs/);
assert.match(ipcHandler, /IpcRenderToMain\.setConversationPinned/);
assert.match(ipcHandler, /store\.set\("pinnedConversationIDs",/);
assert.match(conversationSider, /ipcInvoke[^\n]*\("getPinnedConversationIDs",/);
assert.match(conversationSider, /ipcInvoke\("setConversationPinned",/);
assert.doesNotMatch(conversationItem, /IMSDK\.(?:pinConversation|setConversation)/);
assert.ok(conversationItem.includes('t("placeholder.sticky")'));
assert.ok(conversationItem.includes('t("placeholder.removeSticky")'));
assert.ok(conversationItem.includes('t("toast.pinConversationFailed")'));
assert.ok(
  conversationSider.includes(
    "conversationSort(conversationList, undefined, pinnedConversationIDs)",
  ),
  "conversation list should render the unread-aware sorted list",
);
assert.ok(
  globalEvents.includes("const isMessagePageOpenRef = useRef(false);") &&
    globalEvents.includes("isMessagePageOpenRef.current = location.pathname.startsWith(\"/chat/\");") &&
    globalEvents.includes(
      "if (isMessagePageOpenRef.current && canAutoMarkConversationAsRead()) return;",
    ),
  "incoming reminders should be suppressed only while a foreground message page is open",
);

console.log("conversationUnreadAttention tests passed");
