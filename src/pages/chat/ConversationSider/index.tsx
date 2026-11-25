import clsx from "clsx";
import { t } from "i18next";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Virtuoso, VirtuosoHandle } from "react-virtuoso";

import sync from "@/assets/images/common/sync.png";
import sync_error from "@/assets/images/common/sync_error.png";
import FlexibleSider from "@/components/FlexibleSider";
import { useConversationStore, useUserStore } from "@/store";
import { getIMHost } from "@/utils/config";
import { conversationSort } from "@/utils/imCommon";

import ConversationItemComp from "./ConversationItem";
import styles from "./index.module.scss";
import { useDigitalTwinConversationSummaries } from "./useDigitalTwinConversationSummaries";

const ConnectBar = () => {
  const userStore = useUserStore();
  const showLoading =
    userStore.syncState === "loading" || userStore.connectState === "loading";
  const showFailed =
    userStore.syncState === "failed" || userStore.connectState === "failed";

  const loadingTip =
    userStore.syncState === "loading" ? t("connect.syncing") : t("connect.connecting");

  const errorTip =
    userStore.syncState === "failed"
      ? t("connect.syncFailed")
      : t("connect.connectFailed");

  if (userStore.reinstall) {
    return null;
  }

  return (
    <>
      {showLoading && (
        <div className="flex h-7 items-center justify-center bg-[var(--primary-light)]">
          <img
            src={sync}
            alt="sync"
            className={clsx("mr-1.5 h-3 w-3", styles.loading)}
          />
          <span className="text-xs text-[var(--primary)]">{loadingTip}</span>
        </div>
      )}
      {showFailed && (
        <div className="flex h-7 items-center justify-center bg-[rgba(245,63,63,0.06)]">
          <img src={sync_error} alt="sync" className="mr-1.5 h-3 w-3" />
          <span className="text-xs text-[var(--danger)]">{errorTip}</span>
        </div>
      )}
    </>
  );
};

const ConversationList = ({ pinScope }: { pinScope: string }) => {
  const api = window.electronAPI;
  const { conversationID } = useParams();
  const conversationList = useConversationStore((state) => state.conversationList);
  const [pinnedConversationIDs, setPinnedConversationIDs] =
    useState<ReadonlySet<string>>();

  useEffect(() => {
    if (!api || !pinScope) return;

    let active = true;
    void api.ipcInvoke<string[]>("getPinnedConversationIDs", pinScope).then(
      (ids) => {
        if (active) setPinnedConversationIDs(new Set(ids));
      },
      (error) => {
        console.error("Failed to load locally pinned conversations", error);
      },
    );
    return () => {
      active = false;
    };
  }, [api, pinScope]);

  const setConversationPinned = async (id: string, isPinned: boolean) => {
    if (!api) return;
    await api.ipcInvoke("setConversationPinned", pinScope, id, isPinned);
    setPinnedConversationIDs((previous) => {
      const next = new Set(previous);
      if (isPinned) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const sortedConversationList = useMemo(
    () => conversationSort(conversationList, undefined, pinnedConversationIDs),
    [conversationList, pinnedConversationIDs],
  );
  const getConversationListByReq = useConversationStore(
    (state) => state.getConversationListByReq,
  );
  const digitalTwinSummaries =
    useDigitalTwinConversationSummaries(sortedConversationList);
  const virtuoso = useRef<VirtuosoHandle>(null);
  const hasmore = useRef(true);
  const loading = useRef(false);

  const endReached = async () => {
    if (!hasmore.current || loading.current) return;
    loading.current = true;
    hasmore.current = await getConversationListByReq(true);
    loading.current = false;
  };

  return (
    <div>
      <ConnectBar />
      <FlexibleSider
        needHidden={Boolean(conversationID)}
        wrapClassName="left-2 right-2 top-1.5 flex flex-col"
      >
        <Virtuoso
          className="min-h-0 flex-1"
          data={sortedConversationList}
          ref={virtuoso}
          endReached={() => {
            void endReached();
          }}
          computeItemKey={(_, item) => item.conversationID}
          itemContent={(_, conversation) => (
            <ConversationItemComp
              isActive={conversationID === conversation.conversationID}
              conversation={conversation}
              digitalTwinSummary={digitalTwinSummaries[conversation.conversationID]}
              isPinned={pinnedConversationIDs?.has(conversation.conversationID)}
              onSetPinned={
                api && pinnedConversationIDs ? setConversationPinned : undefined
              }
            />
          )}
        />
      </FlexibleSider>
    </div>
  );
};

const ConversationSider = () => {
  const userID = useUserStore((state) => state.selfInfo.userID);
  const pinScope = userID ? JSON.stringify([getIMHost(), userID]) : "";
  return <ConversationList key={pinScope} pinScope={pinScope} />;
};

export default ConversationSider;
