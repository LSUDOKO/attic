export const MAX_FILES = 2_000;
export const MAX_BYTES = 50 * 1024 * 1024;

/** Something is wrong with what was brought in. The message is shown to the owner as it is. */
export class Refused extends Error {}

export type RawFile = { path: string; contents: Uint8Array };

/** Counts real bytes as they come out, because the sizes written in an archive can lie. */
export class Budget {
  private files = 0;
  private bytes = 0;

  get bytesLeft() {
    return MAX_BYTES - this.bytes;
  }

  take(size: number) {
    this.bytes += size;
    if (++this.files > MAX_FILES) throw new Refused(`There are more than ${MAX_FILES} files here.`);
    if (this.bytes > MAX_BYTES) throw new Refused(`The files come to more than ${MAX_BYTES / 1024 / 1024} MB.`);
  }
}
