"use client";
import { options } from "@/lib/form-options";
import { inputDate } from "@/lib/format";
import { INTERACTION_TYPES } from "@/lib/labels";
import { interactionSchema } from "@/lib/validation";
import { addInteraction } from "@/server/actions/workspace";
import { AreaField, SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";

export function InteractionForm({ org, clientId }: { org: string; clientId: string }) {
  const state = useServerForm({ schema: interactionSchema, defaults: { clientId, type: "NOTE", subject: "", body: "", occurredAt: inputDate(new Date()) }, action: (v) => addInteraction(org, v), success: "Logged", onDone: (_, f) => f.reset() });
  return (
    <ServerForm state={state} className="border-b p-5">
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr_10rem]">
        <SelectField name="type" label="Type" options={options(INTERACTION_TYPES)} /><TextField name="subject" label="Subject" placeholder="Optional" /><TextField name="occurredAt" label="Date" type="date" />
      </div>
      <AreaField name="body" label="What was said or agreed" rows={3} />
      <Submit size="sm">Log it</Submit>
    </ServerForm>
  );
}
