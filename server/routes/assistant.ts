import { Router } from 'express';
import type { ActiveEditorContext, AssistantChatMessage } from '@shared/types/assistant';
import { studioDb } from '../db/schema';
import { runAssistantTurn, type AssistantModel } from '../ai/assistantAi';

const router = Router();

router.get('/history', (_req, res) => {
  res.json(studioDb.listChats());
});

router.delete('/history', (_req, res) => {
  studioDb.clearChats();
  res.json({ ok: true });
});

router.post('/chat', async (req, res) => {
  try {
    const {
      message,
      model = 'gemini-4-hydrogen',
      context = { activeTab: 'maps' },
    } = req.body as {
      message?: string;
      model?: AssistantModel;
      context?: ActiveEditorContext;
    };

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'message is required' });
    }

    const userMsg: AssistantChatMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      content: message.trim(),
      model,
      proposals: [],
      createdAt: new Date().toISOString(),
    };
    studioDb.addChat(userMsg);

    const history = studioDb.listChats();
    const lastInteractionId =
      [...history].reverse().find(m => m.role === 'assistant' && m.interactionId)?.interactionId || null;

    const reply = await runAssistantTurn({
      message: message.trim(),
      model,
      context,
      previousInteractionId: lastInteractionId,
    });

    const assistantMsg: AssistantChatMessage = {
      id: `msg_a_${Date.now()}`,
      role: 'assistant',
      content: reply.replyText,
      model: reply.modelUsed,
      interactionId: reply.interactionId,
      proposals: reply.proposals,
      createdAt: new Date().toISOString(),
    };
    studioDb.addChat(assistantMsg);

    res.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      aiMode: reply.aiMode,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
