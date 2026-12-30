/** Retain immutable assets for existing tabs and rollback without unbounded inputs.
 * December 2026 retained builds reached 99 MiB before adding the next release. */
export const MAX_RELEASE_INPUT_BYTES = 128 * 1024 * 1024;
