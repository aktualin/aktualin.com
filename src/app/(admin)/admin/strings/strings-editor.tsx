"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveStringsAction, type StringsFormState } from "./actions";

export interface StringField {
  key: string;
  group: string;
  value: string;
  fallback: string;
  multiline: boolean;
}

const initialState: StringsFormState = { error: null, saved: false };

export function StringsEditor({ fields }: { fields: StringField[] }) {
  const [state, formAction, pending] = useActionState(saveStringsAction, initialState);

  const groups = fields.reduce<Record<string, StringField[]>>((acc, field) => {
    (acc[field.group] ??= []).push(field);
    return acc;
  }, {});

  return (
    <form action={formAction} className="space-y-8">
      <div className="sticky top-0 z-10 -mx-4 flex items-center gap-3 border-b border-line bg-surface-muted/95 px-4 py-3 backdrop-blur">
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan…" : "Simpan teks"}
        </Button>
        {state.saved && !pending && (
          <span role="status" className="text-sm font-medium text-ink-soft">
            Tersimpan. Perubahan langsung berlaku.
          </span>
        )}
        {state.error && (
          <span role="alert" className="text-sm font-medium text-brand">
            {state.error}
          </span>
        )}
      </div>

      {Object.entries(groups).map(([group, items]) => (
        <section key={group} className="space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-ink-muted">{group}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((field) => {
              const wide = field.multiline || field.value.length > 60;
              return (
                <div key={field.key} className={wide ? "space-y-1.5 md:col-span-2" : "space-y-1.5"}>
                  <Label htmlFor={field.key} className="font-mono text-xs">
                    {field.key}
                  </Label>
                  {field.multiline ? (
                    <Textarea id={field.key} name={field.key} defaultValue={field.value} rows={2} />
                  ) : (
                    <Input id={field.key} name={field.key} defaultValue={field.value} />
                  )}
                  <p className="text-xs text-ink-muted">
                    Bawaan: <span className="italic">{field.fallback}</span>
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </form>
  );
}
