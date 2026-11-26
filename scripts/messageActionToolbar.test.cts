import assert = require("assert");
import fs = require("fs");
import path = require("path");

const filePath = path.join(
  process.cwd(),
  "src/pages/chat/queryChat/MessageItem/message-item.module.scss",
);
const source = fs.readFileSync(filePath, "utf8");
const componentSource = fs.readFileSync(
  path.join(process.cwd(), "src/pages/chat/queryChat/MessageItem/index.tsx"),
  "utf8",
);

const actionToolbarMatch = source.match(/\.actionToolbar\s*\{([\s\S]*?)\n\s*\}/);
assert.ok(actionToolbarMatch, "actionToolbar style must exist");
const actionToolbar = actionToolbarMatch[1];

assert.ok(
  /top:\s*-44px;/.test(actionToolbar),
  "the message toolbar should preserve its established position above the bubble",
);
assert.ok(
  /left:\s*0;/.test(actionToolbar),
  "received-message toolbar should preserve its established left alignment",
);

const zIndexMatch = actionToolbar.match(/z-index:\s*(\d+);/);
assert.ok(zIndexMatch, "actionToolbar should define z-index");
assert.ok(Number(zIndexMatch[1]) >= 50, "actionToolbar should stay above messages");

const senderOverrideMatch = source.match(
  /&-sender\s*\{[\s\S]*?\.actionToolbar\s*\{([\s\S]*?)\n\s*\}/,
);
assert.ok(senderOverrideMatch, "sender messages should override toolbar alignment");
const senderOverride = senderOverrideMatch[1];
assert.ok(/right:\s*0;/.test(senderOverride));
assert.match(componentSource, /CloseCircleOutlined/);
assert.match(
  componentSource,
  /const directActions = \[[\s\S]*?key: "revoke"[\s\S]*?icon: <CloseCircleOutlined \/>/,
);
assert.match(componentSource, /hovered && !showAvatarMention/);
assert.doesNotMatch(componentSource, /DeleteOutlined|MoreOutlined|<Dropdown/);

console.log("messageActionToolbar tests passed");
