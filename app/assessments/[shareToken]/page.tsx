import { notFound } from "next/navigation";
import { CandidateAssessmentPage } from "@/app/components/CandidateAssessmentPage";
import { getAssessmentSessionByShareToken } from "@/app/lib/assessmentSessions";

export default async function AssessmentPage(
  props: { params: Promise<{ shareToken: string }> }
) {
  const { shareToken } = await props.params;
  const session = await getAssessmentSessionByShareToken(shareToken);

  if (!session) notFound();

  return <CandidateAssessmentPage initialSession={session} />;
}
