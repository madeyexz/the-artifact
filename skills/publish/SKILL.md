---
name: publish
description: Publish complete HTML pages to a live public my-site.io URL. Use when the user asks to publish, host, share, deploy, upload, or update a static HTML report, page, or artifact online with my-site.io. Supports creating no-login API keys, creating artifacts, updating an artifact by id, listing artifacts, and deleting artifacts through the my-site.io artifact API.
---

# Publish

## Requirements

- Python 3.10 or newer.
- A deployed my-site.io Convex HTTP URL, set as `MYSITE_API_BASE` or passed with `--api-base`.
- A my-site.io API key, set as `MYSITE_API_KEY` or passed with `--api-key`. If the user does not have a key, create one with `--create-key`.

Use `scripts/publish_html.py` for deterministic publishing. Generate or verify a complete HTML document before publishing; include `<html>`, `<head>`, and `<body>`, not only a fragment.

## First-time setup

1. Set the API base for the user's deployment:

```bash
export MYSITE_API_BASE="https://<your-deployment>.convex.site"
```

2. If the user does not already have an API key, create one:

```bash
python3 scripts/publish_html.py --create-key
```

3. Save the returned `apiKey` for future requests:

```bash
export MYSITE_API_KEY="artifact_..."
```

## Operations

Create a new public artifact:

```bash
python3 scripts/publish_html.py page.html --title "My Page"
```

Create a key and publish in one command when the user wants the simplest one-off flow:

```bash
python3 scripts/publish_html.py page.html --title "My Page" --create-key
```

Update an existing artifact while preserving its URL:

```bash
python3 scripts/publish_html.py page.html --id abc123 --title "Updated title"
```

List active artifacts:

```bash
python3 scripts/publish_html.py --list
```

Delete an artifact:

```bash
python3 scripts/publish_html.py --delete abc123
```

## Notes

- The public skill must not embed private API keys. Use `MYSITE_API_KEY` or `--api-key`.
- Use `MYSITE_API_BASE` or `--api-base` to point at the user's Convex HTTP deployment.
- Send `X-Artifact-Title` when a title is known.
- Use file upload mode instead of inline shell `-d '<html>...'` to avoid escaping bugs.
- Show the returned public `url` to the user.
- Keep the returned `id` if the user may want the same URL updated later.
- Keep the returned `claimUrl` if a generated key may need to be claimed by an account later.
- Do not publish local secrets, `.env` contents, private tokens, or non-public customer data unless the user explicitly asks and publication is appropriate.
- If publishing fails with quota or auth errors, list artifacts to inspect existing items, then report the blocker.
