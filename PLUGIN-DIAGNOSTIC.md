# Plugin registration diagnostic (fresh cloud session)

Captured in a fresh Claude Code cloud session for the `ideias` repository, to
determine whether the four marketplaces declared in the committed
`.claude/settings.json` are actually registered at session startup.

## 1. `claude plugin marketplace list`

```
Configured marketplaces:

  > claude-plugins-official
    Source: GitHub (anthropics/claude-plugins-official)

```

Exit status: 0

## 2. `claude plugin list`

```
No plugins installed. Use `claude plugin install` to install a plugin.
```

Exit status: 0 (no error)

## 3. `cat .claude/settings.json`

```json
{
  "extraKnownMarketplaces": {
    "claude-plugins-official": {
      "source": {
        "source": "github",
        "repo": "anthropics/claude-plugins-official"
      }
    },
    "ponytail": {
      "source": {
        "source": "github",
        "repo": "DietrichGebert/ponytail"
      }
    },
    "caveman": {
      "source": {
        "source": "github",
        "repo": "JuliusBrussee/caveman"
      }
    },
    "leandro-plugins-registry": {
      "source": {
        "source": "github",
        "repo": "leandrosilvaferreira/claude-plugins-registry"
      }
    }
  },
  "enabledPlugins": {
    "superpowers@claude-plugins-official": true,
    "ponytail@ponytail": true,
    "caveman@caveman": true,
    "aia-harness@leandro-plugins-registry": true
  }
}
```

Exit status: 0

## 4. `python3 -c "import json,os;d=json.load(open(os.path.expanduser('~/.claude.json')));print(json.dumps(d.get('projects',{}),indent=2)[:3000])"`

```
{}
```

Exit status: 0

## 5. `ls ~/.claude/plugins/ && ls ~/.claude/plugins/*/ 2>/dev/null | head -40`

```
installed_plugins.json
known_marketplaces.json
marketplaces
synced
/root/.claude/plugins/marketplaces/:
claude-plugins-official

/root/.claude/plugins/synced/:
5fb7db80-1021-45cb-81ed-1a00d61c147c_5d2102bd-8304-4015-8bc4-24b937280716
```

Exit status: 0

## Conclusion

A fresh cloud session does **not** register the marketplaces declared in the
repository's `.claude/settings.json`. Only `claude-plugins-official` appears in
`claude plugin marketplace list`, and only that one has a directory under
`~/.claude/plugins/marketplaces/`; `ponytail`, `caveman`, and
`leandro-plugins-registry` are absent from both. That single registered
marketplace matches what the cloud environment provisions on its own, not what
the repository asks for, and no plugin is actually installed — `claude plugin
list` reports "No plugins installed" without erroring, so `superpowers`,
`ponytail`, `caveman`, and `aia-harness` are all inactive despite being listed
in `enabledPlugins`. The `projects` map in `~/.claude.json` is an empty object,
so this project has no entry at all and therefore no trust flag set (no
`hasTrustDialogAccepted` or equivalent), which is consistent with the folder
never having been trusted in this environment — the step that gates marketplace
registration from project settings in the local CLI. In short, the plugin
configuration committed to this repository has no effect in cloud sessions: any
behavior expected from those four plugins (TDD skills, brevity hooks, the
harness scaffolder and its self-update) simply does not run here.
