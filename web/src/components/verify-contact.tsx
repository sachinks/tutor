"use client";

import { useState } from "react";

import { VerifyCodeForm } from "@/components/parent-forms";
import { Card } from "@/components/ui/card";
import { errorText } from "@/core/errors";
import { useSendCode, useVerifyCode } from "@/core/signup";

/**
 * A student proves the mobile or email they signed up with (FR-ACC-4). The code goes out at sign-up;
 * once it's verified, `me` updates and the home page stops showing this card.
 */
export function VerifyContact({ destination }: { destination: string }) {
  const sendCode = useSendCode();
  const verify = useVerifyCode();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function attempt(action: () => Promise<unknown>) {
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <Card className="space-y-4 p-6">
      <h2 className="font-heading text-xl font-semibold">Confirm your {destination.includes("@") ? "email" : "mobile"}</h2>
      <VerifyCodeForm
        destination={destination}
        serverError={error}
        notice={notice}
        resending={sendCode.isPending}
        onResend={() =>
          void attempt(async () => {
            await sendCode.mutateAsync(destination);
            setNotice("A new code is on its way.");
          })
        }
        onVerify={(code) => attempt(() => verify.mutateAsync({ destination, code }))}
      />
    </Card>
  );
}
