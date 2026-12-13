const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const config = require("../config");
const { User } = require("../models");
const { verifyToken, requireRole, limiter } = require("../middleware");
const { httpError } = require("../errors");
const { LEAKED_PASSWORDS } = require("../users");

const loginLimit = limiter(10, 15, "Too many login attempts. Try again in 15 minutes.", { skipSuccessfulRequests: true });
const sign = (profile, v) => jwt.sign({ ...profile, v }, config.jwtSecret, { expiresIn: "7d" });
const text = value => (typeof value === "string" ? value : "");

function checkPassword(password) {
  if (password.length < 8 || LEAKED_PASSWORDS.includes(password)) {
    throw httpError(400, "Use a password of at least 8 characters that is not a default one.");
  }
}

router.post("/login", loginLimit, async (req, res) => {
  const email = text(req.body?.email).toLowerCase().trim();
  const password = text(req.body?.password);
  const user = email && await User.findOne({ email });
  if (!user || LEAKED_PASSWORDS.includes(password) || !(await bcrypt.compare(password, user.password))) {
    throw httpError(401, "Invalid email or password");
  }
  const profile = { id: String(user._id), name: user.name, email: user.email, role: user.role };
  res.json({ token: sign(profile, user.tokenVersion || 0), user: profile });
});

router.post("/change-password", loginLimit, verifyToken, async (req, res) => {
  const user = await User.findById(req.user.id);
  const next = text(req.body?.newPassword);
  if (!(await bcrypt.compare(text(req.body?.currentPassword), user.password))) throw httpError(400, "Current password is wrong.");
  checkPassword(next);
  user.password = await bcrypt.hash(next, 10);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  res.json({ message: "Password changed.", token: sign(req.user, user.tokenVersion) });
});

router.post("/users", verifyToken, requireRole("admin"), async (req, res) => {
  const name = text(req.body?.name).trim();
  const email = text(req.body?.email).toLowerCase().trim();
  const password = text(req.body?.password);
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw httpError(400, "Name and a valid email are required.");
  checkPassword(password);
  if (await User.findOne({ email })) throw httpError(409, "That email already has an account.");
  await User.create({ name, email, password: await bcrypt.hash(password, 10), role: "faculty" });
  res.json({ message: `Faculty account created for ${name}.` });
});

module.exports = router;
