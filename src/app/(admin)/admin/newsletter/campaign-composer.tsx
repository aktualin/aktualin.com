"use client";

import { useActionState, useRef, useState } from "react";
import { Loader2, Send, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { TiptapEditor } from "@/app/(admin)/admin/components/editor/tiptap-editor";
import { cn } from "@/lib/utils";
import {
  sendCampaignAction,
  type CampaignFormState,
} from "./actions";

const initialState: CampaignFormState = { status: "idle", message: "" };

export function CampaignComposer({
  adminEmail,
  activeCount,
}: {
  adminEmail: string;
  activeCount: number;
}) {
  const [state, formAction, pending] = useActionState(
    sendCampaignAction,
    initialState,
  );
  const [subject, setSubject] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [content, setContent] = useState<{ json: unknown; html: string; text: string }>({
    json: null,
    html: "",
    text: "",
  });

  const formRef = useRef<HTMLFormElement>(null);
  const allButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <form ref={formRef} action={formAction} className="space-y-5">
      <input type="hidden" name="contentHtml" value={content.html} />
      <input type="hidden" name="contentText" value={content.text} />
      <input
        type="hidden"
        name="contentJson"
        value={content.json ? JSON.stringify(content.json) : ""}
      />

      <div className="grid gap-4 rounded-xl border border-line bg-surface p-5">
        <div className="space-y-1.5">
          <Label htmlFor="campaign-subject">Subjek</Label>
          <Input
            id="campaign-subject"
            name="subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            maxLength={200}
            placeholder="Ringkasan berita pagi ini"
          />
          <p className="text-xs text-ink-muted">
            Tampil sebagai judul email. Maksimal 200 karakter.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="campaign-preview">Teks pratinjau</Label>
          <Textarea
            id="campaign-preview"
            name="previewText"
            value={previewText}
            onChange={(event) => setPreviewText(event.target.value)}
            maxLength={300}
            rows={2}
            placeholder="Kalimat pembuka yang muncul di kotak masuk."
          />
          <p className="text-xs text-ink-muted">
            Opsional. Muncul setelah subjek di sebagian aplikasi email.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Isi pesan</Label>
        <TiptapEditor
          initialText={content.text}
          media={[]}
          onChange={(value) => setContent(value)}
        />
      </div>

      <div className="sticky bottom-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface/95 p-3 shadow-sm backdrop-blur">
        <Button
          type="submit"
          name="mode"
          value="test"
          variant="outline"
          disabled={pending}
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <UserRound className="size-4" />
          )}
          Kirim tes ke saya
        </Button>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" disabled={pending || activeCount === 0}>
              <Send className="size-4" />
              Kirim ke semua
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Kirim kampanye ke semua pelanggan?</AlertDialogTitle>
              <AlertDialogDescription>
                Email akan dikirim ke {activeCount} pelanggan aktif sekarang.
                Tindakan ini tidak bisa dibatalkan. Disarankan mengirim tes ke{" "}
                {adminEmail} terlebih dahulu.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel type="button">Batal</AlertDialogCancel>
              <AlertDialogAction
                onClick={(event) => {
                  event.preventDefault();
                  formRef.current?.requestSubmit(allButtonRef.current);
                }}
              >
                Ya, kirim sekarang
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Kept out of the tab order: the dialog submits through this node so
            the browser includes name="mode" value="all". */}
        <button
          ref={allButtonRef}
          type="submit"
          name="mode"
          value="all"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
        />

        <span className="ml-auto text-xs text-ink-muted">
          {activeCount} pelanggan aktif · tes dikirim ke {adminEmail}
        </span>
      </div>

      {state.message && (
        <p
          role="status"
          aria-live="polite"
          className={cn(
            "rounded-lg border px-4 py-3 text-sm font-medium",
            state.status === "success" &&
              "border-emerald-200 bg-emerald-50 text-emerald-800",
            state.status === "error" && "border-red-200 bg-red-50 text-red-700",
          )}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
