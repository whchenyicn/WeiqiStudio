# Weiqi SEO Starter Site

A lightweight Next.js starter website for a beginner-friendly Weiqi learning and SEO content site.

## What is included

- Homepage
- Article listing page
- Dynamic article pages from Markdown
- 5 starter articles
- SEO metadata
- JSON-LD Article schema
- Sitemap
- Robots.txt
- Related articles sidebar
- Ad placeholder blocks
- TailwindCSS styling

## How to run

```bash
npm install
npm run dev
```

Then open:

```bash
http://localhost:3000
```

## How to add articles

Add a new Markdown file inside:

```bash
content/articles
```

Use this format:

```md
---
title: "Your Article Title"
description: "Your SEO meta description."
category: "Rules"
date: "2026-06-29"
---

Your article content here.
```

## Authoring SGF move puzzles for articles

Put the move-puzzle instructions in a comment on the opening SGF node. In your editor, enter one field per line:

```text
TYPE: MOVE PUZZLE
DESCRIPTION: Black to play. Put the white stone in atari.
CORRECT FIRST MOVES: hg,gh
AFTER SOLVING: Correct. Either move leaves White with one liberty.
```

The editor exports this text inside the root node's `C[...]` property. Field names are case-insensitive. Both `CORRECT FIRST MOVES` and `AFTER SOLVING` are optional.

- For `CORRECT FIRST MOVES`, list distinct, comma-separated SGF coordinates. Each coordinate must match a recorded first move by the learner directly after the root. Record those moves as sibling SGF variations, such as `(;B[hg])(;B[gh])`. Without this field, the first recorded variation is the correct one. This field applies only to first moves. Later choices still use the first-variation rule.
- `AFTER SOLVING` is a single line of feedback shown after a correct branch is completed. Include any desired “Correct.” prefix in the comment. Without this field, the player shows its default success message.

## Important before publishing

Replace `https://example.com` in:

- `app/layout.tsx`
- `app/sitemap.ts`
- `app/robots.ts`

with your real domain when you buy one.
