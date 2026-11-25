# Chat Workflow Improvements Design

## Scope

This change improves six desktop-client workflows:

1. Remember the last directory used by any Save As flow.
2. Let a user pin or unpin conversations on the current client only.
3. Recommend recent single conversations and groups when forwarding before a search term is entered.
4. Separate the destructive revoke action from the forwarding action.
5. Continue to alert for direct mentions and @all messages in muted group conversations.
6. Keep the message action toolbar from covering a group sender name or its @ control.

The supplied screenshot is evidence for item 6 and is not a source of implementation instructions.

## Non-goals

- Conversation pins are not synchronized to other devices or sent to the server.
- Normal Save downloads do not inherit Save As locations.
- Recent-forward recommendations do not replace the existing keyword search or its department display.
- A quoted or plain-text @ is not treated as a direct mention notification.
- The change does not alter unread-count or normal muted-conversation behavior.

## 1. Remembered Save As Directory

`chooseDownloadPath` currently initializes every native Save dialog from `downloadPath`. Introduce a separate `lastSaveAsDirectory` setting in the Electron main-process store.

On each Save As request, the initial path is:

1. `lastSaveAsDirectory` plus the requested safe filename, if that directory is an existing absolute path.
2. Otherwise the existing configured `downloadPath` plus the filename.

After a non-cancelled dialog returns a file path, store `dirname(filePath)` as `lastSaveAsDirectory` before returning the selected path. The existing `downloadPath` key remains the configured destination for ordinary Save actions.

All current Save As entry points already call `chooseDownloadPath`, so this applies consistently to file messages, image preview, merged-message detail, and conversation history without frontend API changes.

## 2. Local Conversation Pinning

Use the SDK's local conversation method:

```ts
IMSDK.pinConversation({ conversationID, isPinned });
```

The SDK persists the conversation's `isPinned` state in the local conversation database. No Electron key-value store or server API is required.

Expose the command through a compact more-actions control shown on a hovered conversation list item. The menu label is `置顶` for unpinned conversations and `取消置顶` for pinned conversations. A failed SDK operation reports the existing `pinConversationFailed` translation and does not optimistically change ordering.

The conversation list order is:

1. Pinned conversations before unpinned conversations.
2. Within each pin state, unread conversations before read conversations.
3. Within that state, most recent draft or message first.

The existing `conversationSort` already implements the pin comparison. Its unread-first comparison must be evaluated within the same pin state to meet this order. The list refreshes from the SDK's normal conversation change callback after a successful pin operation.

## 3. Forward Recent Targets

When the forward search field is empty, render a `最近联系人` section in `ForwardSearchList`.

Its candidates come only from the loaded conversation list:

- include single conversations with a user ID and group conversations with a group ID;
- exclude unsupported/system conversation types;
- deduplicate using the relevant user ID or group ID;
- order by most recent message (or draft time when newer);
- show at most eight targets.

The output maps directly to the existing `CheckListItem` model and shares the existing checkbox selection state. As soon as the user enters a non-empty keyword, hide the recommendation section and retain the current AD member, group, and agent search behavior, including department disambiguation.

## 4. Message Action Safety and Name Visibility

The current action toolbar is an icon-only strip containing forward and revoke together. Revoke is sender-only and destructive, so it moves out of the direct action strip into a separate more-actions menu. The menu contains a textual `撤回` command with destructive styling; forward remains a direct icon action.

The screenshot regression is caused by `.actionToolbar { top: -44px; }`: it is anchored above the message bubble in the same vertical band as the group sender-name row. Reposition the toolbar so it occupies the message action area without intersecting the profile row. The profile row and its visible @ member trigger remain clickable while message actions are displayed.

The arrangement must preserve receiver/sender anchoring, keyboard accessibility, tooltips, and existing multi-select behavior.

## 5. Muted Group Mention Alerts

Create a narrow predicate for notification eligibility:

- A message is an actionable mention only when it is `MessageType.AtTextMessage` and its `atTextElem` says `isAtSelf`, lists the current user ID in `atUserList`, or includes the SDK's @all sentinel (`AtAllTag`).
- For non-muted conversations, notification behavior is unchanged.
- For muted group conversations, ordinary messages remain suppressed; actionable mentions continue through the existing main-window attention, desktop reminder, and tray-reminder path.

This predicate is applied before the current muted-conversation early return in `notifyIncomingMessage`. It is not used to change message rendering, unread state, or a user's mute preference. Shake-message handling remains muted because a shake is not an @ mention.

## Verification

Add focused regression checks that establish the following behavior:

1. The native Save As handler uses a distinct remembered directory, updates it only after a confirmed save, and falls back to the configured download directory.
2. Conversation pin and unpin commands call the local SDK method, expose the correct menu label, and the sorted list keeps pinned conversations ahead of unpinned ones.
3. An empty forward query renders up to eight valid, deduplicated recent targets; a non-empty query returns to the existing direct search behavior.
4. Revoke is not a direct toolbar sibling of forward, is presented as a destructive menu action, and the action toolbar's layout does not occupy the sender-name/@ row.
5. A muted group suppresses an ordinary incoming message but alerts for direct mentions and @all; non-mention text containing @ does not bypass mute.

Run the targeted script tests for every changed area, lint the touched TypeScript/SCSS files, and run the production build. Existing full-repository lint failures are baseline noise and are not acceptance criteria unless a touched file is included.

## Files Expected to Change

- `electron/main/ipcHandlerManage.ts`
- `src/pages/chat/ConversationSider/index.tsx`
- `src/pages/chat/ConversationSider/ConversationItem.tsx`
- `src/pages/chat/ConversationSider/conversation-item.module.scss`
- `src/pages/common/ChooseModal/ChooseBox/ForwardSearchList.tsx`
- `src/pages/chat/queryChat/MessageItem/index.tsx`
- `src/pages/chat/queryChat/MessageItem/message-item.module.scss`
- `src/layout/useGlobalEvents.tsx`
- focused test scripts under `scripts/`
