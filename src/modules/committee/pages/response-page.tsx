"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Form, FormActions, Select, Stack, Textarea } from "@credigit/web-ui";
import { AuthShell } from "@/modules/auth/auth-shell";
import { findMemberByToken, markOpened, respondByToken } from "../actions";
import { useCommitteeStore, type CircResponse } from "../store";

const choices: CircResponse[] = ["Approve", "Approve with conditions", "Decline"];

/** Circulation response for one committee member. No platform account: the one-member token is the credential (demo). */
export function ResponsePage() {
  const token = useSearchParams().get("token") ?? "";
  const circulations = useCommitteeStore((s) => s.circulations);
  const [response, setResponse] = useState<CircResponse>("Approve");
  const [comment, setComment] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const found = token ? findMemberByToken(token) : undefined;
  useEffect(() => {
    if (token) markOpened(token);
  }, [token, circulations.length]);
  const live = circulations.flatMap((c) => c.members.map((m) => ({ c, m }))).find((x) => x.m.token === token);

  return (
    <AuthShell>
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Committee approval by circulation</CardTitle>
          <CardDescription>{live ? `${live.c.committee} · ${live.c.subject}` : "Response link"}</CardDescription>
        </CardHeader>
        <CardContent>
          {!found || !live ? (
            <Alert tone="danger" title="Link not valid">This response link is not valid or has expired.</Alert>
          ) : live.m.respondedAt ? (
            <Alert tone="success" title="Response recorded">You answered: {live.m.response}. Thank you, {live.m.name}.</Alert>
          ) : live.c.status === "Closed" ? (
            <Alert tone="info" title="Closed">This circulation is closed.</Alert>
          ) : (
            <Form onSubmit={(e) => { e.preventDefault(); const r = respondByToken(token, response, comment); setResult({ ok: r.ok, text: r.ok ? r.message : r.reason }); }}>
              <Stack gap="medium">
                {result && !result.ok ? <Alert tone="danger" title="Not recorded">{result.text}</Alert> : null}
                <Field label={`Your response, ${live.m.name}`} required>
                  <Select id="member-response" value={response} options={choices.map((c) => ({ value: c, label: c }))} onChange={(e) => setResponse(e.target.value as CircResponse)} />
                </Field>
                <Field label="Comment"><Textarea rows={4} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
                <FormActions><Button type="submit">Submit response</Button></FormActions>
              </Stack>
            </Form>
          )}
        </CardContent>
      </Card>
    </AuthShell>
  );
}
