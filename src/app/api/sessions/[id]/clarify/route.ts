import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, notFound, ok } from '@/lib/library/api';
import type { Session } from '@/lib/supabase/types';

export const runtime = 'nodejs';

/**
 * POST /api/sessions/[id]/clarify
 * Stage 3 — operator answers the agent's clarifying questions. Records
 * the operator messages into clarifying_chat alongside the existing
 * agent questions, advances the session to stage='generating'. The
 * subsequent /generate call sees the full chat in context (the prompt
 * assembler reads clarifying_chat when building the brief).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return bad('Invalid JSON');
  }
  if (typeof payload !== 'object' || payload === null) return bad('Invalid payload');
  const body = payload as { answers?: unknown };
  if (!Array.isArray(body.answers)) return bad('answers must be an array');
  const answers = body.answers
    .filter((a): a is string => typeof a === 'string')
    .map((a) => a.trim());

  try {
    const supabase = getServiceSupabase();
    const { data: session, error } = await supabase
      .from('sessions')
      .select('*')
      .eq('id', params.id)
      .maybeSingle();
    if (error) throw error;
    if (!session) return notFound('Session not found');
    const s = session as Session;

    if (s.stage !== 'clarifying') {
      return bad(`Session is in stage '${s.stage}'; cannot clarify`);
    }
    const existing = s.clarifying_chat ?? [];
    const agentQuestions = existing.filter((m) => m.role === 'agent');

    if (answers.length !== agentQuestions.length) {
      return bad(
        `Expected ${agentQuestions.length} answer(s), got ${answers.length}`,
      );
    }

    // Interleave: agent question → operator answer
    const merged: Session['clarifying_chat'] = [];
    for (let i = 0; i < agentQuestions.length; i++) {
      merged!.push(agentQuestions[i]);
      merged!.push({ role: 'operator', content: answers[i] });
    }

    const { data: updated, error: updateErr } = await supabase
      .from('sessions')
      .update({
        stage: 'generating',
        clarifying_chat: merged,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.id)
      .select()
      .single();
    if (updateErr) throw updateErr;

    return ok({ session: updated as Session });
  } catch (err) {
    return fail(err, 'Failed to record clarification');
  }
}
