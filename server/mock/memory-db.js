import { MongoMemoryServer } from "mongodb-memory-server";
import { connectDb } from "../src/db.js";

/** Starts a throwaway MongoDB, so tests and the demo need nothing installed. */
export async function startMemoryDb() {
  const mongo = await MongoMemoryServer.create();
  await connectDb(mongo.getUri("ndr"));
  return mongo;
}
