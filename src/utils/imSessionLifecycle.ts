let pendingIMSDKLogout: Promise<void> | undefined;
let initializedIMSDKServer: string | undefined;

export const startIMSDKLogout = (
  logout: () => Promise<unknown>,
  onError: (error: unknown) => void,
) => {
  if (pendingIMSDKLogout) return pendingIMSDKLogout;

  const pending = (async () => {
    try {
      await logout();
    } catch (error) {
      onError(error);
    }
  })();
  pendingIMSDKLogout = pending;

  void pending.finally(() => {
    if (pendingIMSDKLogout === pending) {
      pendingIMSDKLogout = undefined;
    }
  });

  return pending;
};

export const waitForPendingIMSDKLogout = () => pendingIMSDKLogout;

export const ensureIMSDKServer = async (
  serverKey: string,
  unInitSDK: () => Promise<unknown>,
  initSDK: () => Promise<unknown>,
) => {
  if (initializedIMSDKServer === serverKey) return;

  if (initializedIMSDKServer) {
    initializedIMSDKServer = undefined;
    await unInitSDK();
  }

  await initSDK();
  initializedIMSDKServer = serverKey;
};
