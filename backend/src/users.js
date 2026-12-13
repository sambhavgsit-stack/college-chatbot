const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { User } = require("./models");

// These passwords were published in this repository, so they are never accepted.
const LEAKED_PASSWORDS = ["admin123", "faculty123"];

async function syncUsers() {
  const seeds = [
    { role: "admin", name: "Admin", email: process.env.ADMIN_EMAIL || "admin@college.com", password: process.env.ADMIN_PASSWORD },
    { role: "faculty", name: "Faculty", email: process.env.FACULTY_EMAIL || "faculty@college.com", password: process.env.FACULTY_PASSWORD },
  ];
  const empty = (await User.countDocuments()) === 0;

  for (const seed of seeds) {
    const usable = seed.password && seed.password.length >= 8 && !LEAKED_PASSWORDS.includes(seed.password);
    if (seed.password && !usable) console.warn(`${seed.role.toUpperCase()}_PASSWORD ignored: use at least 8 characters.`);
    const existing = await User.findOne({ email: seed.email.toLowerCase() });

    if (existing) {
      const leaked = await Promise.all(LEAKED_PASSWORDS.map(p => bcrypt.compare(p, existing.password)));
      if (!leaked.includes(true)) continue;
      if (!usable) {
        console.warn(`${existing.email} still has the old public password and cannot log in. Set ${seed.role.toUpperCase()}_PASSWORD and restart.`);
        continue;
      }
      existing.password = await bcrypt.hash(seed.password, 10);
      existing.tokenVersion = (existing.tokenVersion || 0) + 1;
      await existing.save();
      console.log(`Password replaced for ${existing.email}`);
    } else if (empty || usable) {
      const password = usable ? seed.password : crypto.randomBytes(9).toString("base64url");
      await User.create({ ...seed, password: await bcrypt.hash(password, 10) });
      console.log(usable ? `Created ${seed.email}` : `Created ${seed.email} with one-time password: ${password}`);
    }
  }
}

module.exports = { syncUsers, LEAKED_PASSWORDS };
