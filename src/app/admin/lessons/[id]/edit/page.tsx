import "katex/dist/katex.min.css";
import LessonEditClient from "./lesson-edit-client";

export const instant = false;

export default async function AdminLessonEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LessonEditClient lessonId={id} />;
}
