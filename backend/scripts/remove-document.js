// Removes uploaded documents from the database, the search index and Cloudinary.
//   node scripts/remove-document.js biodata          (only lists what matches)
//   node scripts/remove-document.js biodata --yes    (deletes them)
require("dotenv").config();
const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;

async function main() {
  const [term, flag] = process.argv.slice(2);
  if (!term || term.startsWith("--")) throw new Error("Give part of the file name, e.g. biodata");
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set (put it in .env)");
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  await mongoose.connect(process.env.MONGODB_URI);
  const { Knowledge, Chunk } = require("../src/models");

  const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const items = await Knowledge.find({ name: pattern });
  console.log(`Database "${mongoose.connection.name}": ${items.length} match(es) for "${term}"`);

  for (const item of items) {
    console.log(`- ${item.name} (uploaded by ${item.uploadedBy}${item.cloudinaryPublicId ? ", also in Cloudinary" : ""})`);
    if (flag !== "--yes") continue;
    // Cloudinary first: if it fails, the record stays so the script can be run again.
    if (item.cloudinaryPublicId) {
      const { result } = await cloudinary.uploader.destroy(item.cloudinaryPublicId, { resource_type: "raw", invalidate: true });
      if (!["ok", "not found"].includes(result)) throw new Error(`Cloudinary said: ${result}`);
    }
    await Chunk.deleteMany({ knowledgeId: item._id });
    await item.deleteOne();
    console.log("  deleted");
  }
  if (items.length && flag !== "--yes") console.log("Nothing deleted. Run again with --yes to delete these.");
}

main()
  .catch(err => { console.error(err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
