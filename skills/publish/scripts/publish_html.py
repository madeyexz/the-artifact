#!/usr/bin/env python3
"""Publish complete HTML files to The Artifact."""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from typing import Any


CLIENT_NAME = "publish-skill"


class ConfigError(SystemExit):
    """Configuration problem that should be shown directly to the agent."""


def normalize_api_base(value: str | None) -> str:
    if not value:
        raise ConfigError(
            "Set ARTIFACT_API_BASE or pass --api-base, for example: "
            "https://<your-deployment>.convex.site"
        )
    api_base = value.rstrip("/")
    if "<" in api_base or ">" in api_base:
        raise ConfigError(
            "Replace the placeholder API base with your deployed Convex HTTP URL, "
            "for example https://happy-panda-123.convex.site"
        )
    if not api_base.startswith(("http://", "https://")):
        raise ConfigError("API base must start with http:// or https://")
    return api_base


def request(
    api_base: str,
    method: str,
    path: str,
    *,
    api_key: str | None = None,
    data: bytes | None = None,
    content_type: str | None = None,
    title: str | None = None,
    json_body: dict[str, Any] | None = None,
) -> dict[str, Any] | list[Any]:
    headers = {"X-Client-Name": CLIENT_NAME}
    body = data

    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    if json_body is not None:
        body = json.dumps(json_body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    elif body is not None:
        headers["Content-Type"] = content_type or "text/html; charset=utf-8"
    if title:
        headers["X-Artifact-Title"] = title

    req = urllib.request.Request(f"{api_base}{path}", data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            response_body = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise SystemExit(f"API error {exc.code}: {detail}") from exc
    except urllib.error.URLError as exc:
        raise SystemExit(f"Network error: {exc.reason}") from exc

    if not response_body:
        return {}
    try:
        parsed = json.loads(response_body)
    except json.JSONDecodeError as exc:
        raise SystemExit(f"Unexpected non-JSON response: {response_body}") from exc
    return parsed


def create_key(api_base: str, workspace_name: str) -> dict[str, Any]:
    result = request(
        api_base,
        "POST",
        "/v1/keys",
        json_body={"name": workspace_name},
    )
    if not isinstance(result, dict) or "apiKey" not in result:
        raise SystemExit(f"Unexpected key response: {json.dumps(result, indent=2)}")
    return result


def read_html(path: str) -> bytes:
    with open(path, "rb") as handle:
        data = handle.read()
    preview = data.decode("utf-8", errors="ignore").lower()
    if "<html" not in preview or "<body" not in preview:
        raise SystemExit("Input must be a complete HTML document with <html> and <body>.")
    return data


def resolve_api_key(args: argparse.Namespace, api_base: str) -> tuple[str | None, dict[str, Any] | None]:
    if args.create_key:
        created_key = create_key(api_base, args.workspace_name)
        return str(created_key["apiKey"]), created_key
    explicit_key = (
        args.api_key
        or os.environ.get("ARTIFACT_API_KEY")
        or os.environ.get("MYSITE_API_KEY")
    )
    if explicit_key:
        return explicit_key, None
    return None, None


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Publish complete HTML files to a live The Artifact URL.",
        epilog=(
            "Examples:\n"
            "  python3 scripts/publish_html.py --create-key --api-base https://<deployment>.convex.site\n"
            "  python3 scripts/publish_html.py page.html --title 'My Page'\n"
            "  python3 scripts/publish_html.py page.html --id abc123 --title 'Updated title'\n"
            "  python3 scripts/publish_html.py --list\n"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("html_file", nargs="?", help="Complete HTML file to create/update.")
    parser.add_argument("--title", help="Display title for the artifact.")
    parser.add_argument("--id", help="Existing artifact id to update in place.")
    parser.add_argument("--list", action="store_true", help="List active artifacts.")
    parser.add_argument("--delete", metavar="ID", help="Delete an artifact by id.")
    parser.add_argument("--create-key", action="store_true", help="Create a no-login API key first.")
    parser.add_argument("--workspace-name", default="Personal workspace", help="Name for --create-key.")
    parser.add_argument(
        "--api-base",
        help="Convex HTTP API base. Defaults to ARTIFACT_API_BASE, then legacy MYSITE_API_BASE.",
    )
    parser.add_argument(
        "--api-key",
        help="Artifact API key. Defaults to ARTIFACT_API_KEY, then legacy MYSITE_API_KEY.",
    )
    args = parser.parse_args()

    api_base = normalize_api_base(
        args.api_base
        or os.environ.get("ARTIFACT_API_BASE")
        or os.environ.get("MYSITE_API_BASE")
    )
    api_key, created_key = resolve_api_key(args, api_base)

    if args.create_key and not any([args.html_file, args.list, args.delete]):
        print(json.dumps(created_key, indent=2, sort_keys=True))
        return 0

    if not api_key:
        raise ConfigError(
            "Set ARTIFACT_API_KEY, pass --api-key, or rerun with --create-key to create a free key."
        )

    if args.list:
        result = request(api_base, "GET", "/v1/artifacts", api_key=api_key)
    elif args.delete:
        result = request(api_base, "DELETE", f"/v1/artifacts/{args.delete}", api_key=api_key)
    else:
        if not args.html_file:
            parser.error("html_file is required unless --list, --delete, or --create-key is used")
        html = read_html(args.html_file)
        if args.id:
            result = request(
                api_base,
                "PUT",
                f"/v1/artifacts/{args.id}",
                api_key=api_key,
                data=html,
                title=args.title,
            )
        else:
            result = request(
                api_base,
                "POST",
                "/v1/artifacts",
                api_key=api_key,
                data=html,
                title=args.title,
            )

    output: dict[str, Any]
    if created_key is not None:
        output = {"createdKey": created_key, "result": result}
    elif isinstance(result, dict):
        output = result
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
        return 0

    print(json.dumps(output, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
