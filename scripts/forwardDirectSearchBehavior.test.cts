const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");

const chooseBox = read("src/pages/common/ChooseModal/ChooseBox/index.tsx");
const forwardModal = read("src/pages/chat/queryChat/ForwardModal.tsx");
const forwardSearchPath =
  "src/pages/common/ChooseModal/ChooseBox/ForwardSearchList.tsx";

assert.ok(fs.existsSync(path.join(process.cwd(), forwardSearchPath)));

const forwardSearchList = read(forwardSearchPath);

assert.match(chooseBox, /forwardSearch\?: boolean/);
assert.match(chooseBox, /<ForwardSearchList/);
assert.match(forwardModal, /forwardSearch/);
assert.match(forwardSearchList, /inputRef\.current\?\.focus/);
assert.match(forwardSearchList, /searchADMembers/);
assert.match(forwardSearchList, /getADDepartmentList/);
assert.match(
  forwardSearchList,
  /const \[departmentNames, setDepartmentNames\] = useState<Record<string, string>>\(\{\}\)/,
);
assert.match(
  forwardSearchList,
  /departmentName: resolveDepartmentName\(member, departmentNames\)/,
);
assert.match(
  forwardSearchList,
  /member\.departmentName.*departmentNames\[member\.departmentID\].*parseDepartmentDN/s,
);
assert.match(forwardSearchList, /searchAgents/);
assert.match(forwardSearchList, /groupList/);
assert.match(
  forwardSearchList,
  /filterByFuzzyPinyin\(\s*mapMembers\(memberResponse, departmentNames\),\s*query,\s*\)/,
);
assert.match(
  forwardSearchList,
  /filterByFuzzyPinyin\(mapAgents\(agentResponse\), query\)/,
);
assert.match(
  forwardSearchList,
  /const isPinyinSearch = \/\^\[a-zA-Z0-9\]\+\$\/\.test\(query\)/,
);
assert.match(forwardSearchList, /searchADMembers\(\{\s*keyword: "",/);
assert.match(
  forwardSearchList,
  /searchAgents\("", \{\s*pageNumber: 1, showNumber: 1000 \}\)/,
);
assert.match(forwardSearchList, /itemClick=\{checkClick\}/);
assert.match(forwardSearchList, /buildRecentForwardTargets/);
assert.match(
  forwardSearchList,
  /useConversationStore\(\(state\) => state\.conversationList\)/,
);
assert.match(forwardSearchList, /\.slice\(0, 8\)/);
assert.match(forwardSearchList, /!keyword\.trim\(\) && recentTargets\.length > 0/);
assert.match(forwardSearchList, /最近联系人/);
assert.match(
  forwardSearchList,
  /\(!keyword\.trim\(\) \? recentTargets : results\)\.map/,
);
assert.match(
  forwardSearchList,
  /!loading && keyword\.trim\(\) && results\.length === 0/,
);
assert.match(forwardSearchList, /if \(!query\) \{\s*requestIdRef\.current \+= 1;/);
assert.match(chooseBox, /!forwardSearch[\s\S]*menuList\.map/);

console.log("forward direct search behavior tests passed");
