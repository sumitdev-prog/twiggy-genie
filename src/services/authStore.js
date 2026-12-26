
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "..", "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const TOKENS_FILE = path.join(DATA_DIR, "tokens.json");

fs.mkdirSync(DATA_DIR, { recursive: true });

function loadJson(file, fallback) {
  if (!fs.existsSync(file)) {
    return fallback;
  }

  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(
      `Could not load ${path.basename(file)}: ${error.message}`
    );
  }
}

function saveJson(file, data) {
  const tempFile = `${file}.tmp`;

  fs.writeFileSync(
    tempFile,
    JSON.stringify(data, null, 2),
    "utf8"
  );

  fs.renameSync(tempFile, file);
}

const savedUsers = loadJson(USERS_FILE, []);
const savedTokens = loadJson(TOKENS_FILE, {});

if (!Array.isArray(savedUsers) || !savedTokens ||
    typeof savedTokens !== "object" || Array.isArray(savedTokens)) {
  throw new Error("Invalid authentication storage files");
}

const users = new Map(
  savedUsers.map(user => [user.id, user])
);

const tokens = new Map(Object.entries(savedTokens));

const allowedDiets = ["veg", "jain", "eggetarian", "nonveg"];

function createUser(profile) {
  if (!profile || typeof profile !== "object") {
    throw new Error("A valid profile is required");
  }

  const { diet, allergens, city, budget } = profile;

  if (!allowedDiets.includes(diet)) {
    throw new Error("Invalid diet");
  }

  if (!Array.isArray(allergens)) {
    throw new Error("Allergens must be an array");
  }

  if (typeof city !== "string" || !city.trim()) {
    throw new Error("City is required");
  }

  if (
    typeof budget !== "number" ||
    !Number.isFinite(budget) ||
    budget <= 0
  ) {
    throw new Error("Budget must be a positive number");
  }

  const user = {
    id: crypto.randomUUID(),
    diet,
    allergens,
    city: city.trim(),
    budget,
    address: "",
    createdAt: new Date().toISOString()
  };

  const token = crypto.randomBytes(32).toString("hex");

  users.set(user.id, user);
  tokens.set(token, user.id);

  saveJson(USERS_FILE, Array.from(users.values()));
  saveJson(TOKENS_FILE, Object.fromEntries(tokens));

  return { user, token };
}

function getUserFromToken(token) {
  if (typeof token !== "string" || !token) {
    return null;
  }

  const userId = tokens.get(token);

  if (!userId) {
    return null;
  }

  return users.get(userId) || null;
}

module.exports = {
  createUser,
  getUserFromToken,
  users,
  tokens
};
