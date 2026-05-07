import { KnowledgeEditor } from '@/components/library/knowledge-editor';

export default function FoundationPage() {
  return (
    <KnowledgeEditor
      docType="foundation"
      title="Brand Foundation"
      description="Who the brand is and what it stands for. Master positioning doc — pasted into every generation as the agent's first context."
      placeholder="# Sambucol Canada&#10;&#10;## Who we are&#10;&#10;A heritage immune-support brand…"
    />
  );
}
