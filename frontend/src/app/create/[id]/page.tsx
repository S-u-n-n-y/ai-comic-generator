import StoryboardView from './StoryboardView';

export default async function CreatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StoryboardView projectId={id} />;
}
