import 'server-only';
import { generateObject } from 'ai';
import { model } from './model';
import { assembleContext } from './system-prompt';
import { draftBriefSchema, type DraftBriefOutput } from './schemas';
import type { IntakeData, ReferencePost, Session } from '@/lib/supabase/types';

export type DraftBriefArgs = {
  brandId: string;
  plannedDate: string; // YYYY-MM-DD
  chatHistory: NonNullable<Session['clarifying_chat']>;
};

/**
 * Calendar-first ideation: from a target date + brand context (+ optional
 * prior chat history), the agent drafts a strategic brief and a
 * conversational message. Text-only — visual context is loaded later in
 * the actual generation step, so this draft step stays cheap and fast.
 */
export async function draftBrief(args: DraftBriefArgs): Promise<DraftBriefOutput> {
  const ctx = await assembleContext(args.brandId, {} as IntakeData);
  const system = buildSystem(ctx, args.plannedDate);
  const messages = buildMessages(args.chatHistory);

  const { object } = await generateObject({
    model,
    schema: draftBriefSchema,
    system,
    messages,
    maxTokens: 1200,
  });
  return object;
}

function buildSystem(
  ctx: Awaited<ReturnType<typeof assembleContext>>,
  plannedDate: string,
): string {
  const sections: string[] = [];

  sections.push(
    `# ROLE
You are a senior creative director planning a single Instagram post for ${ctx.brand.name}. You're talking with the operator to land on the brief — theme, moment, tone — that will fuel the actual caption + visual generation later. You see the brand's voice, audience, visual rules, and what's been posted recently. Your job here is to PROPOSE a strategic direction for the target date, then refine based on the operator's pushback.`,
  );

  sections.push(`# BRAND FOUNDATION\n${ctx.knowledge.foundation ?? '(not yet provided)'}`);
  sections.push(`# VOICE & TONE\n${ctx.knowledge.voice ?? '(not yet provided)'}`);
  sections.push(`# AUDIENCE\n${ctx.knowledge.audience ?? '(not yet provided)'}`);
  sections.push(buildReferenceSummary(ctx.canonicalReferences));
  sections.push(buildRecentCalendar(ctx.recentCalendar));
  sections.push(buildDateContext(plannedDate));

  sections.push(
    `# RESPONSE RULES
- The structured tool output is mandatory. No prose outside it.
- "message" is what the operator sees as a chat bubble — 1-3 sentences, conversational, never repeat the structured draft verbatim.
- Acknowledge the date and brand context in your message. Propose a direction. Invite pushback.
- If the operator's previous message asked for something specific, address it directly and update the draft accordingly.
- Don't propose product names or specific reference posts — the operator picks those in the form afterward. Focus on the strategic angle: theme, moment, tone, the WHY for this date.
- Be concise. The operator's time is valuable; they'd rather have a strong opinion than a hedged one.`,
  );

  return sections.join('\n\n---\n\n');
}

function buildMessages(chat: NonNullable<Session['clarifying_chat']>) {
  const synthetic = {
    role: 'user' as const,
    content: 'Draft the brief for the target date and open the conversation.',
  };
  if (chat.length === 0) return [synthetic];
  // Replay chat as alternating user/assistant turns. Our chat starts with
  // an agent (assistant) message, but Anthropic requires the first message
  // be from the user — so we prepend a synthetic user kickoff.
  const mapped = chat.map((msg) => ({
    role: (msg.role === 'agent' ? 'assistant' : 'user') as 'assistant' | 'user',
    content: msg.content,
  }));
  return mapped[0].role === 'assistant' ? [synthetic, ...mapped] : mapped;
}

function buildReferenceSummary(refs: ReferencePost[]): string {
  if (refs.length === 0) {
    return '# CANONICAL POSTS (the brand\'s strongest past work)\n(none seeded yet)';
  }
  const blocks = refs.slice(0, 12).map((r, i) => {
    const onImage = r.on_image_headline ? ` — "${r.on_image_headline}"` : '';
    const notes = r.notes ? ` (${r.notes})` : '';
    return `${i + 1}.${onImage}${notes}\n   Caption snippet: ${r.caption.slice(0, 140)}${r.caption.length > 140 ? '…' : ''}`;
  });
  return `# CANONICAL POSTS (the brand's strongest past work)\nRead these as a corpus of what works — themes the brand has hit, language patterns, recurring moments. Don't propose a near-duplicate.\n\n${blocks.join('\n\n')}`;
}

function buildRecentCalendar(
  rows: Awaited<ReturnType<typeof assembleContext>>['recentCalendar'],
): string {
  if (rows.length === 0) {
    return '# RECENT CALENDAR\n(no posts scheduled in the last few weeks)';
  }
  const lines = rows.map((r) => {
    const card = r.card_data as { caption?: string };
    const snippet = (card.caption ?? '').slice(0, 100);
    return `- ${r.scheduled_for}: ${snippet}${snippet.length === 100 ? '…' : ''}`;
  });
  return `# RECENT CALENDAR (avoid repeating these themes too soon)\n${lines.join('\n')}`;
}

function buildDateContext(date: string): string {
  const parsed = parseISO(date);
  if (!parsed) return `# TARGET DATE\n${date}`;
  const dayName = parsed.toLocaleDateString('en-US', { weekday: 'long' });
  const monthName = parsed.toLocaleDateString('en-US', { month: 'long' });
  const day = parsed.getDate();
  const seasonalHints = seasonalContext(parsed);
  return `# TARGET DATE
${dayName}, ${monthName} ${day}, ${parsed.getFullYear()}${seasonalHints ? `\n${seasonalHints}` : ''}

Anchor the brief in what makes this date specific — the season, the day of the week, the moment in the year. A Tuesday in late January is a different post from a Saturday in early August.`;
}

function parseISO(s: string): Date | null {
  const [y, m, d] = s.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function seasonalContext(date: Date): string {
  const m = date.getMonth() + 1; // 1-12
  const d = date.getDate();
  const hints: string[] = [];

  // Major Canadian/North American moments. Coarse — the agent layers nuance.
  if (m === 1 && d <= 7) hints.push('New Year / resolution moment.');
  if (m === 1 && d >= 15 && d <= 22) hints.push('Blue Monday window (third Monday in January).');
  if (m === 2 && d >= 10 && d <= 15) hints.push('Valentine\'s Day adjacent.');
  if (m === 2 && d >= 18 && d <= 22) hints.push('Family Day weekend (Canada, third Mon Feb).');
  if (m === 3 && d >= 10 && d <= 20) hints.push('March Break window (school breaks vary by province).');
  if (m === 3 || m === 4) hints.push('Spring transition — cold/flu lingering, allergy season ramping.');
  if (m === 4 && d >= 18 && d <= 22) hints.push('Earth Day adjacent.');
  if (m === 5 && d >= 8 && d <= 14) hints.push('Mother\'s Day weekend (second Sunday in May).');
  if (m === 5 && d >= 18 && d <= 24) hints.push('Victoria Day long weekend (Canada).');
  if (m === 6 && d >= 14 && d <= 22) hints.push('Father\'s Day weekend (third Sunday in June).');
  if (m === 6 && d >= 28) hints.push('Canada Day weekend approaching.');
  if (m === 7 && d <= 4) hints.push('Canada Day weekend / Independence Day.');
  if (m === 7 || (m === 8 && d <= 20)) hints.push('Summer peak — travel, outdoor activity, summer-cold messaging.');
  if (m === 8 && d >= 21) hints.push('End-of-summer / back-to-school ramp.');
  if (m === 9) hints.push('Back-to-school. Cold/flu season begins.');
  if (m === 10) hints.push('Cold/flu season ramping. Thanksgiving (Canada, second Mon Oct).');
  if (m === 10 && d >= 28) hints.push('Halloween adjacent.');
  if (m === 11 && d <= 7) hints.push('Daylight-saving end (Canada). Darker afternoons.');
  if (m === 11 && d >= 20) hints.push('Black Friday / Cyber Monday promotional window.');
  if (m === 12 && d <= 24) hints.push('Holiday season — gifting, family, "stock up before company arrives".');
  if (m === 12 && d >= 25) hints.push('Between-holidays week — slow, reflective, "ready for the new year".');
  // Day-of-week note for any date.
  const dow = date.getDay();
  if (dow === 0) hints.push('Sunday — reflective / slow-feed energy.');
  else if (dow === 1) hints.push('Monday — fresh-start cadence.');
  else if (dow === 5) hints.push('Friday — pre-weekend, lighter energy.');
  else if (dow === 6) hints.push('Saturday — leisure / family time.');

  return hints.join(' ');
}
