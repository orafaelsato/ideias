#!/bin/bash
#
# Register the marketplaces and install the plugins this repository expects.
#
# Why this exists: cloud sessions do not honour the extraKnownMarketplaces and
# enabledPlugins entries in .claude/settings.json. The project folder is never
# trusted there (the projects map in ~/.claude.json stays empty), so those
# declarations are ignored and `claude plugin list` reports nothing installed.
# This hook performs the registration explicitly at session start instead.
#
# Local CLI sessions are left alone: there, trusting the folder once makes
# .claude/settings.json work on its own, and silently installing plugins into a
# developer's user scope would be surprising.

set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

# "owner/repo name" — the name must match the marketplace's declared name, which
# is not always the repository name (leandro-plugins-registry is the example).
MARKETPLACES=(
  "DietrichGebert/ponytail ponytail"
  "JuliusBrussee/caveman caveman"
  "leandrosilvaferreira/claude-plugins-registry leandro-plugins-registry"
)

# claude-plugins-official is already provisioned by the cloud environment, so
# superpowers only needs the install step.
PLUGINS=(
  "superpowers@claude-plugins-official"
  "ponytail@ponytail"
  "caveman@caveman"
  "aia-harness@leandro-plugins-registry"
)

for entry in "${MARKETPLACES[@]}"; do
  read -r repo name <<<"$entry"
  if claude plugin marketplace list 2>/dev/null | grep -q "> ${name}$"; then
    echo "marketplace ${name}: already registered"
    continue
  fi
  if claude plugin marketplace add "$repo" --scope user >/dev/null 2>&1; then
    echo "marketplace ${name}: added"
  else
    echo "marketplace ${name}: FAILED to add" >&2
  fi
done

for id in "${PLUGINS[@]}"; do
  if claude plugin list 2>/dev/null | grep -q "> ${id}$"; then
    echo "plugin ${id}: already installed"
    continue
  fi
  if claude plugin install "$id" --scope user -y >/dev/null 2>&1; then
    echo "plugin ${id}: installed"
  else
    echo "plugin ${id}: FAILED to install" >&2
  fi
done

exit 0
