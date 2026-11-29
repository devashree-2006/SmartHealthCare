import { useCallback, useEffect, useState } from "react";
import { getNotifications, markNotificationRead } from "./careSyncApi";

export function formatNotificationTime(value) {
  if (!value) return "Recent";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recent";
  const diffMinutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function useNotifications(enabled = true) {
  const [rawNotifications, setRawNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError("");
    try {
      const items = await getNotifications();
      setRawNotifications(Array.isArray(items) ? items : []);
    } catch (err) {
      setError(err.message || "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    getNotifications()
      .then((items) => {
        if (!cancelled) {
          setRawNotifications(Array.isArray(items) ? items : []);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load notifications.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const activeItems = enabled ? rawNotifications : [];

  const markRead = useCallback(async (id) => {
    if (!id) return;
    try {
      await markNotificationRead(id);
      setRawNotifications((prev) =>
        prev.map((item) => (item._id === id ? { ...item, isRead: true } : item))
      );
    } catch {
      // Non-blocking error; caller can refresh notifications if needed.
    }
  }, []);

  const notifications = activeItems.map((item) => ({
    id: item._id,
    _id: item._id,
    title: item.title,
    message: item.message,
    time: formatNotificationTime(item.createdAt),
    type: item.type || "info",
    isRead: Boolean(item.isRead),
    link: item.link || "",
  }));

  const unreadCount = notifications.filter((item) => !item.isRead).length;

  return {
    notifications,
    unreadCount,
    loading,
    error,
    refresh,
    markRead,
  };
}
