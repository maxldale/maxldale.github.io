import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { VIEWPORT_FX_NAMES } from './types';

const viewportFxSchema = z.enum(VIEWPORT_FX_NAMES);

const stanzaPairSchema = z.object({
  original: z.array(z.string()),
  variant: z.array(z.string()),
});

const lyricWordSchema = z.object({
  time: z.number().optional(),
  endTime: z.number().optional(),
  text: z.string(),
  type: z.enum(['word', 'punctuation', 'non-verbal']).optional(),
  spaceBefore: z.boolean().optional(),
  energy: z.number().min(0).max(1).optional(),
  emphasis: z.enum(['strong', 'muted']).optional(),
  group: z.string().optional(),
  linger: z.number().min(0).optional(),
  fx: z.enum(['recoil', 'swell']).optional(),
  hits: z.array(z.number().min(0)).optional(),
});

const lyricLineSchema = z.object({
  section: z.string().optional(),
  speaker: z.string().optional(),
  overlap: z.boolean().optional(),
  note: z.string().optional(),
  viewportFx: z.union([viewportFxSchema, z.array(viewportFxSchema)]).optional(),
  time: z.number(),
  endTime: z.number().optional(),
  text: z.string().optional(),
  words: z.array(lyricWordSchema).optional(),
});

const lyricsAudioProfileSchema = z.object({
  bpm: z.number().positive().optional(),
  beats: z.array(z.number().min(0)).optional(),
  fps: z.number().positive().optional(),
  spectrum: z.array(z.tuple([z.number(), z.number(), z.number()])).optional(),
});

const statItemSchema = z.object({ value: z.string().min(1), label: z.string().min(1), cite: z.string().optional(), note: z.string().optional(), href: z.string().optional(), sourceLabel: z.string().optional(), external: z.boolean().optional(), wide: z.boolean().optional() });
const statStripSchema = z.object({ caption: z.string().optional(), compact: z.boolean().optional(), items: z.array(statItemSchema).min(1) });

const pieces = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/pieces' }),
  schema: z.object({
    // Format discriminator
    format: z.enum(['essay', 'side-by-side', 'video']),

    // Shared metadata
    title: z.string(),
    date: z.coerce.date(),
    description: z.string(),
    tags: z.array(z.string()).default([]),
    category: z.string().optional(),
    month: z.string().optional(),
    unpublished: z.boolean().default(false),

    // Essay-specific optional fields
    enableHighlights: z.boolean().default(false),
    statStrip: statStripSchema.optional(),

    // Side-by-side optional fields
    leftColumnTitle: z.string().optional(),
    rightColumnTitle: z.string().optional(),
    originalTitle: z.string().optional(),
    originalAuthor: z.string().optional(),
    originalYear: z.string().optional(),
    originalSource: z.string().optional(),
    variantTitle: z.string().optional(),
    stanzas: z.array(stanzaPairSchema).optional(),

    // Video presentation optional fields
    videoUrl: z.url().optional(),
    youtubeId: z.string().optional(),
    artist: z.string().optional(),
    year: z.string().optional(),
    rightsHolder: z.string().optional(),
    contentWarning: z.string().optional(),
    lyricsRef: reference('lyrics').optional(),
    lyrics: z.array(lyricLineSchema).optional(),
    theaterBundle: z.string().optional(),
    repeatable: z.boolean().default(false),
    loopStart: z.number().min(0).optional(),
    loopEnd: z.number().positive().optional(),
    loopFadeSec: z.number().min(0).max(6).default(1.8),
  }),
});

const lyrics = defineCollection({
  loader: glob({ pattern: ['**/*.json', '!**/*.raw.json', '!**/*.dialogue.json'], base: './src/content/lyrics' }),
  schema: z.object({
    audio: lyricsAudioProfileSchema.optional(),
    lines: z.array(lyricLineSchema),
  }),
});

export const collections = { pieces, lyrics };
