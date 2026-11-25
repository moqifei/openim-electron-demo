import { MessageReceiveOptType, MessageType } from "@openim/wasm-client-sdk";
import type { MessageItem } from "@openim/wasm-client-sdk/lib/types/entity";

export const isConversationDoNotDisturb = (conversation?: {
  recvMsgOpt?: MessageReceiveOptType;
}) => conversation?.recvMsgOpt === MessageReceiveOptType.NotNotify;

export const isMessageMentioningCurrentUser = (
  message: Pick<MessageItem, "contentType" | "atTextElem">,
  userID: string,
) =>
  message.contentType === MessageType.AtTextMessage &&
  Boolean(
    message.atTextElem?.isAtSelf ||
      message.atTextElem?.atUserList?.includes(userID) ||
      message.atTextElem?.atUserList?.includes("AtAllTag"),
  );
