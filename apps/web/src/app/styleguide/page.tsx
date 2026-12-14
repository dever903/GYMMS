'use client';

import React, { useState } from 'react';
import {
  Card,
  Cluster,
  Container,
  EmbedFrame,
  Grid,
  Heading,
  ResponsiveImage,
  Section,
  Split,
  Stack,
  TableWrap,
} from '@/components/ui/ResponsivePrimitives';
import { Modal } from '@/components/ui/Modal';

export default function StyleguidePage() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <main className="min-h-[100dvh] bg-[#0A1020] text-[#CDB4DB]">
      <Section className="border-b border-[#CDB4DB]/10">
        <Stack gap="var(--space-md)">
          <span className="inline-flex w-fit rounded-full border border-[#ffc8dd]/40 bg-[#ffc8dd]/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-[#ffc8dd]">
            Responsive Design System
          </span>
          <Heading level={1} step={4} className="font-black uppercase">
            Royal UI Styleguide &amp; Primitives
          </Heading>
          <p className="r-step-0 text-[#8996AD]">
            Every typographic step, spacing token, layout primitive, form input, table wrapper, and modal shell scales smoothly from 320px small phones to 3840px 4K TVs.
          </p>
          <Cluster>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="r-touch-target inline-flex items-center justify-center rounded-xl bg-[#D1F568] px-6 py-3 text-sm font-bold text-[#0A1020]"
            >
              Open Responsive Modal
            </button>
          </Cluster>
        </Stack>
      </Section>

      <Section className="border-b border-[#CDB4DB]/10">
        <Stack gap="var(--space-lg)">
          <Heading level={2} step={3} className="font-bold uppercase">
            Fluid Type Scale (clamp)
          </Heading>
          <div className="space-y-4 rounded-2xl border border-[#CDB4DB]/10 bg-[#151F35] p-6">
            <p className="r-step-4 font-black">--step-4 Hero Display Heading</p>
            <p className="r-step-3 font-bold">--step-3 Section Heading</p>
            <p className="r-step-2 font-bold">--step-2 Sub-section Title</p>
            <p className="r-step-1 font-semibold">--step-1 Card Heading</p>
            <p className="r-step-0">--step-0 Body paragraph measured cleanly at max 65ch for effortless scanning across small phones, tablets, desktops, and 4K displays.</p>
            <p className="r-step--1 text-[#8996AD]">--step--1 Secondary meta copy (never below 14px on mobile)</p>
          </div>
        </Stack>
      </Section>

      <Section className="border-b border-[#CDB4DB]/10">
        <Stack gap="var(--space-lg)">
          <Heading level={2} step={3} className="font-bold uppercase">
            Split &amp; Auto-Fit Container Cards
          </Heading>
          <Split>
            <Stack>
              <Heading level={3} step={2} className="font-bold">
                Two-Column Split (&ge;800px)
              </Heading>
              <p className="r-step-0 text-[#8996AD]">
                Stacks into a single vertical column cleanly below 800px and balances evenly on tablets, laptops, and ultra-wide screens.
              </p>
            </Stack>
            <ResponsiveImage
              src="/hero-canvases/violet-bike.png"
              alt="Sample training studio hero preview"
              width={1440}
              height={810}
              className="rounded-2xl border border-[#CDB4DB]/15"
            />
          </Split>

          <Grid minItemWidth="240px">
            {['Strength Zone', 'Turf Conditioning', 'Olympic Racks', 'Nutrition Desk'].map((title) => (
              <Card key={title} className="rounded-2xl border border-[#CDB4DB]/10 bg-[#1B2942] p-5">
                <Stack gap="var(--space-xs)">
                  <Heading level={4} step={1} className="font-bold text-[#ffc8dd]">
                    {title}
                  </Heading>
                  <p className="r-step--1 text-[#8996AD]">
                    Container-query card adapting automatically from 1 column on phones up to 4+ columns on 4K TVs.
                  </p>
                </Stack>
              </Card>
            ))}
          </Grid>
        </Stack>
      </Section>

      <Section>
        <Container className="!px-0 space-y-8">
          <Heading level={2} step={3} className="font-bold uppercase">
            Forms, 16:9 Embed &amp; Scrollable Table
          </Heading>
          <Split>
            <form onSubmit={(e) => e.preventDefault()} className="r-stack rounded-2xl border border-[#CDB4DB]/10 bg-[#151F35] p-6">
              <label className="text-sm font-medium text-[#CDB4DB]" htmlFor="sg-name">
                Member Full Name
              </label>
              <input
                id="sg-name"
                type="text"
                placeholder="e.g. Aarav Sharma"
                className="r-form-control rounded-xl border border-[#CDB4DB]/15 bg-[#0A1020] px-4 text-[#CDB4DB]"
              />
              <button
                type="submit"
                className="r-touch-target inline-flex w-full sm:w-auto items-center justify-center rounded-xl bg-[#ffc8dd] px-6 py-3 text-sm font-bold text-[#0A1020]"
              >
                Submit Test
              </button>
            </form>

            <EmbedFrame className="rounded-2xl border border-[#CDB4DB]/10 bg-[#151F35]">
              <div className="flex h-full w-full items-center justify-center text-sm text-[#8996AD]">
                16:9 Responsive Video / Map Embed Frame
              </div>
            </EmbedFrame>
          </Split>

          <TableWrap className="rounded-2xl border border-[#CDB4DB]/10 bg-[#151F35]">
            <table className="w-full min-w-[35rem] text-left text-sm">
              <thead className="border-b border-[#CDB4DB]/10 text-[#ffc8dd]">
                <tr>
                  <th className="p-4">Viewport</th>
                  <th className="p-4">Columns</th>
                  <th className="p-4">Root Scale</th>
                  <th className="p-4">Navigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CDB4DB]/10 text-[#8996AD]">
                <tr><td className="p-4">320px–820px</td><td className="p-4">1–2</td><td className="p-4">100%</td><td className="p-4">Bottom Bar (5 columns)</td></tr>
                <tr><td className="p-4">640px–1023px</td><td className="p-4">2</td><td className="p-4">100%</td><td className="p-4">Adaptive Top Bar</td></tr>
                <tr><td className="p-4">1920px+</td><td className="p-4">3–4+</td><td className="p-4">112%–150%</td><td className="p-4">Desktop Nav + 2200px Container</td></tr>
              </tbody>
            </table>
          </TableWrap>
        </Container>
      </Section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Responsive Modal Sheet"
        description="Adapts cleanly as a bottom/fullscreen sheet on phones and max-90dvh dialog on desktop."
      >
        <p className="r-step-0 text-[#8996AD]">
          Safe-area padding, ESC key dismissal, and internal overflow scrolling protect content at all zoom levels.
        </p>
      </Modal>
    </main>
  );
}
