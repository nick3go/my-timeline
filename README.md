# My Timeline

A public personal life and project timeline.

## Features

- Horizontal timeline on desktop.
- Vertical timeline on phones.
- Events tagged by school, scouting, firefighting, private life, or other.
- Events support year-only, month-and-year, and full dates.
- Optional date ranges, descriptions, and up to two compressed images.
- Public viewing with password-gated editing.

## Supabase

The app uses the existing **small-apps** Supabase project. Its database objects are kept inside the private schema `my_timeline_private`. The browser only calls the public `my_timeline_api` RPC function.

The publishable key in `config.js` is safe for a public frontend. The editor password is checked in the database and is not included in this repository.

## Deployment

Enable GitHub Pages for the repository and publish from the `main` branch root.
