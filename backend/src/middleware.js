const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const config = require("./config");
const { User } = require("./models");

async function verifyToken(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "No token provided" });
  let decoded;
  try {
    decoded = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ error: "Session expired. Please log in again." });
  }
  const user = await User.findById(decoded.id);
  if (!user || (decoded.v || 0) !== (user.tokenVersion || 0)) {
    return res.status(401).json({ error: "Session expired. Please log in again." });
  }
  req.user = { id: String(user._id), name: user.name, email: user.email, role: user.role };
  next();
}

const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Access denied" });

// Limits are per IP address, and a whole campus can share one, so keep them generous.
const limiter = (limit, windowMinutes, message, options = {}) => rateLimit({
  ...options,
  windowMs: windowMinutes * 60 * 1000,
  limit,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: message, reply: message },
});

module.exports = { verifyToken, requireRole, limiter };
