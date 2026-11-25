import {
  CopyOutlined,
  MessageOutlined,
  MoreOutlined,
  SelectOutlined,
} from "@ant-design/icons";
import { MessageItem as MessageItemType, MessageType } from "@openim/wasm-client-sdk";
import { Checkbox, Dropdown, Tooltip } from "antd";
import clsx from "clsx";
import { t } from "i18next";
import { FC, memo, useEffect, useRef, useState } from "react";

import OIMAvatar from "@/components/OIMAvatar";
import { useContactStore } from "@/store";
import {
  getAgentStreamPayload,
  isAgentStreamMessage,
} from "@/utils/agentStreamMessage";
import { feedbackToast } from "@/utils/common";
import {
  extractDigitalTwinText,
  isDigitalTwinMessage,
} from "@/utils/digitalTwinMessage";
import { downloadFileWithProgress, resolveFileDownloadUrl } from "@/utils/fileDownload";
import { copyImageToClipboard } from "@/utils/imageClipboard";

import AgentStreamMessageRender from "./AgentStreamMessageRender";
import AtTextMessageRender from "./AtTextMessageRender";
import CardMessageRender from "./CardMessageRender";
import CatchMessageRender from "./CatchMsgRenderer";
import DigitalTwinMessageRender from "./DigitalTwinMessageRender";
import FileMessageRender from "./FileMessageRender";
import ForwardMessageIcon from "./ForwardMessageIcon";
import MediaMessageRender from "./MediaMessageRender";
import MergeMessageRender from "./MergeMessageRender";
import styles from "./message-item.module.scss";
import MessageItemErrorBoundary from "./MessageItemErrorBoundary";
import MessageSuffix from "./MessageSuffix";
import QuoteMessageRender from "./QuoteMessageRender";
import TextMessageRender from "./TextMessageRender";

export interface IMessageItemProps {
  message: MessageItemType;
  isSender: boolean;
  disabled?: boolean;
  conversationID?: string;
  messageUpdateFlag?: string;
  isGroupChat?: boolean;
  isMultiSelectActive?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (clientMsgID: string) => void;
  onForward?: (message: MessageItemType) => void;
  onReply?: (message: MessageItemType) => void;
  onMultiSelect?: (message: MessageItemType) => void;
  onRevoke?: (message: MessageItemType) => void;
  onAvatarClick?: (message: MessageItemType) => void;
  onAvatarMention?: (message: MessageItemType) => void;
  onQuoteMessage?: (message: MessageItemType) => void | Promise<void>;
  imagePreviewIndex?: number;
  onImagePreview?: (index: number) => void;
}

const components: Record<number, FC<IMessageItemProps>> = {
  [MessageType.TextMessage]: TextMessageRender,
  [MessageType.PictureMessage]: MediaMessageRender,
  [MessageType.FileMessage]: FileMessageRender,
  [MessageType.CardMessage]: CardMessageRender,
  [MessageType.QuoteMessage]: QuoteMessageRender,
  [MessageType.MergeMessage]: MergeMessageRender,
  [MessageType.AtTextMessage]: AtTextMessageRender,
};

const MessageItem: FC<IMessageItemProps> = ({
  message,
  disabled,
  isSender,
  conversationID,
  isGroupChat,
  isMultiSelectActive,
  isSelected,
  onToggleSelect,
  onForward,
  onReply,
  onMultiSelect,
  onRevoke,
  onAvatarClick,
  onAvatarMention,
  onQuoteMessage,
  imagePreviewIndex,
  onImagePreview,
}) => {
  const messageWrapRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [mentionHovered, setMentionHovered] = useState(false);
  const mentionHoverTimer = useRef<number>();
  const isDigitalTwin = isDigitalTwinMessage(message);
  const isAgentStream = isAgentStreamMessage(message);
  const MessageRenderComponent = isAgentStream
    ? AgentStreamMessageRender
    : isDigitalTwin
    ? DigitalTwinMessageRender
    : components[message.contentType] || CatchMessageRender;

  // Look up sender's display name from friend list (remark > nickname > senderNickname).
  const senderName = useContactStore((state) => {
    const friend = state.friendList.find((f) => f.userID === message.sendID);
    return friend?.remark || friend?.nickname || message.senderNickname;
  });

  const showActions = !disabled && !isMultiSelectActive && hovered;
  const showAvatarMention =
    Boolean(isGroupChat) &&
    !isSender &&
    !disabled &&
    !isMultiSelectActive &&
    mentionHovered;

  const handleMentionMouseEnter = () => {
    if (mentionHoverTimer.current) window.clearTimeout(mentionHoverTimer.current);
    setMentionHovered(true);
  };

  const handleMentionMouseLeave = () => {
    mentionHoverTimer.current = window.setTimeout(() => setMentionHovered(false), 160);
  };

  useEffect(
    () => () => {
      if (mentionHoverTimer.current) window.clearTimeout(mentionHoverTimer.current);
    },
    [],
  );
  const isTextMessage =
    message.contentType === MessageType.TextMessage || isDigitalTwin || isAgentStream;
  const isImageMessage = message.contentType === MessageType.PictureMessage;
  const isFileMessage = message.contentType === MessageType.FileMessage;

  const copyMessage = async () => {
    try {
      if (isImageMessage) {
        const imageUrl =
          message.pictureElem?.sourcePicture?.url ||
          message.pictureElem?.snapshotPicture?.url ||
          "";
        await copyImageToClipboard(imageUrl);
      } else if (isFileMessage) {
        const fileUrl = message.fileElem?.sourceUrl || "";
        if (!fileUrl) throw new Error("File URL is empty");

        if (window.electronAPI?.ipcInvoke) {
          const savedPath = await downloadFileWithProgress({
            url: fileUrl,
            fileName: message.fileElem?.fileName,
            knownSize: message.fileElem?.fileSize,
            showProgressToast: false,
          });
          if (!savedPath) throw new Error("File was not saved");

          const copyError = await window.electronAPI.ipcInvoke<string>(
            "copyLocalFileToClipboard",
            savedPath,
          );
          if (copyError) throw new Error(copyError);
        } else {
          const response = await fetch(resolveFileDownloadUrl(fileUrl));
          if (!response.ok) {
            throw new Error(`File download failed with status ${response.status}`);
          }
          const blob = await response.blob();
          if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
            throw new Error("File clipboard is not supported");
          }
          const mimeType = blob.type || "application/octet-stream";
          await navigator.clipboard.write([
            new ClipboardItem({
              [mimeType]: blob,
            }),
          ]);
        }
      } else if (isTextMessage) {
        const text = isDigitalTwin
          ? extractDigitalTwinText(message)
          : isAgentStream
          ? getAgentStreamPayload(message)?.answerText || ""
          : message.textElem?.content || "";
        await navigator.clipboard.writeText(text);
      } else {
        return;
      }
      feedbackToast({ msg: t("toast.copySuccess") });
    } catch {
      feedbackToast({ msg: t("toast.copyFailed") });
    }
  };

  const directActions = [
    {
      key: "reply",
      label: t("placeholder.reply"),
      icon: <MessageOutlined />,
      onClick: () => onReply?.(message),
    },
    {
      key: "forward",
      label: t("placeholder.forward"),
      icon: <ForwardMessageIcon />,
      onClick: () => onForward?.(message),
    },
    {
      key: "copy",
      label: t("placeholder.copy"),
      icon: <CopyOutlined />,
      onClick: copyMessage,
    },
    {
      key: "check",
      label: t("placeholder.check"),
      icon: <SelectOutlined />,
      onClick: () => onMultiSelect?.(message),
    },
  ];

  return (
    <>
      <div
        id={`chat_${message.clientMsgID}`}
        className={clsx(
          "relative flex select-text px-5 py-3",
          isMultiSelectActive && "cursor-pointer",
        )}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={() => {
          if (isMultiSelectActive && onToggleSelect) {
            onToggleSelect(message.clientMsgID);
          }
        }}
      >
        {isMultiSelectActive && (
          <div className="flex items-center pr-3">
            <Checkbox
              checked={isSelected}
              onChange={() => onToggleSelect?.(message.clientMsgID)}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}
        <div
          className={clsx(
            styles["message-container"],
            isSender && styles["message-container-sender"],
          )}
        >
          <div
            className={styles.avatarWrap}
            onMouseEnter={handleMentionMouseEnter}
            onMouseLeave={handleMentionMouseLeave}
          >
            <OIMAvatar
              size={36}
              src={message.senderFaceUrl}
              text={senderName}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onAvatarClick?.(message);
              }}
            />
          </div>

          <div className={styles["message-wrap"]} ref={messageWrapRef}>
            <div
              className={clsx(
                styles["message-profile"],
                !isSender && isGroupChat && styles.profileWithMention,
                showAvatarMention && styles.profileMentionVisible,
              )}
              onMouseEnter={handleMentionMouseEnter}
              onMouseLeave={handleMentionMouseLeave}
            >
              {!isSender && isGroupChat && (
                <Tooltip title={t("placeholder.mention")} placement="top">
                  <button
                    type="button"
                    aria-label={t("placeholder.mention")}
                    className={styles.avatarMentionButton}
                    tabIndex={showAvatarMention ? 0 : -1}
                    onClick={(event) => {
                      event.stopPropagation();
                      onAvatarMention?.(message);
                    }}
                  >
                    <span aria-hidden>@</span>
                  </button>
                </Tooltip>
              )}
              <div
                title={senderName}
                className={clsx(
                  "max-w-[30%] truncate text-[var(--sub-text)]",
                  isSender ? "ml-2" : "mr-2",
                )}
              >
                {senderName}
              </div>
            </div>

            <div className={styles["menu-wrap"]}>
              <MessageItemErrorBoundary message={message}>
                <MessageRenderComponent
                  message={message}
                  isSender={isSender}
                  disabled={disabled}
                  isMultiSelectActive={isMultiSelectActive}
                  imagePreviewIndex={imagePreviewIndex}
                  onImagePreview={onImagePreview}
                  onQuoteMessage={onQuoteMessage}
                />
              </MessageItemErrorBoundary>

              <MessageSuffix
                message={message}
                isSender={isSender}
                disabled={false}
                conversationID={conversationID}
              />

              {showActions && (
                <div
                  className={styles.actionToolbar}
                  onClick={(e) => e.stopPropagation()}
                >
                  {directActions.map((action) => (
                    <Tooltip key={action.key} title={action.label} placement="top">
                      <button
                        type="button"
                        aria-label={action.label}
                        className={styles.actionButton}
                        onClick={action.onClick}
                      >
                        {action.icon}
                      </button>
                    </Tooltip>
                  ))}
                  {isSender && (
                    <Tooltip title={t("placeholder.more")} placement="top">
                      <Dropdown
                        menu={{
                          items: [
                            {
                              key: "revoke",
                              label: t("placeholder.revoke"),
                              danger: true,
                              onClick: ({ domEvent }) => {
                                domEvent.stopPropagation();
                                onRevoke?.(message);
                              },
                            },
                          ],
                        }}
                        trigger={["click"]}
                      >
                        <button
                          type="button"
                          aria-label={t("placeholder.more")}
                          className={styles.actionButton}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <MoreOutlined />
                        </button>
                      </Dropdown>
                    </Tooltip>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default memo(MessageItem);
