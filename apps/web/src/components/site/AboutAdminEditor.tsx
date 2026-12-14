'use client';

import React, { useState } from 'react';
import { GripVertical, Plus, Trash2 } from 'lucide-react';
import {
  ABOUT_STORY_DEFAULTS,
  DEFAULT_ABOUT_STATS,
  DEFAULT_OWNER_PROFILE,
  DEFAULT_SAMPLE_TRAINERS,
  DEFAULT_VALUE_PILLARS,
  DEFAULT_WHY_CHOOSE_US,
  SILHOUETTE_DATA_URL,
} from '@/lib/about-defaults';
import type { AboutTrainerProfile } from '@/lib/website-types';
import { PhotoUploadCropper } from '@/components/site/PhotoUploadCropper';

interface AboutAdminEditorProps {
  draft: any;
  gymName: string;
  disabled?: boolean;
  updateDraft: (updater: (prev: any) => any) => void;
}

type AdminSectionTab = 'story' | 'owner' | 'trainers' | 'stats' | 'testimonials';

export function AboutAdminEditor({
  draft,
  gymName,
  disabled = false,
  updateDraft,
}: AboutAdminEditorProps) {
  const [tab, setTab] = useState<AdminSectionTab>('story');
  const [expandedTrainerId, setExpandedTrainerId] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const about = draft?.about || {};
  const owner = { ...DEFAULT_OWNER_PROFILE, ...(about.owner || {}) };
  const teamProfiles: AboutTrainerProfile[] =
    Array.isArray(about.teamProfiles) && about.teamProfiles.length > 0
      ? about.teamProfiles
      : DEFAULT_SAMPLE_TRAINERS;
  const stats =
    Array.isArray(about.stats) && about.stats.length >= 4
      ? about.stats
      : DEFAULT_ABOUT_STATS.map((d, i) => about.stats?.[i] || d);
  const values =
    Array.isArray(about.values) && about.values.length >= 3
      ? about.values
      : DEFAULT_VALUE_PILLARS;
  const whyCards =
    Array.isArray(about.whyChooseUs) && about.whyChooseUs.length > 0
      ? about.whyChooseUs
      : DEFAULT_WHY_CHOOSE_US;
  const paragraphs: string[] =
    Array.isArray(about.paragraphs) && about.paragraphs.length > 0
      ? about.paragraphs
      : about.text
        ? [about.text]
        : ABOUT_STORY_DEFAULTS.paragraphs(gymName);
  const testimonials: any[] = Array.isArray(draft?.testimonials) ? draft.testimonials : [];

  const patchAbout = (patch: Record<string, unknown>) =>
    updateDraft((d) => ({
      ...d,
      about: {
        ...(d.about || {}),
        ...patch,
      },
    }));

  const patchOwner = (patch: Record<string, unknown>) =>
    patchAbout({
      owner: {
        ...owner,
        ...patch,
      },
    });

  const handleTrainerReorder = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= teamProfiles.length) return;
    const next = [...teamProfiles];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    patchAbout({
      teamProfiles: next.map((item, idx) => ({ ...item, order: idx })),
    });
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap gap-1.5 border-b border-[#CDB4DB]/10 pb-2.5">
        {(
          [
            ['story', 'Story & Photo'],
            ['owner', 'Owner / Founder'],
            ['trainers', 'Trainers (Drag & Drop)'],
            ['stats', 'Stats & Pillars'],
            ['testimonials', 'Transformations'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
              tab === k
                ? 'bg-[#a64dff] text-white'
                : 'border border-[#CDB4DB]/15 bg-[#0A1020] text-[#CDB4DB] hover:border-[#a64dff]/50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 1. STORY & GYM PHOTO */}
      {tab === 'story' && (
        <div className="space-y-3">
          <PhotoUploadCropper
            label="Our Story / Gym Floor Photo"
            value={about.image || ''}
            altValue={about.imageAlt || ''}
            aspectRatio={16 / 10}
            aspectLabel="16:10"
            disabled={disabled}
            onChange={(url) => patchAbout({ image: url })}
            onAltChange={(imageAlt) => patchAbout({ imageAlt })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="space-y-1 block">
              <span className="text-[11px] text-[#8996AD]">Established Badge Text</span>
              <input
                type="text"
                disabled={disabled}
                value={
                  about.establishedBadge ??
                  `Established ${about.establishedYear || ABOUT_STORY_DEFAULTS.establishedYear}`
                }
                onChange={(e) => patchAbout({ establishedBadge: e.target.value })}
                placeholder="e.g. Established 2016"
                className="w-full rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] text-[#8996AD]">Story Label (Eyebrow)</span>
              <input
                type="text"
                disabled={disabled}
                value={about.storyEyebrow ?? 'Our Story'}
                onChange={(e) => patchAbout({ storyEyebrow: e.target.value })}
                placeholder="Our Story"
                className="w-full rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
              />
            </label>
          </div>
          <label className="space-y-1 block">
            <span className="text-[11px] text-[#8996AD]">Story Main Heading</span>
            <input
              type="text"
              disabled={disabled}
              value={about.storyHeading ?? `${gymName} — Built For Real Progress`}
              onChange={(e) => patchAbout({ storyHeading: e.target.value })}
              placeholder={`${gymName} — Built For Real Progress`}
              className="w-full rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="space-y-1 block">
              <span className="text-[11px] text-[#8996AD]">Mission Heading</span>
              <input
                type="text"
                disabled={disabled}
                value={about.missionLabel ?? 'Our Mission'}
                onChange={(e) => patchAbout({ missionLabel: e.target.value })}
                placeholder="Our Mission"
                className="w-full rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
              />
            </label>
            <label className="space-y-1 sm:col-span-2 block">
              <span className="text-[11px] text-[#8996AD]">Mission Statement</span>
              <input
                type="text"
                disabled={disabled}
                value={about.mission ?? ABOUT_STORY_DEFAULTS.mission}
                onChange={(e) => patchAbout({ mission: e.target.value })}
                placeholder="To build lifelong strength..."
                className="w-full rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
              />
            </label>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#CDB4DB]">Story Paragraphs</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => patchAbout({ paragraphs: [...paragraphs, ''] })}
                className="text-[#D1F568] hover:underline"
              >
                + Add Paragraph
              </button>
            </div>
            {paragraphs.map((p, idx) => (
              <div key={idx} className="flex gap-2 items-start">
                <textarea
                  rows={2}
                  disabled={disabled}
                  value={p}
                  onChange={(e) => {
                    const next = paragraphs.map((x, i) => (i === idx ? e.target.value : x));
                    patchAbout({ paragraphs: next, text: next.join('\n\n') });
                  }}
                  className="flex-1 rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-2 text-[#CDB4DB]"
                />
                {paragraphs.length > 1 && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      const next = paragraphs.filter((_, i) => i !== idx);
                      patchAbout({ paragraphs: next, text: next.join('\n\n') });
                    }}
                    className="p-1.5 text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. OWNER / FOUNDER */}
      {tab === 'owner' && (
        <div className="space-y-3">
          <PhotoUploadCropper
            label="Owner / Founder Portrait"
            value={owner.photo || ''}
            altValue={owner.photoAlt || ''}
            aspectRatio={4 / 5}
            aspectLabel="4:5 Portrait"
            disabled={disabled}
            fallbackPreview={SILHOUETTE_DATA_URL}
            onChange={(photo) => patchOwner({ photo })}
            onAltChange={(photoAlt) => patchOwner({ photoAlt })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              disabled={disabled}
              value={owner.name}
              onChange={(e) => patchOwner({ name: e.target.value })}
              placeholder="Founder Name"
              className="rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
            />
            <input
              type="text"
              disabled={disabled}
              value={owner.title}
              onChange={(e) => patchOwner({ title: e.target.value })}
              placeholder="Title (Founder & Head Coach)"
              className="rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
            />
            <input
              type="number"
              min={0}
              max={60}
              disabled={disabled}
              value={owner.experienceYears}
              onChange={(e) => patchOwner({ experienceYears: Number(e.target.value) || 0 })}
              placeholder="Years Experience"
              className="rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
            />
          </div>
          <textarea
            rows={3}
            disabled={disabled}
            value={owner.bio}
            onChange={(e) => patchOwner({ bio: e.target.value })}
            placeholder="Short bio (3-5 lines)"
            className="w-full rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-2 text-[#CDB4DB]"
          />
          <input
            type="text"
            disabled={disabled}
            value={owner.quote}
            onChange={(e) => patchOwner({ quote: e.target.value })}
            placeholder="Personal coaching quote"
            className="w-full rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
          />
          <input
            type="text"
            disabled={disabled}
            value={(owner.achievements || []).join(', ')}
            onChange={(e) =>
              patchOwner({
                achievements: e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
            placeholder="Achievements & certifications (comma separated)"
            className="w-full rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="url"
              disabled={disabled}
              value={owner.instagram || ''}
              onChange={(e) => patchOwner({ instagram: e.target.value })}
              placeholder="Instagram URL"
              className="rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
            />
            <input
              type="url"
              disabled={disabled}
              value={owner.youtube || ''}
              onChange={(e) => patchOwner({ youtube: e.target.value })}
              placeholder="YouTube URL"
              className="rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
            />
            <input
              type="text"
              disabled={disabled}
              value={owner.whatsapp || ''}
              onChange={(e) => patchOwner({ whatsapp: e.target.value })}
              placeholder="WhatsApp number"
              className="rounded-lg border border-[#CDB4DB]/10 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
            />
          </div>
        </div>
      )}

      {/* 3. TRAINERS (ADD, EDIT, DELETE, DRAG & DROP REORDER + 4:5 PHOTO CROP) */}
      {tab === 'trainers' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[#8996AD]">Drag cards to reorder coaches on the About page</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                const newId = `trn_${Date.now()}`;
                const next: AboutTrainerProfile = {
                  id: newId,
                  name: 'New Coach',
                  role: 'Strength Coach',
                  experienceYears: 4,
                  specialities: ['Strength', 'Conditioning'],
                  certifications: ['Certified Coach'],
                  bio: 'Focused on proper lifting mechanics, steady progression, and personalized coaching.',
                  photo: '',
                  photoAlt: 'Gym coach portrait',
                  instagram: '',
                  whatsapp: '',
                  order: teamProfiles.length,
                };
                patchAbout({ teamProfiles: [...teamProfiles, next] });
                setExpandedTrainerId(newId);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#D1F568] px-3 py-1.5 font-semibold text-[#0A1020]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Trainer</span>
            </button>
          </div>

          <div className="space-y-2">
            {teamProfiles.map((tr, idx) => {
              const isOpen = expandedTrainerId === tr.id;
              return (
                <div
                  key={tr.id}
                  draggable={!disabled}
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIdx !== null) handleTrainerReorder(dragIdx, idx);
                    setDragIdx(null);
                  }}
                  className="rounded-xl border border-[#CDB4DB]/12 bg-[#0A1020] p-3 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[#8996AD]" />
                      <img
                        src={tr.photo || SILHOUETTE_DATA_URL}
                        alt={tr.photoAlt || tr.name}
                        className="h-10 w-8 rounded object-cover border border-white/10 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#CDB4DB] truncate">{tr.name}</p>
                        <p className="text-[10px] text-[#a64dff] truncate">
                          {tr.role} · {tr.experienceYears} yrs
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleTrainerReorder(idx, idx - 1)}
                        disabled={idx === 0 || disabled}
                        className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTrainerReorder(idx, idx + 1)}
                        disabled={idx === teamProfiles.length - 1 || disabled}
                        className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedTrainerId(isOpen ? null : tr.id)}
                        className="rounded border border-[#a64dff]/40 px-2 py-1 text-[10px] text-[#CDB4DB]"
                      >
                        {isOpen ? 'Close' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          patchAbout({
                            teamProfiles: teamProfiles.filter((x) => x.id !== tr.id),
                          })
                        }
                        className="p-1 text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="space-y-2.5 border-t border-white/10 pt-3">
                      <PhotoUploadCropper
                        label="Trainer Portrait"
                        value={tr.photo || ''}
                        altValue={tr.photoAlt || ''}
                        aspectRatio={4 / 5}
                        aspectLabel="4:5 Portrait"
                        disabled={disabled}
                        fallbackPreview={SILHOUETTE_DATA_URL}
                        onChange={(photo) =>
                          patchAbout({
                            teamProfiles: teamProfiles.map((x) => (x.id === tr.id ? { ...x, photo } : x)),
                          })
                        }
                        onAltChange={(photoAlt) =>
                          patchAbout({
                            teamProfiles: teamProfiles.map((x) => (x.id === tr.id ? { ...x, photoAlt } : x)),
                          })
                        }
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={tr.name}
                          onChange={(e) =>
                            patchAbout({
                              teamProfiles: teamProfiles.map((x) =>
                                x.id === tr.id ? { ...x, name: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Name"
                          className="rounded border border-white/10 bg-[#151F35] px-2 py-1.5 text-[#CDB4DB]"
                        />
                        <input
                          type="text"
                          value={tr.role}
                          onChange={(e) =>
                            patchAbout({
                              teamProfiles: teamProfiles.map((x) =>
                                x.id === tr.id ? { ...x, role: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Role (e.g. Strength Coach)"
                          className="rounded border border-white/10 bg-[#151F35] px-2 py-1.5 text-[#CDB4DB]"
                        />
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={tr.experienceYears}
                          onChange={(e) =>
                            patchAbout({
                              teamProfiles: teamProfiles.map((x) =>
                                x.id === tr.id ? { ...x, experienceYears: Number(e.target.value) || 0 } : x
                              ),
                            })
                          }
                          placeholder="Years Exp"
                          className="rounded border border-white/10 bg-[#151F35] px-2 py-1.5 text-[#CDB4DB]"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={tr.bio}
                        onChange={(e) =>
                          patchAbout({
                            teamProfiles: teamProfiles.map((x) =>
                              x.id === tr.id ? { ...x, bio: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Short coach bio"
                        className="w-full rounded border border-white/10 bg-[#151F35] px-2 py-1.5 text-[#CDB4DB]"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={tr.specialities.join(', ')}
                          onChange={(e) =>
                            patchAbout({
                              teamProfiles: teamProfiles.map((x) =>
                                x.id === tr.id
                                  ? {
                                      ...x,
                                      specialities: e.target.value
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    }
                                  : x
                              ),
                            })
                          }
                          placeholder="Speciality tags (comma separated)"
                          className="rounded border border-white/10 bg-[#151F35] px-2 py-1.5 text-[#CDB4DB]"
                        />
                        <input
                          type="text"
                          value={tr.certifications.join(', ')}
                          onChange={(e) =>
                            patchAbout({
                              teamProfiles: teamProfiles.map((x) =>
                                x.id === tr.id
                                  ? {
                                      ...x,
                                      certifications: e.target.value
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    }
                                  : x
                              ),
                            })
                          }
                          placeholder="Certifications (comma separated)"
                          className="rounded border border-white/10 bg-[#151F35] px-2 py-1.5 text-[#CDB4DB]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={tr.whatsapp || ''}
                          onChange={(e) =>
                            patchAbout({
                              teamProfiles: teamProfiles.map((x) =>
                                x.id === tr.id ? { ...x, whatsapp: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="WhatsApp number"
                          className="rounded border border-white/10 bg-[#151F35] px-2 py-1.5 text-[#CDB4DB]"
                        />
                        <input
                          type="url"
                          value={tr.instagram || ''}
                          onChange={(e) =>
                            patchAbout({
                              teamProfiles: teamProfiles.map((x) =>
                                x.id === tr.id ? { ...x, instagram: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Instagram URL"
                          className="rounded border border-white/10 bg-[#151F35] px-2 py-1.5 text-[#CDB4DB]"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. STATS, PILLARS & WHY CHOOSE US */}
      {tab === 'stats' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="font-semibold text-[#CDB4DB]">Stats Counter Strip (animated count-up)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {stats.slice(0, 4).map((st: any, idx: number) => (
                <div key={st.id} className="flex gap-1.5 rounded-lg border border-white/10 bg-[#0A1020] p-2">
                  <input
                    type="text"
                    value={st.value}
                    onChange={(e) =>
                      patchAbout({
                        stats: stats.map((x: any, i: number) => (i === idx ? { ...x, value: e.target.value } : x)),
                      })
                    }
                    className="w-20 rounded border border-white/10 bg-[#151F35] px-2 py-1 text-[#D1F568] font-bold"
                  />
                  <input
                    type="text"
                    value={st.label}
                    onChange={(e) =>
                      patchAbout({
                        stats: stats.map((x: any, i: number) => (i === idx ? { ...x, label: e.target.value } : x)),
                      })
                    }
                    className="flex-1 rounded border border-white/10 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-[#CDB4DB]">3 Philosophy Pillars</p>
            {values.slice(0, 3).map((val: any, idx: number) => (
              <div key={val.id} className="space-y-1 rounded-lg border border-white/10 bg-[#0A1020] p-2.5">
                <input
                  type="text"
                  value={val.title}
                  onChange={(e) =>
                    patchAbout({
                      values: values.map((x: any, i: number) => (i === idx ? { ...x, title: e.target.value } : x)),
                    })
                  }
                  className="w-full rounded border border-white/10 bg-[#151F35] px-2 py-1 font-semibold text-[#CDB4DB]"
                />
                <input
                  type="text"
                  value={val.text}
                  onChange={(e) =>
                    patchAbout({
                      values: values.map((x: any, i: number) => (i === idx ? { ...x, text: e.target.value } : x)),
                    })
                  }
                  className="w-full rounded border border-white/10 bg-[#151F35] px-2 py-1 text-[#8996AD]"
                />
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-[#CDB4DB]">Why Choose Us (6 Cards)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {whyCards.map((w: any, idx: number) => (
                <div key={w.id} className="space-y-1 rounded-lg border border-white/10 bg-[#0A1020] p-2.5">
                  <input
                    type="text"
                    value={w.title}
                    onChange={(e) =>
                      patchAbout({
                        whyChooseUs: whyCards.map((x: any, i: number) =>
                          i === idx ? { ...x, title: e.target.value } : x
                        ),
                      })
                    }
                    className="w-full rounded border border-white/10 bg-[#151F35] px-2 py-1 font-semibold text-[#CDB4DB]"
                  />
                  <textarea
                    rows={2}
                    value={w.description}
                    onChange={(e) =>
                      patchAbout({
                        whyChooseUs: whyCards.map((x: any, i: number) =>
                          i === idx ? { ...x, description: e.target.value } : x
                        ),
                      })
                    }
                    className="w-full rounded border border-white/10 bg-[#151F35] px-2 py-1 text-[#8996AD]"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. TESTIMONIALS & BEFORE/AFTER TRANSFORMATIONS */}
      {tab === 'testimonials' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[#8996AD]">Member transformations &amp; testimonials slider</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                updateDraft((d) => ({
                  ...d,
                  testimonials: [
                    ...(d.testimonials || []),
                    {
                      id: `test_${Date.now()}`,
                      name: 'Member Name',
                      role: '12-Week Transformation',
                      text: 'Lost 8 kg while building real squat and deadlift strength with daily coach feedback.',
                      rating: 5,
                      photo: '',
                      beforeImage: '',
                      afterImage: '',
                      visible: true,
                      order: (d.testimonials || []).length,
                    },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg bg-[#D1F568] px-3 py-1.5 font-semibold text-[#0A1020]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Story</span>
            </button>
          </div>

          {testimonials.map((tm: any, idx: number) => (
            <div key={tm.id} className="space-y-2.5 rounded-xl border border-white/10 bg-[#0A1020] p-3">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={tm.name}
                  onChange={(e) =>
                    updateDraft((d) => ({
                      ...d,
                      testimonials: d.testimonials.map((x: any, i: number) =>
                        i === idx ? { ...x, name: e.target.value } : x
                      ),
                    }))
                  }
                  placeholder="Member name"
                  className="flex-1 rounded border border-white/10 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                />
                <input
                  type="text"
                  value={tm.role || ''}
                  onChange={(e) =>
                    updateDraft((d) => ({
                      ...d,
                      testimonials: d.testimonials.map((x: any, i: number) =>
                        i === idx ? { ...x, role: e.target.value } : x
                      ),
                    }))
                  }
                  placeholder="Result tag (e.g. -10 kg)"
                  className="w-36 rounded border border-white/10 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((d) => ({
                      ...d,
                      testimonials: d.testimonials.filter((_: any, i: number) => i !== idx),
                    }))
                  }
                  className="p-1 text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <textarea
                rows={2}
                value={tm.text}
                onChange={(e) =>
                  updateDraft((d) => ({
                    ...d,
                    testimonials: d.testimonials.map((x: any, i: number) =>
                      i === idx ? { ...x, text: e.target.value } : x
                    ),
                  }))
                }
                placeholder="Member quote..."
                className="w-full rounded border border-white/10 bg-[#151F35] px-2 py-1.5 text-[#CDB4DB]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <PhotoUploadCropper
                  label="Before Photo (Optional)"
                  value={tm.beforeImage || ''}
                  aspectRatio={4 / 5}
                  aspectLabel="4:5"
                  disabled={disabled}
                  onChange={(beforeImage) =>
                    updateDraft((d) => ({
                      ...d,
                      testimonials: d.testimonials.map((x: any, i: number) =>
                        i === idx ? { ...x, beforeImage } : x
                      ),
                    }))
                  }
                />
                <PhotoUploadCropper
                  label="After / Main Photo"
                  value={tm.afterImage || tm.photo || ''}
                  aspectRatio={4 / 5}
                  aspectLabel="4:5"
                  disabled={disabled}
                  onChange={(img) =>
                    updateDraft((d) => ({
                      ...d,
                      testimonials: d.testimonials.map((x: any, i: number) =>
                        i === idx ? { ...x, afterImage: img, photo: img } : x
                      ),
                    }))
                  }
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
