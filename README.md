# Collection Mgr Lite

A free, open source collection manager for small collections: local councils, independent museums, historical societies and private collectors.

Large commercial collection management systems are powerful but complex and costly. Collection Mgr Lite aims to cover the essentials simply and cleanly, so a small team or a single volunteer can record, manage and share a collection without specialist training.

## What it will do

- Simplified Spectrum primary procedures: acquisition, onboarding and object management
- Permanent object numbers, plus accession numbers in the form Year.Acquisition.Item (for example 2026.3.1, with parts 2026.3.1a)
- Object hierarchies and assemblies
- A user defined location hierarchy for display and storage, with every object assigned a location
- Media per object, with one primary item and automatic thumbnails and derivatives
- Rights management, including Creative Commons licences
- Public, private and restricted visibility for each object
- Valuations recorded against objects
- A public collections website generated live from published objects
- An optional open API
- CSV import

## Technology

- [SvelteKit](https://svelte.dev/docs/kit) application
- [PostgreSQL](https://www.postgresql.org/) database
- [shadcn-svelte](https://www.shadcn-svelte.com/) user interface
- Delivered as a single Docker container (app and PostgreSQL together), for self hosting or a shared server

## Status

Early planning. No application code yet. See the [design plan](https://claude.ai/artifact/6xB1AN1Ygz8DA68PDkARzF).

## Licence

To be decided. Until a licence is added, all rights are reserved.
