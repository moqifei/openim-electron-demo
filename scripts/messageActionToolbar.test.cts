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
  /left:\s*calc\(100% \+ 8px\);/.test(actionToolbar),
  "received-message toolbar should open beside, rather than above, the message bubble",
);
assert.ok(
  /right:\s*auto;/.test(actionToolbar),
  "received-message toolbar should not align to the bubble right edge",
);

const zIndexMatch = actionToolbar.match(/z-index:\s*(\d+);/);
assert.ok(zIndexMatch, "actionToolbar should define z-index");
assert.ok(Number(zIndexMatch[1]) >= 50, "actionToolbar should stay above messages");

const senderOverrideMatch = source.match(
  /&-sender\s*\{[\s\S]*?\.actionToolbar\s*\{([\s\S]*?)\n\s*\}/,
);
assert.ok(senderOverrideMatch, "sender messages should override toolbar alignment");
const senderOverride = senderOverrideMatch[1];
assert.ok(/right:\s*calc\(100% \+ 8px\);/.test(senderOverride));
assert.ok(/left:\s*auto;/.test(senderOverride));
assert.match(componentSource, /MoreOutlined/);
assert.match(componentSource, /<Dropdown/);
assert.match(componentSource, /key: "revoke"/);
assert.match(componentSource, /danger: true/);
assert.match(componentSource, /<Tooltip title=\{t\("placeholder\.more"\)\}/);
assert.match(componentSource, /domEvent\.stopPropagation\(\)/);
assert.doesNotMatch(componentSource, /RollbackOutlined/);

console.log("messageActionToolbar tests passed");
