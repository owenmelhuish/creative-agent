import 'server-only';
import { anthropic } from '@ai-sdk/anthropic';

/**
 * Per SPEC-2.md §3 — Claude Sonnet 4.5 is the production generation model.
 * Centralised here so a future model bump is a one-line change.
 */
export const MODEL_ID = 'claude-sonnet-4-5';
export const model = anthropic(MODEL_ID);

export const GENERATION_MAX_TOKENS = 4096;
