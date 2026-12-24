# Releasing Tailor

Tailor uses two container channels:

| Channel     | Container tag | Purpose                                     |
| ----------- | ------------- | ------------------------------------------- |
| Development | `edge`        | Newest successfully published tip of `main` |
| Stable      | `latest`      | Newest release recommended to users         |

Every successful `main` build also has an immutable
`sha-<full-commit-sha>` tag. Stable releases promote one of those already-built
images; they do not rebuild it.

## One-time GitHub setup

1. Enable GitHub Actions for the repository.
2. Open the existing `d1scolor/tailor` package from the **Packages** tab on the
   `d1scolor` profile.
3. Select **Connect repository** and connect `d1scolor/tailor`.
4. In **Package settings**, add `d1scolor/tailor` under **Manage Actions
   access** with write access.
5. Make the package public when the repository is ready to become public.
6. After testing the first automated release, enable release immutability under
   **Repository settings → General → Releases**.

The workflows use the repository's short-lived `GITHUB_TOKEN`; no personal
access token or repository secret is required.

BuildKit provenance is embedded in every published image. The additional
GitHub-hosted build attestation is published once the repository is public,
because GitHub does not provide that feature for user-owned private
repositories.

## Development images from main

The `CI` workflow runs for pull requests and every push to `main`. It performs
type checking, linting, tests, a production build, and an audit.

After those checks pass on `main`, it builds and pushes a multi-platform image
for `linux/amd64` and `linux/arm64` as:

```text
ghcr.io/d1scolor/tailor:sha-<full-commit-sha>
```

If that commit is still the tip of `main`, the workflow also moves:

```text
ghcr.io/d1scolor/tailor:edge
```

If `main` advances while an older image is building, the immutable SHA image is
still published, but the older build cannot move `edge` backwards.

To test development builds on a private deployment, set:

```dotenv
TAILOR_IMAGE=ghcr.io/d1scolor/tailor:edge
```

Then deploy deliberately:

```bash
docker compose pull
docker compose up -d
docker compose ps
```

Use a `sha-*` tag instead when the exact deployed commit must remain pinned.
The public Compose example continues to use `latest`.

## Automatic Portainer deployment

The private deployment uses Forgejo; GitHub remains the public repository and
publishes the public images and releases. Pushing `main` to Forgejo runs
`.forgejo/workflows/deploy.yaml`, which checks, builds and smoke-tests a
`linux/amd64` image and pushes it to the Forgejo registry. It then commits the
image digest to `deploy/compose.portainer.yaml` on `main`. Portainer polls
`main` and redeploys when the file changes. A failed build does not change the
running deployment. Pull the release commit before the next push.

```bash
git pull --rebase forgejo main
git push forgejo main   # deploy
git push origin main    # update the public repository
```

Changes merged on GitHub are not deployed until `main` is pulled and pushed to
Forgejo. Keep regular backups of the data directory; see
[Data safety](#data-safety).

### Forgejo setup

1. Create an empty repository, enable Actions and Packages, and make a runner
   with the label `docker-build-x64` available to it.
2. Add the Actions variable `REGISTRY_USER` and the secret `REGISTRY_TOKEN`, a
   token for that user with package write access.
3. Add the remote: `git remote add forgejo <repository-ssh-url>`.

### Create the stack

1. Back up Tailor and find the host path (`Source`) currently mounted at `/data`:

   ```bash
   docker inspect tailor --format '{{json .Mounts}}'
   ```

2. Stop the old container. If its data is inside a Portainer stack directory,
   such as `/data/compose/<id>/data`, copy it elsewhere before removing the
   stack, because Portainer may delete that directory. Preserve ownership:

   ```bash
   sudo mkdir -p /var/local/tailor
   sudo cp -a <source> /var/local/tailor/data
   ```

   Then remove the old stack. Two containers must not use the same database.
3. In Portainer, add a stack from a **Git repository**:
   - Repository URL: the HTTPS URL of the Forgejo repository, with read
     credentials if it is private. Add its registry to Portainer too.
   - Reference: `refs/heads/main`
   - Compose path: `deploy/compose.portainer.yaml`
   - GitOps updates: **Polling**, for example every `1m`
4. Set the stack's environment variables:

   | Variable | Value |
   | --- | --- |
   | `TAILOR_IMAGE_REPOSITORY` | Required. `<forgejo-host>/<owner>/tailor`, in lowercase and without a tag |
   | `TAILOR_DATA_DIR` | Required. Absolute host path, for example `/var/local/tailor/data` |
   | `BASE_URL` | Required. The same address as before |
   | `TAILOR_BIND_ADDRESS` | Defaults to `127.0.0.1` |
   | `TAILOR_HOST_PORT` | Defaults to `3000` |

   The optional settings in `.env.example` also apply, except
   `TAILOR_IMAGE`. A new installation needs an existing empty directory owned by
   UID 1000, `INITIAL_USERNAME` and `INITIAL_PASSWORD`.

### Roll back

Revert the latest `Release` commit on Forgejo `main` and push. This restores the
previous image without a new build. The next successful build replaces it.

## Create a stable release

Choose a semantic version following `MAJOR.MINOR.PATCH`. From a clean, current
`main` checkout, run:

```bash
scripts/release.sh 0.2.0
```

The default is the current commit. To release an earlier tested commit that is
part of `main`, pass its SHA:

```bash
scripts/release.sh 0.2.0 <full-commit-sha>
```

The helper verifies that:

- the working tree is clean;
- local `main` matches `origin/main`;
- the version tag is unused;
- the commit belongs to `main`; and
- the corresponding `sha-*` image exists in GHCR.

After confirmation, it creates and pushes the annotated `v0.2.0` Git tag.

## What the Release workflow does

Pushing a stable `vMAJOR.MINOR.PATCH` tag triggers the `Release` workflow. It:

1. validates the tag and requires it to be annotated;
2. confirms the commit belongs to `main`;
3. finds the already-tested `sha-*` image;
4. refuses to overwrite an existing version tag with different content;
5. promotes the same image to `0.2.0`, advances `0.2` when it is the newest
   patch in that series, and advances `latest` when it is the highest stable
   version; and
6. creates a GitHub Release with generated notes and marks it as latest when it
   is the highest stable version.

All container tags above point to the same multi-platform image digest.
Published Git tags and exact container version tags must never be moved to
different content. Fix a bad release with a new patch version.

Stable releases only are currently automated. Tags such as `v0.3.0-rc.1` are
rejected until a prerelease channel is intentionally added.

## Release notes

GitHub generates notes from merged pull requests using `.github/release.yml`.
Direct commits may require a short manual summary.

Edit notes from **Repository → Releases → Edit**, or with:

```bash
gh release view v0.2.0
gh release edit v0.2.0 --notes-file release-notes.md
```

Call out new environment variables, schema compatibility considerations,
backup requirements, and known issues. Editing release notes does not change
the Git tag or container image.

## Retry or promote a release

The Release workflow can be run manually from **Actions → Release → Run
workflow** with an existing tag such as `v0.2.0`.

This operation is idempotent when the version already points to the expected
image. It can:

- retry a partially failed release;
- restore an older stable release as GitHub's latest release; and
- move the GHCR `latest` tag to that same older image.

It does not alter the immutable version tag, move a minor-series tag backwards,
or rebuild the image.

## Data safety

`edge` is intended for maintainer testing and can contain data-model changes.
Back up production data before deploying it. Do not assume that moving the
container back to an older SHA will make data written by a newer build
compatible with the older code.

## Troubleshooting

### Package push is denied

The existing GHCR package was originally pushed manually. Confirm that it is
connected to `d1scolor/tailor` and that the repository has write access under
**Manage Actions access**.

### The release image does not exist

Wait for the selected commit's `CI` workflow to finish successfully. A failed
or cancelled `main` build does not produce a releasable SHA image.

### Image tags were promoted but the GitHub Release failed

Run the Release workflow manually with the same version tag. It preserves
existing release notes and refuses to replace a version tag with different
image content.
