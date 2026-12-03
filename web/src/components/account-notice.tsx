import { Card } from "@/components/ui/card";

const STUDENT_MESSAGES: Record<string, string> = {
  awaiting_consent:
    "A parent needs to approve your account before you can start. Ask them to open the approval link we sent.",
  paused: "Your account is paused because a parent withdrew approval. Ask them to approve it again to continue.",
};

/** Shown on home instead of courses when the account can't learn yet (D10) or isn't a student account. */
export function AccountNotice({ studentStatus }: { studentStatus: string | null }) {
  const message =
    studentStatus === null
      ? "Your dashboard for this account type is coming in a later step."
      : (STUDENT_MESSAGES[studentStatus] ?? "Your account can't start lessons right now. Please contact support.");
  return (
    <Card>
      <p className="text-fg-soft">{message}</p>
    </Card>
  );
}
