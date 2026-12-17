@AGENTS.md
@SCRATCHPAD.md
@DECISIONS.md

## Claude Code

The project instructions live in `AGENTS.md`, imported above, so every
agent reads the same file. Edit `AGENTS.md`, not this one. Only notes
that apply to Claude Code alone belong here.

- **Loaded every session**: `SCRATCHPAD.md` and `DECISIONS.md` are
  imported above, so Claude Code reads the per-platform status and the
  decision log at launch.
- **Skills** come from the plugins enabled in `.claude/settings.json`,
  named `plugin:skill`. Claude Code loads them on its own.
