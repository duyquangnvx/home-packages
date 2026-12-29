# Coding standards

What `pnpm check` cannot catch:

- Return an outcome the caller branches on, such as a usage error, as a tagged union; throw what nothing can recover from.
- A new option, command or file in a consumer's repo needs a reason that several repos share: `repo-check` has no config file and no setup command on purpose.
