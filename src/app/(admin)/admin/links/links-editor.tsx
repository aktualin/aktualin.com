"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SHARE_ICON_KEYS,
  SHARE_ICON_LABELS,
  ShareIcon,
  resolveShareIconKey,
} from "@/components/icons/social-icons";
import {
  saveLinksAction,
  type LinkGroupDraft,
  type LinkItemDraft,
  type LinksDraft,
  type LinksFormState,
} from "./actions";

const initialState: LinksFormState = { error: null, saved: false };

const PLACEMENTS: {
  key: keyof LinksDraft;
  title: string;
  description: string;
  heading: boolean;
}[] = [
  {
    key: "FOOTER",
    title: "Footer",
    description:
      "Kolom tautan di kaki situs. Pilih Halaman untuk mengarahkan tautan ke konten statis yang dibuat di menu Halaman, atau isi Tujuan secara manual.",
    heading: true,
  },
  {
    key: "SOCIAL",
    title: "Media sosial",
    description:
      "Ikon jejaring sosial di footer. Nama ikon memilih logo: facebook, x, instagram, youtube, whatsapp.",
    heading: false,
  },
  {
    key: "UTILITY",
    title: "Navigasi atas",
    description: "Tautan kecil di bilah atas, di samping tombol pencarian.",
    heading: false,
  },
  {
    key: "SHARE",
    title: "Bagikan artikel",
    description:
      "Baris tombol bagikan di bawah artikel. Gunakan {url} dan {title} pada tujuan; tulis copy untuk tombol salin tautan. Pilih ikon brand yang sesuai.",
    heading: false,
  },
];

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = list.slice();
  const [entry] = next.splice(from, 1);
  next.splice(to, 0, entry);
  return next;
}

function emptyItem(): LinkItemDraft {
  return { label: "", href: "", icon: "", isExternal: false, isActive: true };
}

function emptyGroup(): LinkGroupDraft {
  return { heading: "", isActive: true, items: [emptyItem()] };
}

export function LinksEditor({
  initial,
  pages,
}: {
  initial: LinksDraft;
  pages: { slug: string; title: string }[];
}) {
  const [draft, setDraft] = useState<LinksDraft>(initial);
  const [state, formAction, pending] = useActionState(saveLinksAction, initialState);

  function setPlacement(
    key: keyof LinksDraft,
    update: (groups: LinkGroupDraft[]) => LinkGroupDraft[],
  ) {
    setDraft((current) => ({ ...current, [key]: update(current[key]) }));
  }

  function patchGroup(key: keyof LinksDraft, index: number, patch: Partial<LinkGroupDraft>) {
    setPlacement(key, (groups) =>
      groups.map((group, i) => (i === index ? { ...group, ...patch } : group)),
    );
  }

  function patchItem(
    key: keyof LinksDraft,
    groupIndex: number,
    itemIndex: number,
    patch: Partial<LinkItemDraft>,
  ) {
    setPlacement(key, (groups) =>
      groups.map((group, i) =>
        i === groupIndex
          ? {
              ...group,
              items: group.items.map((item, j) =>
                j === itemIndex ? { ...item, ...patch } : item,
              ),
            }
          : group,
      ),
    );
  }

  return (
    <form action={formAction} className="space-y-10">
      <input type="hidden" name="payload" value={JSON.stringify(draft)} />

      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-b border-line bg-surface-muted/95 px-4 py-3 backdrop-blur">
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan…" : "Simpan tautan"}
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

      {PLACEMENTS.map((placement) => {
        const groups = draft[placement.key];

        return (
          <section key={placement.key} className="space-y-4">
            <header className="border-b border-line pb-3">
              <h2 className="text-lg font-bold tracking-tight">{placement.title}</h2>
              <p className="mt-1 max-w-3xl text-sm text-ink-muted">
                {placement.description}
              </p>
            </header>

            {groups.length === 0 && (
              <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-muted">
                Belum ada tautan. Bagian ini tidak akan tampil di situs.
              </p>
            )}

            <div className="space-y-4">
              {groups.map((group, groupIndex) => (
                <div
                  key={groupIndex}
                  className="rounded-xl border border-line bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    {placement.heading ? (
                      <div className="min-w-56 flex-1 space-y-1">
                        <Label htmlFor={`${placement.key}-heading-${groupIndex}`} className="text-xs">
                          Judul kolom
                        </Label>
                        <Input
                          id={`${placement.key}-heading-${groupIndex}`}
                          value={group.heading}
                          onChange={(event) =>
                            patchGroup(placement.key, groupIndex, {
                              heading: event.target.value,
                            })
                          }
                        />
                      </div>
                    ) : (
                      <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                        Grup {groupIndex + 1}
                      </p>
                    )}

                    <label className="flex items-center gap-1.5 text-sm">
                      <input
                        type="checkbox"
                        checked={group.isActive}
                        onChange={(event) =>
                          patchGroup(placement.key, groupIndex, {
                            isActive: event.target.checked,
                          })
                        }
                      />
                      Aktif
                    </label>

                    <div className="ml-auto flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label="Naikkan grup"
                        disabled={groupIndex === 0}
                        onClick={() =>
                          setPlacement(placement.key, (list) =>
                            move(list, groupIndex, groupIndex - 1),
                          )
                        }
                      >
                        ↑
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label="Turunkan grup"
                        disabled={groupIndex === groups.length - 1}
                        onClick={() =>
                          setPlacement(placement.key, (list) =>
                            move(list, groupIndex, groupIndex + 1),
                          )
                        }
                      >
                        ↓
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setPlacement(placement.key, (list) =>
                            list.filter((_, i) => i !== groupIndex),
                          )
                        }
                      >
                        Hapus grup
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    {group.items.map((item, itemIndex) => (
                      <div
                        key={itemIndex}
                        className="grid gap-2 rounded-lg border border-line bg-surface-muted/40 p-3 sm:grid-cols-[1fr_1.4fr_9rem_auto]"
                      >
                        <div className="space-y-1">
                          <Label
                            htmlFor={`${placement.key}-${groupIndex}-${itemIndex}-label`}
                            className="text-xs"
                          >
                            Label
                          </Label>
                          <Input
                            id={`${placement.key}-${groupIndex}-${itemIndex}-label`}
                            value={item.label}
                            onChange={(event) =>
                              patchItem(placement.key, groupIndex, itemIndex, {
                                label: event.target.value,
                              })
                            }
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor={`${placement.key}-${groupIndex}-${itemIndex}-href`}
                            className="text-xs"
                          >
                            Tujuan
                          </Label>
                          <Input
                            id={`${placement.key}-${groupIndex}-${itemIndex}-href`}
                            value={item.href}
                            onChange={(event) =>
                              patchItem(placement.key, groupIndex, itemIndex, {
                                href: event.target.value,
                              })
                            }
                            className="font-mono text-xs"
                          />
                        </div>

                        {placement.key === "FOOTER" && pages.length > 0 && (
                          <div className="space-y-1">
                            <Label
                              htmlFor={`${placement.key}-${groupIndex}-${itemIndex}-page`}
                              className="text-xs"
                            >
                              Halaman
                            </Label>
                            <select
                              id={`${placement.key}-${groupIndex}-${itemIndex}-page`}
                              value={
                                item.href.startsWith("/halaman/")
                                  ? item.href.slice("/halaman/".length)
                                  : ""
                              }
                              onChange={(event) => {
                                const slug = event.target.value;
                                patchItem(placement.key, groupIndex, itemIndex, {
                                  href: slug ? `/halaman/${slug}` : "",
                                  isExternal: false,
                                });
                              }}
                              className="h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-sm"
                            >
                              <option value="">— Tautan manual —</option>
                              {pages.map((page) => (
                                <option key={page.slug} value={page.slug}>
                                  {page.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="space-y-1">
                          <Label
                            htmlFor={`${placement.key}-${groupIndex}-${itemIndex}-icon`}
                            className="text-xs"
                          >
                            Ikon
                          </Label>
                          {placement.key === "SHARE" ? (
                            <div className="flex items-center gap-2">
                              <span
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink-soft"
                                aria-hidden
                              >
                                <ShareIcon name={item.icon} size={18} />
                              </span>
                              <select
                                id={`${placement.key}-${groupIndex}-${itemIndex}-icon`}
                                value={resolveShareIconKey(item.icon) ?? item.icon}
                                onChange={(event) =>
                                  patchItem(placement.key, groupIndex, itemIndex, {
                                    icon: event.target.value,
                                  })
                                }
                                className="h-9 w-full rounded-md border border-line-strong bg-surface px-2 text-sm"
                              >
                                <option value="">— Tanpa ikon —</option>
                                {SHARE_ICON_KEYS.map((key) => (
                                  <option key={key} value={key}>
                                    {SHARE_ICON_LABELS[key]}
                                  </option>
                                ))}
                                {item.icon && !resolveShareIconKey(item.icon) && (
                                  <option value={item.icon}>{item.icon} (lama)</option>
                                )}
                              </select>
                            </div>
                          ) : (
                            <Input
                              id={`${placement.key}-${groupIndex}-${itemIndex}-icon`}
                              value={item.icon}
                              onChange={(event) =>
                                patchItem(placement.key, groupIndex, itemIndex, {
                                  icon: event.target.value,
                                })
                              }
                              className="font-mono text-xs"
                            />
                          )}
                        </div>

                        <div className="flex flex-col justify-between gap-1 pt-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <label className="flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={item.isExternal}
                                onChange={(event) =>
                                  patchItem(placement.key, groupIndex, itemIndex, {
                                    isExternal: event.target.checked,
                                  })
                                }
                              />
                              Eksternal
                            </label>
                            <label className="flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={item.isActive}
                                onChange={(event) =>
                                  patchItem(placement.key, groupIndex, itemIndex, {
                                    isActive: event.target.checked,
                                  })
                                }
                              />
                              Aktif
                            </label>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              aria-label="Naikkan tautan"
                              disabled={itemIndex === 0}
                              onClick={() =>
                                patchGroup(placement.key, groupIndex, {
                                  items: move(group.items, itemIndex, itemIndex - 1),
                                })
                              }
                            >
                              ↑
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              aria-label="Turunkan tautan"
                              disabled={itemIndex === group.items.length - 1}
                              onClick={() =>
                                patchGroup(placement.key, groupIndex, {
                                  items: move(group.items, itemIndex, itemIndex + 1),
                                })
                              }
                            >
                              ↓
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                patchGroup(placement.key, groupIndex, {
                                  items: group.items.filter((_, i) => i !== itemIndex),
                                })
                              }
                            >
                              Hapus
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}

                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        patchGroup(placement.key, groupIndex, {
                          items: [...group.items, emptyItem()],
                        })
                      }
                    >
                      + Tautan
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setPlacement(placement.key, (list) => [...list, emptyGroup()])
              }
            >
              + Kolom baru
            </Button>
          </section>
        );
      })}
    </form>
  );
}
