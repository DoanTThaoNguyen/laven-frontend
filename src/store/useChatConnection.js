import { useEffect, useState } from 'react';
import { connectChat } from '../services/chatService.js';

export function useChatConnection(user) {
  const [state, setState] = useState(null);
  const userId = user?.userId;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    let client;
    setState(null);
    connectChat(user).then((connection) => {
      if (!active) {
        void Promise.resolve(connection.close()).catch(() => {});
        return;
      }
      client = connection;
      setState({ userId, client });
    }).catch((error) => { if (active) setState({ userId, error }); });
    return () => {
      active = false;
      if (client) void Promise.resolve(client.close()).catch(() => {});
    };
  }, [user, userId]);
  return userId && state?.userId === userId ? state : {};
}
