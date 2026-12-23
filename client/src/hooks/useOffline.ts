import { useEffect, useState } from "react";
import { socket } from "../socketClient";

/** Shorter waits are normal when a page opens, so they aren't worth a notice. */
const NOTICE_DELAY_MS = 1500;

/** Whether the player has been without a server long enough to be told. */
export function useOffline() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    const wait = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setOffline(true), NOTICE_DELAY_MS);
    };
    const onConnect = () => {
      window.clearTimeout(timer);
      setOffline(false);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", wait);
    if (!socket.connected) wait();
    return () => {
      window.clearTimeout(timer);
      socket.off("connect", onConnect);
      socket.off("disconnect", wait);
    };
  }, []);

  return offline;
}
