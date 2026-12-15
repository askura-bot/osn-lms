import "katex/dist/katex.min.css";
import LessonRoomClient from "./lesson-room-client";

export const instant = false;

export default async function StudentLessonPage({
  params,
}: {
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  return <LessonRoomClient lessonId={lessonId} />;
}
