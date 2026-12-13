const express = require("express");
const cors = require("cors");
const multer = require("multer");
const config = require("./config");

function createApp() {
  const app = express();
  app.set("trust proxy", 1); // Render sits behind one proxy; needed for per-student rate limits.

  app.use(cors({
    origin: config.corsOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }));
  app.use(express.json({ limit: "100kb" }));

  app.get("/ping", (req, res) => res.json({ status: "ok" }));
  app.use(require("./routes/auth"));
  app.use(require("./routes/knowledge"));
  app.use(require("./routes/chat"));
  app.use(require("./routes/analytics"));

  app.use((req, res) => res.status(404).json({ error: "Not found" }));

  // Errors are answered here so they still carry CORS headers.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    let status = err.status || 500;
    let message = err.expose ? err.message : "Something went wrong on the server.";
    if (err instanceof multer.MulterError) {
      status = 400;
      message = err.code === "LIMIT_FILE_SIZE" ? `File is larger than ${config.maxFileMb} MB.` : "Invalid upload.";
    }
    if (err.name === "CastError") { status = 404; message = "Not found"; }
    if (status >= 500) console.error(err);
    res.status(status).json({ error: message, reply: message });
  });

  return app;
}

module.exports = { createApp };
