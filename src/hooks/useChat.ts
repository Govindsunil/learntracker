import { useState, useEffect, useCallback } from 'react';
import { askTutor, clearChatMessages, create, list } from '../lib/api';
import type { ChatMessage } from '../types';

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMessages = useCallback(async () => {
    setLoading(true);
    try {
      setMessages(await list<ChatMessage>('chat_messages', {
        sort: [{ field: 'created_at', ascending: true }],
        limit: 100,
      }));
    } catch (error) {
      console.error('Error fetching chat messages:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchMessages(); }, [fetchMessages]);

  const sendMessage = useCallback(async (
    content: string,
    contextSubject?: string,
    contextTopic?: string,
    contextEntryIds?: string[],
  ) => {
    if (!content.trim() || sending) return;
    setSending(true);
    setError(null);

    const context = {
      context_subject: contextSubject || null,
      context_topic: contextTopic || null,
      context_entry_ids: contextEntryIds || [],
    };

    try {
      const userMsg = await create<ChatMessage>('chat_messages', {
        role: 'user',
        content: content.trim(),
        ...context,
      });
      setMessages(prev => [...prev, userMsg]);

      const conversationMessages = [
        ...messages.map(message => ({ role: message.role, content: message.content })),
        { role: 'user', content: content.trim() },
      ];
      const { reply } = await askTutor({
        messages: conversationMessages,
        contextSubject,
        contextTopic,
        contextEntryIds,
      });
      if (!reply) throw new Error('No reply from AI tutor');

      const assistantMsg = await create<ChatMessage>('chat_messages', {
        role: 'assistant',
        content: reply,
        ...context,
      });
      setMessages(prev => [...prev, assistantMsg]);
    } catch (error) {
      console.error('Error sending chat message:', error);
      setError(error instanceof Error ? error.message : 'Failed to get AI response');
    } finally {
      setSending(false);
    }
  }, [messages, sending]);

  const clearChat = useCallback(async () => {
    try {
      await clearChatMessages();
      setMessages([]);
    } catch (error) {
      console.error('Error clearing chat messages:', error);
      setError(error instanceof Error ? error.message : 'Failed to clear chat');
    }
  }, []);

  return { messages, loading, sending, error, sendMessage, clearChat, refetch: fetchMessages };
}
