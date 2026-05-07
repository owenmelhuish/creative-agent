import { KnowledgeEditor } from '@/components/library/knowledge-editor';

export default function VisualIdentityPage() {
  return (
    <KnowledgeEditor
      docType="visual_identity"
      title="Visual Identity"
      description="The visual rules — typography, layout conventions, colour usage, on-image copy positioning, photographic style. Paired with the canonical reference grid so the agent can both see and read the brand."
      placeholder="## Typography&#10;&#10;- Display: Fraunces, italic, low-contrast pairings&#10;- Body: …"
    />
  );
}
