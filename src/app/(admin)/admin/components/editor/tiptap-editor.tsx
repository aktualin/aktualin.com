"use client";

import { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from "@tiptap/react";
import { BubbleMenu, FloatingMenu } from "@tiptap/react/menus";
import { Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import CharacterCount from "@tiptap/extension-character-count";
import Placeholder from "@tiptap/extension-placeholder";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
  Table as TableIcon,
  Image as ImageIcon,
  Code2,
  SquareCode,
  Minus,
  Link as LinkIcon,
  Unlink,
  ExternalLink,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MediaPickerModal, type MediaAssetOption } from "../media/media-picker";
import { SandboxEmbed, encodeEmbedCode } from "@/app/components/sandbox-embed";
import { EmbedDialog, type EmbedPayload } from "./embed-dialog";

const Embed = Node.create({
  name: "embed",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      provider: { default: "custom" },
      url: { default: "" },
      title: { default: "" },
      width: { default: "100%" },
      height: { default: "315" },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-embed-provider]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", { "data-embed-provider": HTMLAttributes.provider, "data-embed-url": HTMLAttributes.url, "data-embed-title": HTMLAttributes.title, "data-embed-width": HTMLAttributes.width, "data-embed-height": HTMLAttributes.height }];
  },
});

const SandboxEmbedNode = Node.create({
  name: "sandboxEmbed",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      lang: { default: "html" },
      code: { default: "" },
      height: { default: "360" },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-sandbox-embed]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      {
        "data-sandbox-embed": HTMLAttributes.lang,
        "data-sandbox-code": HTMLAttributes.code,
        "data-sandbox-height": HTMLAttributes.height,
      },
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(SandboxEmbedNodeView);
  },
});

function SandboxEmbedNodeView({ node }: ReactNodeViewProps) {
  const lang =
    node.attrs.lang === "js" || node.attrs.lang === "css" ? node.attrs.lang : "html";
  const code = typeof node.attrs.code === "string" ? node.attrs.code : "";
  const height = Number(node.attrs.height) || 360;
  let encoded = "";
  try {
    encoded = encodeEmbedCode(code);
  } catch {
    encoded = "";
  }

  return (
    <NodeViewWrapper className="my-3 overflow-hidden rounded-lg border border-line">
      <div contentEditable={false}>
        <div className="flex items-center justify-between bg-surface-muted px-3 py-1.5 text-xs font-semibold text-ink-muted">
          <span>Embed {lang.toUpperCase()}</span>
          <span>{height}px</span>
        </div>
        {encoded ? (
          <div className="[&>div]:my-0 [&>div]:rounded-none [&>div]:border-0">
            <SandboxEmbed
              code={encoded}
              lang={lang}
              height={Math.min(height, 320)}
              title="Pratinjau embed"
            />
          </div>
        ) : (
          <p className="px-3 py-4 text-sm text-brand">Kode embed kosong.</p>
        )}
      </div>
    </NodeViewWrapper>
  );
}

const ToolbarButton = ({
  active,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <Button
    type="button"
    size="sm"
    variant={active ? "secondary" : "ghost"}
    className="h-8 w-8 p-0"
    title={label}
    aria-label={label}
    onClick={onClick}
  >
    {children}
  </Button>
);

export function TiptapEditor({
  initialJson,
  initialHtml,
  initialText,
  onChange,
  media,
}: {
  initialJson?: unknown;
  initialHtml?: string;
  initialText?: string;
  onChange: (value: { json: unknown; html: string; text: string }) => void;
  media: { id: string; handle: string; label: string; url?: string }[];
}) {
  const [embedUrl, setEmbedUrl] = useState("");
  const [embedOpen, setEmbedOpen] = useState(false);
  const [sandboxEmbedOpen, setSandboxEmbedOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: false, underline: false }),
      Underline,
      Highlight,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TextStyle,
      Color,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" },
      }),
      Image.configure({ allowBase64: false, inline: false }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      CharacterCount,
      Placeholder.configure({ placeholder: "Mulai menulis laporan…" }),
      Embed,
      SandboxEmbedNode,
    ],
    content: initialJson && typeof initialJson === "object" ? initialJson : "",
    editorProps: {
      attributes: {
        class: "article-prose min-h-[32rem] px-8 py-8 outline-none text-[1.05rem] leading-8",
      },
      handleDrop: (view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (!files.length) return false;
        event.preventDefault();
        return true;
      },
    },
    onUpdate: ({ editor: current }) => {
      onChange({
        json: current.getJSON(),
        html: current.getHTML(),
        text: current.getText(),
      });
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (initialJson && typeof initialJson === "object") return;
    if (!initialHtml && initialText) {
      editor.commands.setContent({
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: initialText }] }],
      });
    }
  }, [editor, initialHtml, initialJson, initialText]);

  if (!editor) return null;

  function insertLink() {
    const previous = editor?.getAttributes("link").href as string | undefined;
    const url = window.prompt("Alamat tautan", previous ?? "https://");
    if (url === null) return;
    if (!url) {
      editor?.chain().focus().unsetLink().run();
      return;
    }
    editor?.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }

  function insertEmbed() {
    if (!editor) return;
    const value = embedUrl.trim();
    if (!value) return;
    let provider = "custom";
    try {
      const url = new URL(value);
      const host = url.hostname.replace(/^www\./, "");
      if (host.includes("youtu")) provider = "youtube";
      else if (host === "twitter.com" || host === "x.com") provider = "x";
      else if (host === "instagram.com") provider = "instagram";
      else if (host === "tiktok.com") provider = "tiktok";
      else if (host === "open.spotify.com") provider = "spotify";
      else if (host.includes("google.") && url.pathname.startsWith("/maps")) provider = "google-maps";
    } catch {
      setEmbedUrl("");
      return;
    }
    editor.chain().focus().insertContent({ type: "embed", attrs: { provider, url: value, title: "", width: "100%", height: "315" } }).run();
    setEmbedUrl("");
    setEmbedOpen(false);
  }

  function insertSandboxEmbed(payload: EmbedPayload) {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent({
        type: "sandboxEmbed",
        attrs: { lang: payload.lang, code: payload.code, height: String(payload.height) },
      })
      .run();
  }

  function insertSelectedMedia() {
    if (!editor) return;
    setMediaPickerOpen(true);
  }

  function insertPickedMedia(assets: MediaAssetOption[]) {
    if (!editor) return;
    let chain = editor.chain().focus();
    for (const asset of assets) {
      if (!asset.url) continue;
      if (asset.kind === "IMAGE") {
        chain = chain.setImage({ src: asset.url, alt: asset.alt || asset.handle });
      } else {
        chain = chain.insertContent({
          type: "embed",
          attrs: { provider: "video", url: asset.url, title: asset.alt || asset.handle, width: "100%", height: "315" },
        });
      }
    }
    chain.run();
  }

  return (
    <div className={fullscreen ? "fixed inset-0 z-50 overflow-auto bg-surface p-4" : "overflow-hidden rounded-xl border border-line bg-surface"}>
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-1 border-b border-line bg-surface px-3 py-2">
        <ToolbarButton label="Kembali" onClick={() => editor.chain().focus().undo().run()}><Undo2 className="size-4" /></ToolbarButton>
        <ToolbarButton label="Maju" onClick={() => editor.chain().focus().redo().run()}><Redo2 className="size-4" /></ToolbarButton>
        <span className="mx-1 h-5 w-px bg-line" />
        <ToolbarButton label="Tebal" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold className="size-4" /></ToolbarButton>
        <ToolbarButton label="Miring" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic className="size-4" /></ToolbarButton>
        <ToolbarButton label="Garis bawah" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><UnderlineIcon className="size-4" /></ToolbarButton>
        <ToolbarButton label="Coret" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough className="size-4" /></ToolbarButton>
        <ToolbarButton label="Sorot" active={editor.isActive("highlight")} onClick={() => editor.chain().focus().toggleHighlight().run()}><Highlighter className="size-4" /></ToolbarButton>
        <ToolbarButton label="Kode" active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleCode().run()}><Code2 className="size-4" /></ToolbarButton>
        <span className="mx-1 h-5 w-px bg-line" />
        <ToolbarButton label="Subjudul 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><span className="text-xs font-bold">H2</span></ToolbarButton>
        <ToolbarButton label="Subjudul 3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><span className="text-xs font-bold">H3</span></ToolbarButton>
        <ToolbarButton label="Daftar bullet" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List className="size-4" /></ToolbarButton>
        <ToolbarButton label="Daftar bernomor" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered className="size-4" /></ToolbarButton>
        <ToolbarButton label="Kutipan" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote className="size-4" /></ToolbarButton>
        <ToolbarButton label="Garis pemisah" onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus className="size-4" /></ToolbarButton>
        <span className="mx-1 h-5 w-px bg-line" />
        <ToolbarButton label="Rata kiri" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}><AlignLeft className="size-4" /></ToolbarButton>
        <ToolbarButton label="Rata tengah" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}><AlignCenter className="size-4" /></ToolbarButton>
        <ToolbarButton label="Rata kanan" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}><AlignRight className="size-4" /></ToolbarButton>
        <ToolbarButton label="Tambah tautan" active={editor.isActive("link")} onClick={insertLink}><LinkIcon className="size-4" /></ToolbarButton>
        <ToolbarButton label="Hapus tautan" onClick={() => editor.chain().focus().unsetLink().run()}><Unlink className="size-4" /></ToolbarButton>
        <ToolbarButton label="Sisipkan tabel" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon className="size-4" /></ToolbarButton>
        <ToolbarButton label="Sisipkan media" onClick={insertSelectedMedia}><ImageIcon className="size-4" /></ToolbarButton>
        <ToolbarButton label="Sisipkan embed" onClick={() => setEmbedOpen((open) => !open)}><ExternalLink className="size-4" /></ToolbarButton>
        <ToolbarButton label="Sisipkan embed HTML/JS/CSS" onClick={() => setSandboxEmbedOpen(true)}><SquareCode className="size-4" /></ToolbarButton>
        <ToolbarButton label={fullscreen ? "Keluar layar penuh" : "Layar penuh"} onClick={() => setFullscreen((value) => !value)}>
          {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </ToolbarButton>
        <span className="ml-auto text-xs text-ink-muted">
          {editor.storage.characterCount.words()} kata · {editor.storage.characterCount.characters()} karakter
        </span>
      </div>

      {embedOpen && (
        <div className="flex items-end gap-3 border-b border-line bg-surface-muted px-4 py-3">
          <div className="flex-1 space-y-1">
            <Label htmlFor="embed-url">URL atau tautan embed</Label>
            <Input id="embed-url" value={embedUrl} onChange={(event) => setEmbedUrl(event.target.value)} placeholder="https://youtube.com/watch?v=…" />
          </div>
          <Button type="button" size="sm" onClick={insertEmbed}>Sisipkan</Button>
        </div>
      )}

      <EmbedDialog
        open={sandboxEmbedOpen}
        onClose={() => setSandboxEmbedOpen(false)}
        onInsert={insertSandboxEmbed}
      />

      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        multiple
        kind="VIDEO"
        onSelect={insertPickedMedia}
      />

      <BubbleMenu editor={editor}>
        <div className="flex rounded-md border border-line bg-surface p-1 shadow-md">
          <ToolbarButton label="Tebal" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold className="size-4" /></ToolbarButton>
          <ToolbarButton label="Miring" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic className="size-4" /></ToolbarButton>
          <ToolbarButton label="Tambah tautan" onClick={insertLink}><LinkIcon className="size-4" /></ToolbarButton>
        </div>
      </BubbleMenu>
      <FloatingMenu editor={editor}>
        <div className="flex rounded-md border border-line bg-surface p-1 shadow-md">
          <ToolbarButton label="Subjudul 2" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><span className="text-xs font-bold">H2</span></ToolbarButton>
          <ToolbarButton label="Daftar" onClick={() => editor.chain().focus().toggleBulletList().run()}><List className="size-4" /></ToolbarButton>
          <ToolbarButton label="Kutipan" onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote className="size-4" /></ToolbarButton>
        </div>
      </FloatingMenu>

      <EditorContent editor={editor} />
    </div>
  );
}
