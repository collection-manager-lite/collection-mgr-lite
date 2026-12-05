# 8. Media files on disk, not in the database

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

Collections hold many large images, videos and documents. Storing them in PostgreSQL would bloat the database, slow backups and make the files hard to reach for other tools.

## Decision

Store originals untouched under `/data/media` at a content hash path; the database keeps only the path, checksum and details. Image sizes (thumb, medium, large, set in Settings, Media sizes) are made with sharp, video poster frames with ffmpeg, and PDF previews with poppler, all in background jobs. Sizes never carry location or other metadata.

## Consequences

- A backup needs both the database dump and the media folder; the full backup zip includes both.
- Sizes are always written to a new file and renamed, so website builds can hard link them instead of copying.
- Missing system tools (ffmpeg, poppler) degrade gracefully: uploads still work without a preview.
