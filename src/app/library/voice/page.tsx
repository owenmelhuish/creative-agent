import { KnowledgeEditor } from '@/components/library/knowledge-editor';

export default function VoicePage() {
  return (
    <KnowledgeEditor
      docType="voice"
      title="Voice & Tone"
      description="How the brand speaks. Cadence, vocabulary, what the brand would never say. The agent reads this every time before drafting."
      placeholder="## Voice&#10;&#10;Warm, knowing, never alarmist…"
    />
  );
}
