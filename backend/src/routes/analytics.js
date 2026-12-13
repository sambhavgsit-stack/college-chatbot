const router = require("express").Router();
const { Question } = require("../models");
const { verifyToken, requireRole } = require("../middleware");
const { summarise } = require("../analytics");

router.get("/analytics", verifyToken, requireRole("admin", "faculty"), async (req, res) => {
  const recent = await Question.find().sort({ askedAt: -1 }).limit(2000).lean();
  const total = await Question.countDocuments();
  res.json({ ...summarise(recent), totalQuestions: total });
});

module.exports = router;
