const mongoose = require("mongoose");
const { Schema } = mongoose;

const User = mongoose.model("User", new Schema({
  name: String,
  email: { type: String, unique: true, lowercase: true, trim: true },
  password: String,
  role: { type: String, enum: ["admin", "faculty"], default: "faculty" },
  tokenVersion: { type: Number, default: 0 }, // raised on password change to end old sessions
  createdAt: { type: Date, default: Date.now },
}));

const Knowledge = mongoose.model("Knowledge", new Schema({
  type: { type: String, enum: ["document", "faq"] },
  name: String,
  content: String,
  pages: [String],
  uploadedBy: String,
  uploadedById: String,
  downloadable: { type: Boolean, default: false },
  cloudinaryUrl: String,
  cloudinaryPublicId: String,
  ocrPages: { type: Number, default: 0 },
  chunkCount: { type: Number, default: 0 },
  indexedWith: String,
  uploadedAt: { type: Date, default: Date.now },
}));

const Chunk = mongoose.model("Chunk", new Schema({
  knowledgeId: { type: Schema.Types.ObjectId, ref: "Knowledge", index: true },
  index: Number,
  page: Number,
  text: String,
  embedding: [Number],
}));

const Question = mongoose.model("Question", new Schema({
  question: String,
  answered: Boolean,
  language: String,
  feedback: { type: Number, enum: [-1, 0, 1], default: 0 },
  latencyMs: Number,
  embedding: [Number],
  askedAt: { type: Date, default: Date.now, index: true },
}));

module.exports = { User, Knowledge, Chunk, Question };
