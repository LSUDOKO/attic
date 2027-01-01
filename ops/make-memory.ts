import { makeIndex } from "../src/repair/memory";

/** Makes the Pinecone index for the repair memory, through the connector: `bun ops/make-memory.ts`. Running it again changes nothing. */
try {
  console.log((await makeIndex(process.env)) ? "The repair memory is made and empty." : "The repair memory was there already.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "The repair memory could not be made.");
  process.exit(1);
}
