require("dotenv").config();
const mongoose = require("mongoose");
const config = require("./src/config");
const { createApp } = require("./src/app");
const { syncUsers } = require("./src/users");
const { reindexStale } = require("./src/ingest");
const { prepareVectorDb } = require("./src/rag/vectorDb");

async function main() {
  if (!config.mongoUri) throw new Error("MONGODB_URI is not set");
  await mongoose.connect(config.mongoUri);
  console.log("Connected to MongoDB");
  await syncUsers();
  createApp().listen(config.port, () => console.log(`Backend running on port ${config.port}`));
  // Indexes documents saved by the old version. Runs after listen so deploys are not blocked.
  reindexStale().then(prepareVectorDb).catch(err => console.error("Re-index failed:", err.message));
}

main().catch(err => {
  console.error("Startup failed:", err.message);
  process.exit(1);
});
