# Coding standards

What `pnpm check` cannot catch:

- Test through what a consumer calls: the commands, the config Oxlint runs with, the packed tarball. A test starts the real tools in a temporary repo instead of mocking them.
- Read files, tool output and hook input through a Zod schema, and say what was expected and where when it does not match.
- Return an outcome the caller branches on, such as a usage error, as a tagged union; throw what nothing can recover from.
- Name limits, exit codes and paths as constants.
- A new option, command or file in a consumer's repo needs a reason that several repos share: `repo-check` has no config file and no setup command on purpose.
