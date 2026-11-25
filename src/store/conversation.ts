import {
  ConversationItem,
  GroupItem,
  GroupMemberItem,
  MessageItem,
} from "@openim/wasm-client-sdk/lib/types/entity";
import { t } from "i18next";
import { create } from "zustand";

import { IMSDK } from "@/layout/MainContentWrap";
import { feedbackToast } from "@/utils/common";
import { getIMHost } from "@/utils/config";
import { conversationSort, isGroupSession } from "@/utils/imCommon";
import { getIMUserID } from "@/utils/storage";

import { ConversationListUpdateType, ConversationStore } from "./type";
import { useUserStore } from "./user";

const CONVERSATION_SPLIT_COUNT = 500;
let conversationPageOffset = 0;

const mergeConversations = (conversations: ConversationItem[]) => {
  const conversationMap = new Map<string, ConversationItem>();
  conversations.forEach((conversation) => {
    conversationMap.set(conversation.conversationID, conversation);
  });
  return Array.from(conversationMap.values());
};

const getPinnedConversations = async (loadedConversations: ConversationItem[]) => {
  const userID = await getIMUserID();
  const electronAPI = globalThis.window?.electronAPI;
  if (!userID || !electronAPI) return [] as ConversationItem[];

  const scope = JSON.stringify([getIMHost(), userID]);
  const pinnedIDs = await electronAPI.ipcInvoke<string[]>(
    "getPinnedConversationIDs",
    scope,
  );
  const loadedIDs = new Set(loadedConversations.map((item) => item.conversationID));
  const missingIDs = Array.from(new Set(pinnedIDs)).filter((id) => !loadedIDs.has(id));
  if (!missingIDs.length) return [] as ConversationItem[];

  const { data } = await IMSDK.getMultipleConversation(JSON.stringify(missingIDs));
  return data;
};

export const useConversationStore = create<ConversationStore>()((set, get) => ({
  conversationList: [],
  currentConversation: undefined,
  unReadCount: 0,
  currentGroupInfo: undefined,
  currentMemberInGroup: undefined,
  quoteMessage: undefined,
  editingMessage: undefined,

  /* Font size for chat input (px), default 14 */
  chatFontSize: Number(localStorage.getItem("chatFontSize")) || 14,
  setChatFontSize: (size: number) => {
    localStorage.setItem("chatFontSize", String(size));
    set(() => ({ chatFontSize: size }));
  },

  /* Per-conversation input draft (unsent text) */
  conversationDrafts: {},
  saveConversationDraft: (conversationID, draftText) => {
    set((state) => ({
      conversationDrafts: {
        ...state.conversationDrafts,
        [conversationID]: draftText,
      },
    }));
  },
  getConversationDraft: (conversationID) => {
    return get().conversationDrafts[conversationID] ?? "";
  },
  clearConversationDraft: (conversationID) => {
    set((state) => {
      const drafts = { ...state.conversationDrafts };
      delete drafts[conversationID];
      return { conversationDrafts: drafts };
    });
  },

  getConversationListByReq: async (isOffset?: boolean) => {
    let tmpConversationList = [] as ConversationItem[];
    try {
      const offset = isOffset ? conversationPageOffset : 0;
      const { data } = await IMSDK.getConversationListSplit({
        offset,
        count: CONVERSATION_SPLIT_COUNT,
      });
      tmpConversationList = data;
      conversationPageOffset = offset + data.length;
    } catch (error) {
      feedbackToast({ error, msg: t("toast.getConversationFailed") });
      return true;
    }
    const baseList = isOffset ? get().conversationList : [];
    let nextList = mergeConversations([...baseList, ...tmpConversationList]);
    try {
      nextList = mergeConversations([
        ...nextList,
        ...(await getPinnedConversations(nextList)),
      ]);
    } catch (error) {
      console.warn("[conversation] get local pinned conversations failed", error);
    }
    set(() => ({
      conversationList: conversationSort(nextList, nextList),
    }));
    return tmpConversationList.length === CONVERSATION_SPLIT_COUNT;
  },
  updateConversationList: (
    list: ConversationItem[],
    type: ConversationListUpdateType,
  ) => {
    const idx = list.findIndex(
      (c) => c.conversationID === get().currentConversation?.conversationID,
    );
    if (idx > -1) get().updateCurrentConversation(list[idx]);

    if (type === "filter") {
      set((state) => ({
        conversationList: conversationSort(
          [...list, ...state.conversationList],
          state.conversationList,
        ),
      }));
      return;
    }
    let filterArr: ConversationItem[] = [];
    const chids = list.map((ch) => ch.conversationID);
    filterArr = get().conversationList.filter(
      (tc) => !chids.includes(tc.conversationID),
    );

    set(() => ({ conversationList: conversationSort([...list, ...filterArr]) }));
  },
  updateCurrentConversation: async (
    conversation?: ConversationItem,
    isJump?: boolean,
  ) => {
    if (!conversation) {
      set(() => ({
        currentConversation: undefined,
        quoteMessage: undefined,
        currentGroupInfo: undefined,
        currentMemberInGroup: undefined,
      }));
      return;
    }
    const prevConversation = get().currentConversation;

    const toggleNewConversation =
      conversation.conversationID !== prevConversation?.conversationID;
    if (toggleNewConversation && isGroupSession(conversation.conversationType)) {
      get().getCurrentGroupInfoByReq(conversation.groupID);
      await get().getCurrentMemberInGroupByReq(conversation.groupID);
    }
    set(() => ({ currentConversation: { ...conversation } }));
  },
  getUnReadCountByReq: async () => {
    try {
      const { data } = await IMSDK.getTotalUnreadMsgCount();
      set(() => ({ unReadCount: data }));
      return data;
    } catch (error) {
      console.error(error);
      return 0;
    }
  },
  updateUnReadCount: (count: number) => {
    set(() => ({ unReadCount: count }));
  },
  getCurrentGroupInfoByReq: async (groupID: string) => {
    let groupInfo: GroupItem;
    try {
      const { data } = await IMSDK.getSpecifiedGroupsInfo([groupID]);
      groupInfo = data[0];
    } catch (error) {
      feedbackToast({ error, msg: t("toast.getGroupInfoFailed") });
      return;
    }
    set(() => ({ currentGroupInfo: { ...groupInfo } }));
  },
  updateCurrentGroupInfo: (groupInfo: GroupItem) => {
    set(() => ({ currentGroupInfo: { ...groupInfo } }));
  },
  getCurrentMemberInGroupByReq: async (groupID: string) => {
    let memberInfo: GroupMemberItem;
    const selfID = useUserStore.getState().selfInfo.userID;
    try {
      const { data } = await IMSDK.getSpecifiedGroupMembersInfo({
        groupID,
        userIDList: [selfID],
      });
      memberInfo = data[0];
    } catch (error) {
      set(() => ({ currentMemberInGroup: undefined }));
      feedbackToast({ error, msg: t("toast.getGroupMemberFailed") });
      return;
    }
    set(() => ({ currentMemberInGroup: memberInfo ? { ...memberInfo } : undefined }));
  },
  setCurrentMemberInGroup: (memberInfo?: GroupMemberItem) => {
    set(() => ({ currentMemberInGroup: memberInfo }));
  },
  tryUpdateCurrentMemberInGroup: (member: GroupMemberItem) => {
    const currentMemberInGroup = get().currentMemberInGroup;
    if (
      member.groupID === currentMemberInGroup?.groupID &&
      member.userID === currentMemberInGroup?.userID
    ) {
      set(() => ({ currentMemberInGroup: { ...member } }));
    }
  },
  setQuoteMessage: (message?: MessageItem) => {
    set(() => ({ quoteMessage: message }));
  },
  setEditingMessage: (msg) => {
    set(() => ({ editingMessage: msg }));
  },
  clearConversationStore: () => {
    conversationPageOffset = 0;
    set(() => ({
      conversationList: [],
      currentConversation: undefined,
      unReadCount: 0,
      currentGroupInfo: undefined,
      currentMemberInGroup: undefined,
      quoteMessage: undefined,
      conversationDrafts: {},
    }));
  },
}));
