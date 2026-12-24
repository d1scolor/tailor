#!/usr/bin/env bash
# Commit a Compose file pinned to IMAGE onto the branch that Portainer polls.
# Usage: scripts/update-portainer-branch.sh SOURCE_COMMIT IMAGE@DIGEST
set -euo pipefail

source_commit="${1:?Source commit required}"
image="${2:?Image required}"
branch=portainer
cd "$(dirname "$0")/.."
template=deploy/compose.portainer.yaml

if [[ ! "$image" =~ ^[a-z0-9][a-z0-9./:_-]*@sha256:[0-9a-f]{64}$ ]]; then
  echo "Expected an image pinned to a published digest." >&2
  exit 1
fi
if [[ "$(grep -c '^    image: ' "$template")" != 1 ]]; then
  echo "Expected exactly one image line in $template." >&2
  exit 1
fi

main_ref="$(git ls-remote --exit-code origin refs/heads/main)"
if [[ "${main_ref%%[[:space:]]*}" != "$source_commit" ]]; then
  echo "A newer main commit exists; leaving the deployed image unchanged."
  exit 0
fi

export GIT_AUTHOR_NAME="Forgejo Actions" GIT_COMMITTER_NAME="Forgejo Actions"
export GIT_AUTHOR_EMAIL="forgejo-actions@noreply.invalid"
export GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"

# Build the commit directly, so the branch contains only compose.yaml.
blob="$(sed "s|^    image: .*|    image: \"$image\"|" "$template" | git hash-object -w --stdin)"
tree="$(printf '100644 blob %s\tcompose.yaml\n' "$blob" | git mktree)"

parent=()
existing="$(git ls-remote origin "refs/heads/$branch")"
if [[ -n "$existing" ]]; then
  git fetch --quiet --depth=1 origin "refs/heads/$branch"
  if [[ "$(git rev-parse 'FETCH_HEAD^{tree}')" == "$tree" ]]; then
    echo "The $branch branch already uses $image"
    exit 0
  fi
  parent=(-p "$(git rev-parse FETCH_HEAD)")
fi

commit="$(git commit-tree "$tree" ${parent[@]+"${parent[@]}"} -m "Deploy $source_commit")"
git push origin "$commit:refs/heads/$branch"
