import { KnowledgeEditor } from '@/components/library/knowledge-editor';

export default function AudiencePage() {
  return (
    <KnowledgeEditor
      docType="audience"
      title="Audience"
      description="Who we're talking to. Demographics, psychographics, the moments and motivations that bring them to the brand."
      placeholder="## Primary audience&#10;&#10;Canadian parents 30-50, immune-curious…"
    />
  );
}
