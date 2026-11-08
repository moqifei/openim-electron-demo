# 转发搜索部门信息 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在消息转发的人员搜索结果中显示可用的部门名称，以区分同名成员。

**Architecture:** `ForwardSearchList` 在挂载时调用现有部门目录接口一次，并把返回的部门数组转换为 `departmentID` 到名称的只读映射。企业成员结果以直接部门名称、目录映射、LDAP DN 的 `ou=` 值的顺序解析部门；现有 `CheckItem` 继续负责姓名下方的部门和岗位渲染。

**Tech Stack:** React、TypeScript、Ant Design、Node.js `assert` 合约测试。

## Global Constraints

- 只改变消息转发的专用搜索路径，不改变通用选择器、群组、智能体、转发确认或发送逻辑。
- 不新增后端接口；复用 `getADDepartmentList`、`searchADMembers` 和既有 `CheckItem`。
- 部门目录请求失败不得阻断人员、群组或智能体搜索。
- 保留工作区已有的非本需求修改，不暂存或编辑它们。

---

### Task 1: 补全转发人员结果的部门名称

**Files:**

- Modify: `scripts/forwardDirectSearchBehavior.test.cts`
- Modify: `src/pages/common/ChooseModal/ChooseBox/ForwardSearchList.tsx`

**Interfaces:**

- Consumes: `getADDepartmentList(): Promise<{ data: GetADDepartmentListResp }>`、`SearchADMembersResp.members` 和 `CheckItem` 的可选 `departmentName` 字段。
- Produces: 转发搜索企业成员的 `CheckListItem.departmentName`，优先为接口原始字段，其次为部门目录映射，最后为 LDAP DN 的首个 `ou=` 值。

- [x] **Step 1: 扩展失败的转发搜索合约测试**

在 `scripts/forwardDirectSearchBehavior.test.cts` 的现有 `searchADMembers` 断言之后加入以下断言，定义转发搜索必须加载部门目录并在成员映射中使用三层回退：

```ts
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
```

- [x] **Step 2: 运行测试并确认其因功能缺失失败**

Run:

```powershell
node --require ts-node/register/transpile-only scripts/forwardDirectSearchBehavior.test.cts
```

Expected: `AssertionError`，指出 `ForwardSearchList.tsx` 尚未包含部门目录加载或 `resolveDepartmentName`。

- [x] **Step 3: 以最小实现加载和解析部门名称**

在 `ForwardSearchList.tsx` 中从 `@/api/organization` 额外导入 `getADDepartmentList` 与 `ADDepartmentMemberInfo`。保留现有 `unwrapApiResponse`，并添加纯函数：

```ts
const parseDepartmentDN = (departmentID: string): string => {
  for (const part of departmentID.split(",")) {
    const value = part.trim();
    if (value.toLowerCase().startsWith("ou=")) return value.substring(3);
  }
  return "";
};

const resolveDepartmentName = (
  member: ADDepartmentMemberInfo,
  departmentNames: Record<string, string>,
): string =>
  member.departmentName?.trim() ||
  departmentNames[member.departmentID] ||
  parseDepartmentDN(member.departmentID || "");
```

添加 `departmentNames` 状态和仅在挂载时运行的 effect。effect 调用 `getADDepartmentList`，通过 `unwrapApiResponse` 读取 `departments`，并将每个非空 `departmentID` 与 `name` 写入映射；使用 `cancelled` 标记防止组件卸载后更新状态，并吞掉目录请求错误。将 `mapMembers` 改为接收该映射，并把当前直接读取 `member.departmentName` 的赋值改为：

```ts
departmentName: resolveDepartmentName(member, departmentNames),
```

在主查询与拼音回退查询调用 `mapMembers` 时传入 `departmentNames`。不要修改群组、智能体或 `CheckItem` 的渲染和点击行为。

- [x] **Step 4: 运行目标测试并确认通过**

Run:

```powershell
node --require ts-node/register/transpile-only scripts/forwardDirectSearchBehavior.test.cts
```

Expected: 输出 `forward direct search behavior tests passed`。

- [x] **Step 5: 运行静态检查和生产构建**

Run:

```powershell
npm run lint
npm run build
```

Expected: 两个命令均以退出码 0 结束；lint 不报告 `ForwardSearchList.tsx` 错误，生产构建完成。

- [x] **Step 6: 复核差异并提交本任务文件**

Run:

```powershell
git diff --check -- scripts/forwardDirectSearchBehavior.test.cts src/pages/common/ChooseModal/ChooseBox/ForwardSearchList.tsx
git diff -- scripts/forwardDirectSearchBehavior.test.cts src/pages/common/ChooseModal/ChooseBox/ForwardSearchList.tsx
```

Expected: 无空白错误，且差异仅包含转发搜索的部门目录加载、名称解析和对应合约测试。仅在允许提交时执行：

```powershell
git add -- scripts/forwardDirectSearchBehavior.test.cts src/pages/common/ChooseModal/ChooseBox/ForwardSearchList.tsx
git commit -m "fix: show departments in forward search"
```
