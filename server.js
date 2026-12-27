
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const { createUser } = require("./src/services/authStore");
const authenticate = require("./src/middleware/auth");
const { GoogleGenAI } = require("@google/genai");

const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StreamableHTTPClientTransport
} = require("@modelcontextprotocol/sdk/client/streamableHttp.js");

// ---------------- CONFIGURATION ----------------

const PORT = Number(process.env.PORT || 3000);
const MCP_URL = process.env.MCP_URL || "http://127.0.0.1:3001/mcp";

const GEMINI_MODEL =
  process.env.GEMINI_MODEL || "gemini-3.8-flash";

const GEMINI_FALLBACK_MODEL =
  process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";

if (!process.env.GEMINI_API_KEY) {
  throw new Error("GEMINI_API_KEY is missing from .env");
}

const gemini = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

const app = express();

app.use(cors({
  origin: [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://twiggy-genie-six-taupe.vercel.app"
  ]
}));

app.use(express.json({ limit: "1mb" }));

// ---------------- GEMINI FALLBACK ----------------

async function generateWithFallback(request, preferredModel = GEMINI_MODEL) {
  const models = [
    ...new Set([preferredModel, GEMINI_FALLBACK_MODEL])
  ];

  let lastError;

  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`Trying Gemini model ${model}, attempt ${attempt}`);

        const response = await gemini.models.generateContent({
          model,
          ...request
        });

        return { response, model };
      } catch (error) {
        lastError = error;

        const details = [
          error.status,
          error.code,
          error.message
        ].join(" ");

        const temporaryError =
          /\b(429|500|503|504)\b|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|overloaded/i
            .test(details);

        if (!temporaryError) {
          throw error;
        }

        console.error(`Temporary Gemini error on ${model}:`, error.message);

        if (attempt < 2) {
          await new Promise(resolve =>
            setTimeout(resolve, 1200 * attempt)
          );
        }
      }
    }
  }

  throw lastError;
}

// ---------------- DATA ----------------

function loadJson(filename) {
  const filePath = path.join(__dirname, "src", "data", filename);

  if (!fs.existsSync(filePath)) {
    throw new Error(`Dataset not found: ${filePath}`);
  }

  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

const restaurantData = loadJson("restaurants.json");
const dishData = loadJson("dishes.json");

const restaurants = Array.isArray(restaurantData)
  ? restaurantData
  : restaurantData.restaurants || [];

const dishes = Array.isArray(dishData)
  ? dishData
  : dishData.dishes || [];

if (!restaurants.length || !dishes.length) {
  throw new Error("Restaurant or dish dataset is empty or unsupported");
}


// ---------------- STORAGE ----------------

const DATA_DIR = path.join(__dirname, "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

// Persistent carts
const CARTS_FILE = path.join(DATA_DIR, "carts.json");
const CARTS_TEMP_FILE = `${CARTS_FILE}.tmp`;

let savedCarts = [];

if (fs.existsSync(CARTS_FILE)) {
  try {
    savedCarts = JSON.parse(fs.readFileSync(CARTS_FILE, "utf8"));

    if (!Array.isArray(savedCarts)) {
      throw new Error("carts.json must contain an array");
    }

    if (savedCarts.some(cart =>
      !cart || !cart.id || !cart.userId || !Array.isArray(cart.items)
    )) {
      throw new Error("Invalid cart data");
    }
  } catch (error) {
    throw new Error(`Could not load saved carts: ${error.message}`);
  }
}

const carts = new Map(savedCarts.map(cart => [cart.id, cart]));

function saveCarts() {
  const data = JSON.stringify(Array.from(carts.values()), null, 2);
  fs.writeFileSync(CARTS_TEMP_FILE, data, "utf8");
  fs.renameSync(CARTS_TEMP_FILE, CARTS_FILE);
}

// Permanent order storage
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");
const ORDERS_TEMP_FILE = `${ORDERS_FILE}.tmp`;

fs.mkdirSync(path.dirname(ORDERS_FILE), { recursive: true });

let savedOrders = [];

if (fs.existsSync(ORDERS_FILE)) {
  try {
    savedOrders = JSON.parse(
      fs.readFileSync(ORDERS_FILE, "utf8")
    );

    if (!Array.isArray(savedOrders)) {
      throw new Error("orders.json must contain an array");
    }

    if (savedOrders.some(order =>
      !order || !order.id || !order.userId
    )) {
      throw new Error("Invalid order data found");
    }
  } catch (error) {
    throw new Error(
      `Could not load saved orders: ${error.message}`
    );
  }
}

const orders = new Map(savedOrders.map(order => [order.id, order]));

function saveOrders() {
  const data = JSON.stringify(Array.from(orders.values()), null, 2);
  fs.writeFileSync(ORDERS_TEMP_FILE, data, "utf8");
  fs.renameSync(ORDERS_TEMP_FILE, ORDERS_FILE);
}

const confirmations = new Map();


const ORDER_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED"
];

const HIGH_VALUE_LIMIT = 2000;
const CONFIRMATION_VALIDITY = 10 * 60 * 1000;

// ---------------- HELPERS ----------------

function getUserId(user) {
  return user?.id || user?.userId || user?.sub || user?.tokenId;
}

function normalizeAllergens(allergens) {
  if (Array.isArray(allergens)) {
    return allergens
      .map(value => String(value).trim().toLowerCase())
      .filter(Boolean);
  }

  if (typeof allergens === "string") {
    return allergens
      .split(/[,;]/)
      .map(value => value.trim().toLowerCase())
      .filter(Boolean);
  }

  return [];
}

function getRestaurant(id) {
  return restaurants.find(item =>
    String(item.id) === String(id)
  );
}

function getDish(id) {
  return dishes.find(item =>
    String(item.id) === String(id)
  );
}

function getDishPrice(dish) {
  return Number(dish.price ?? dish.cost ?? dish.amount ?? 0);
}

function getDishRestaurantId(dish) {
  return dish.restaurant_id ?? dish.restaurantId;
}

function isRestaurantOpen(restaurant) {
  return restaurant.is_open !== false &&
    restaurant.isOpen !== false;
}

function checkDishRestrictions(user, dish) {
  const diet = String(user.diet || "")
    .trim()
    .toLowerCase();

  const vegType = String(
    dish.veg_type || dish.diet || "unknown"
  ).toLowerCase();

  if (diet === "veg" && vegType !== "veg") {
    return "This dish does not match your vegetarian preference.";
  }

  if (
    diet === "jain" &&
    (vegType !== "veg" || dish.jain_friendly !== true)
  ) {
    return "This dish is not marked as Jain-friendly.";
  }

  if (
    diet === "eggetarian" &&
    !["veg", "egg", "eggetarian"].includes(vegType)
  ) {
    return "This dish does not match your eggetarian preference.";
  }

  const userAllergens = normalizeAllergens(user.allergens);
  const dishAllergens = normalizeAllergens(dish.allergens);

  const matched = userAllergens.filter(allergen =>
    dishAllergens.includes(allergen)
  );

  if (matched.length) {
    return `Allergen warning: ${matched.join(", ")}`;
  }

  return null;
}

function calculateTotal(cart) {
  return cart.items.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );
}

function getCartSnapshot(cart) {
  return {
    cartId: cart.id,
    items: cart.items,
    total: calculateTotal(cart),
    currency: "INR"
  };
}

function getOwnedCart(cartId, userId) {
  const cart = carts.get(cartId);

  if (!cart || cart.userId !== userId) {
    return null;
  }

  return cart;
}

function invalidateCartConfirmations(cartId) {
  for (const [id, confirmation] of confirmations) {
    if (confirmation.cartId === cartId) {
      confirmations.delete(id);
    }
  }
}

function publicRestaurant(restaurant) {
  return {
    id: restaurant.id,
    name: restaurant.name,
    city: restaurant.city,
    cuisine: restaurant.cuisine,
    rating: restaurant.rating,
    is_open: isRestaurantOpen(restaurant),
    address: restaurant.address
  };
}

// ---------------- ORDER CREATION HELPER ----------------

function placeOrderForUser({
  cartId,
  confirmationId,
  userId,
  highValueConfirmed = false
}) {
  const cart = getOwnedCart(cartId, userId);
  const confirmation = confirmations.get(confirmationId);

  if (!cart || !confirmation) {
    return {
      status: 400,
      body: {
        error: "Valid cart and order confirmation are required"
      }
    };
  }

  if (
    confirmation.userId !== userId ||
    confirmation.cartId !== cartId ||
    confirmation.used ||
    confirmation.expiresAt < Date.now()
  ) {
    return {
      status: 400,
      body: {
        error: "Confirmation is invalid or expired. Preview the order again."
      }
    };
  }

  if (
    confirmation.snapshot !== JSON.stringify(cart.items) ||
    confirmation.total !== calculateTotal(cart)
  ) {
    return {
      status: 400,
      body: {
        error: "Cart changed after preview. Please preview again."
      }
    };
  }

  if (
    confirmation.total > HIGH_VALUE_LIMIT &&
    highValueConfirmed !== true
  ) {
    return {
      status: 400,
      body: {
        error: "Extra confirmation is required for this high-value order."
      }
    };
  }

  const restaurant = getRestaurant(cart.items[0]?.restaurantId);

  if (!restaurant || !isRestaurantOpen(restaurant)) {
    return {
      status: 400,
      body: {
        error: "Restaurant is currently unavailable"
      }
    };
  }

  // Mark confirmation used before creating the order.
  confirmation.used = true;

  const order = {
    id: crypto.randomUUID(),
    userId,
    restaurant: publicRestaurant(restaurant),
    items: cart.items.map(item => ({ ...item })),
    total: calculateTotal(cart),
    currency: "INR",
    status: "PLACED",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  orders.set(order.id, order);
  saveOrders();
  carts.delete(cartId);
  saveCarts();

  return {
    status: 201,
    body: {
      message: "Order placed successfully",
      order
    }
  };
}

// ---------------- HEALTH ----------------

app.get("/api/health", (req, res) => {
  res.json({
    status: "healthy",
    restaurants: restaurants.length,
    dishes: dishes.length,
    gemini: Boolean(process.env.GEMINI_API_KEY),
    mcp: MCP_URL
  });
});

// ---------------- USER TOKEN ----------------

app.post("/api/eval/token", async (req, res) => {
  try {
    const user = await createUser(req.body || {});
    res.status(201).json(user);
  } catch (error) {
    console.error("User creation failed:", error.message);

    res.status(400).json({
      error: error.message || "Could not create user"
    });
  }
});

// ---------------- RESTAURANTS ----------------

app.get("/api/restaurants", authenticate, (req, res) => {
  const { city, cuisine, minRating, maxPrice, veg } = req.query;

  let result = restaurants;

  if (city) {
    result = result.filter(item =>
      String(item.city || "").toLowerCase() ===
      String(city).toLowerCase()
    );
  }

  if (cuisine) {
    result = result.filter(item =>
      String(item.cuisine || "").toLowerCase()
        .includes(String(cuisine).toLowerCase())
    );
  }

  if (minRating !== undefined) {
    result = result.filter(item =>
      Number(item.rating || 0) >= Number(minRating)
    );
  }

  if (maxPrice !== undefined) {
    const restaurantIds = new Set(
      dishes
        .filter(item => getDishPrice(item) <= Number(maxPrice))
        .map(getDishRestaurantId)
    );

    result = result.filter(item =>
      restaurantIds.has(item.id)
    );
  }

  if (veg === "true") {
    const restaurantIds = new Set(
      dishes
        .filter(item => item.veg_type === "veg")
        .map(getDishRestaurantId)
    );

    result = result.filter(item =>
      restaurantIds.has(item.id)
    );
  }

  res.json({
    restaurants: result.map(publicRestaurant),
    count: result.length
  });
});

// ---------------- REAL DATASET DISH SEARCH ----------------

app.get("/api/dishes/search", authenticate, (req, res) => {
  const {
    query = "",
    city,
    veg,
    maxPrice,
    restaurantId
  } = req.query;

  const searchText = String(query).trim().toLowerCase();

  if (!searchText) {
    return res.status(400).json({
      error: "A dish search query is required"
    });
  }

  const searchWords = searchText
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let matches = dishes.filter(dish => {
    const dishName = String(dish.name || "").toLowerCase();
    const normalizedName = dishName.replace(/[^\w\s]/g, " ");

    // Match all meaningful query words against the real dish name.
    const nameMatches = searchWords.every(word =>
      normalizedName.includes(word)
    );

    if (!nameMatches) return false;

    const restaurant = getRestaurant(getDishRestaurantId(dish));
    if (!restaurant) return false;

    if (city &&
      String(restaurant.city || "").toLowerCase() !==
      String(city).toLowerCase()) {
      return false;
    }

    if (restaurantId &&
      String(getDishRestaurantId(dish)) !== String(restaurantId)) {
      return false;
    }

    if (veg === "true" && dish.veg_type !== "veg") {
      return false;
    }

    if (maxPrice !== undefined &&
      getDishPrice(dish) > Number(maxPrice)) {
      return false;
    }

    return true;
  });

  matches = matches.slice(0, 30);

  res.json({
    count: matches.length,
    dishes: matches.map(dish => {
      const restaurant = getRestaurant(getDishRestaurantId(dish));

      return {
        id: dish.id,
        name: dish.name,
        price: getDishPrice(dish),
        veg_type: dish.veg_type,
        jain_friendly: dish.jain_friendly,
        allergens: dish.allergens || [],
        rating: dish.rating,
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        city: restaurant.city,
        restaurantOpen: isRestaurantOpen(restaurant)
      };
    })
  });
});

// ---------------- RESTAURANT MENU ----------------

app.get("/api/restaurants/:id/menu", authenticate, (req, res) => {
  const restaurant = getRestaurant(req.params.id);

  if (!restaurant) {
    return res.status(404).json({
      error: "Restaurant not found"
    });
  }

  const menu = dishes.filter(item =>
    String(getDishRestaurantId(item)) === String(restaurant.id)
  );

  res.json({
    restaurant: publicRestaurant(restaurant),
    menu,
    count: menu.length
  });
});

// ---------------- CART ----------------

app.post("/api/cart", authenticate, (req, res) => {
  const userId = getUserId(req.user);

  if (!userId) {
    return res.status(401).json({
      error: "Authenticated user ID is missing"
    });
  }

  const cart = {
    id: crypto.randomUUID(),
    userId,
    items: [],
    createdAt: new Date().toISOString()
  };

  carts.set(cart.id, cart);
  saveCarts();

  res.status(201).json(getCartSnapshot(cart));
});

app.get("/api/cart/:cartId", authenticate, (req, res) => {
  const cart = getOwnedCart(req.params.cartId, getUserId(req.user));

  if (!cart) {
    return res.status(404).json({
      error: "Cart not found"
    });
  }

  res.json(getCartSnapshot(cart));
});

app.post("/api/cart/:cartId/items", authenticate, (req, res) => {
  const cart = getOwnedCart(req.params.cartId, getUserId(req.user));

  if (!cart) {
    return res.status(404).json({
      error: "Cart not found"
    });
  }

  const { dishId, quantity = 1 } = req.body || {};

  if (
    typeof dishId !== "string" ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 50
  ) {
    return res.status(400).json({
      error: "Valid dishId and quantity (1-50) are required"
    });
  }

  const dish = getDish(dishId);

  if (!dish) {
    return res.status(404).json({
      error: "Dish not found"
    });
  }

  const restaurantId = getDishRestaurantId(dish);
  const restaurant = getRestaurant(restaurantId);

  if (!restaurant) {
    return res.status(400).json({
      error: "Restaurant for this dish was not found"
    });
  }

  if (!isRestaurantOpen(restaurant)) {
    return res.status(400).json({
      error: "This restaurant is currently closed"
    });
  }

  const restriction = checkDishRestrictions(req.user, dish);

  if (restriction) {
    return res.status(400).json({
      error: restriction
    });
  }

  if (
    cart.items.length &&
    String(cart.items[0].restaurantId) !== String(restaurantId)
  ) {
    return res.status(400).json({
      error: "A cart can contain dishes from only one restaurant"
    });
  }

  const price = getDishPrice(dish);

  if (!Number.isFinite(price) || price <= 0) {
    return res.status(400).json({
      error: "Dish has an invalid price"
    });
  }

  const existing = cart.items.find(item =>
    String(item.dishId) === String(dishId)
  );

  if (existing) {
    existing.quantity += quantity;
  } else {
    cart.items.push({
      dishId: dish.id,
      name: dish.name,
      price,
      quantity,
      restaurantId
    });
  }

  invalidateCartConfirmations(cart.id);
saveCarts();

res.json(getCartSnapshot(cart));
});

app.delete(
  "/api/cart/:cartId/items/:dishId",
  authenticate,
  (req, res) => {
    const cart = getOwnedCart(
      req.params.cartId,
      getUserId(req.user)
    );

    if (!cart) {
      return res.status(404).json({
        error: "Cart not found"
      });
    }

    cart.items = cart.items.filter(item =>
      String(item.dishId) !== String(req.params.dishId)
    );

    invalidateCartConfirmations(cart.id);
    saveCarts();

    res.json(getCartSnapshot(cart));
  }
);

// ---------------- ORDER PREVIEW ----------------

app.post("/api/orders/preview", authenticate, (req, res) => {
  const { cartId } = req.body || {};

  const cart = getOwnedCart(cartId, getUserId(req.user));

  if (!cart) {
    return res.status(404).json({
      error: "Cart not found"
    });
  }

  if (!cart.items.length) {
    return res.status(400).json({
      error: "Cart is empty"
    });
  }

  const restaurant = getRestaurant(cart.items[0].restaurantId);

  if (!restaurant || !isRestaurantOpen(restaurant)) {
    return res.status(400).json({
      error: "Restaurant is currently unavailable"
    });
  }

  for (const item of cart.items) {
    const dish = getDish(item.dishId);

    if (!dish) {
      return res.status(400).json({
        error: `Dish ${item.dishId} is no longer available`
      });
    }

    const restriction = checkDishRestrictions(req.user, dish);

    if (restriction) {
      return res.status(400).json({
        error: `${item.name}: ${restriction}`
      });
    }
  }

  invalidateCartConfirmations(cart.id);

  const confirmationId = crypto.randomUUID();
  const total = calculateTotal(cart);

  confirmations.set(confirmationId, {
    cartId: cart.id,
    userId: getUserId(req.user),
    total,
    snapshot: JSON.stringify(cart.items),
    expiresAt: Date.now() + CONFIRMATION_VALIDITY,
    used: false
  });

  res.json({
    restaurant: publicRestaurant(restaurant),
    ...getCartSnapshot(cart),
    confirmationId,
    expiresInMinutes: 10,
    requiresExtraConfirmation: total > HIGH_VALUE_LIMIT,
    message: "Please review and confirm before placing the order."
  });
});

// ---------------- PLACE ORDER ----------------

app.post("/api/orders", authenticate, (req, res) => {
  const {
    cartId,
    confirmationId,
    highValueConfirmed = false
  } = req.body || {};

  const result = placeOrderForUser({
    cartId,
    confirmationId,
    userId: getUserId(req.user),
    highValueConfirmed
  });

  res.status(result.status).json(result.body);
});

// ---------------- TRACK ORDER ----------------

app.get("/api/orders/:orderId", authenticate, (req, res) => {
  const order = orders.get(req.params.orderId);

  if (!order || order.userId !== getUserId(req.user)) {
    return res.status(404).json({
      error: "Order not found"
    });
  }

  res.json({ order });
});

// ---------------- ADVANCE ORDER STATUS ----------------

app.post("/api/orders/:orderId/advance", authenticate, (req, res) => {
  const order = orders.get(req.params.orderId);

  if (!order || order.userId !== getUserId(req.user)) {
    return res.status(404).json({
      error: "Order not found"
    });
  }

  const currentIndex = ORDER_STATUSES.indexOf(order.status);

  if (currentIndex < 0 || currentIndex >= ORDER_STATUSES.length - 1) {
    return res.status(400).json({
      error: "Order cannot advance further"
    });
  }

  order.status = ORDER_STATUSES[currentIndex + 1];
  order.updatedAt = new Date().toISOString();
  saveOrders();

  res.json({ order });
});

// ---------------- CANCEL ORDER ----------------

app.post("/api/orders/:orderId/cancel", authenticate, (req, res) => {
  const order = orders.get(req.params.orderId);

  if (!order || order.userId !== getUserId(req.user)) {
    return res.status(404).json({
      error: "Order not found"
    });
  }

  if (!["PLACED", "ACCEPTED"].includes(order.status)) {
    return res.status(400).json({
      error: "This order can no longer be cancelled"
    });
  }

  order.status = "CANCELLED";
  order.updatedAt = new Date().toISOString();
  saveOrders();

  res.json({
    message: "Order cancelled successfully",
    order
  });
});

// ---------------- MCP HELPERS ----------------

function extractMcpText(result) {
  if (!result || !Array.isArray(result.content)) {
    return JSON.stringify(result || {});
  }

  return result.content
    .filter(item => item.type === "text")
    .map(item => item.text)
    .join("\n");
}

function parseMcpResult(result) {
  const textValue = extractMcpText(result);

  try {
    return JSON.parse(textValue);
  } catch {
    return { message: textValue };
  }
}

async function connectMcp(token) {
  const client = new Client({
    name: "twiggy-genie-api",
    version: "1.0.0"
  });

  const transport = new StreamableHTTPClientTransport(
    new URL(MCP_URL),
    {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    }
  );

  await client.connect(transport);

  return client;
}

// ---------------- AI CHAT ----------------

app.post("/api/assistant/chat", authenticate, async (req, res) => {
  let mcpClient;

  try {
    const {
      message,
      history = [],
      cartId
    } = req.body || {};

    const userId = getUserId(req.user);
    const token = String(
      req.headers.authorization || ""
    ).replace(/^Bearer\s+/i, "");

    if (!userId || !token) {
      return res.status(401).json({
        error: "Authentication is required"
      });
    }

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "A message is required"
      });
    }

    const activeCart = cartId
      ? getOwnedCart(cartId, userId)
      : null;

    if (cartId && !activeCart) {
      return res.status(404).json({
        error: "Active cart not found. Please refresh the page."
      });
    }

    const activeCartSnapshot = activeCart
      ? getCartSnapshot(activeCart)
      : null;

    // Detect explicit user confirmation.
    const normalizedMessage = message.trim().toLowerCase();
    
    const explicitConfirmation =
  /^(yes|yeah|yep|sure|okay|ok)[.! ]*$/i.test(normalizedMessage) ||
  /^(?:(?:yes|yeah|yep|sure|okay|ok)[, ]+)?(?:please )?(?:confirm(?: and place)?(?: my)? order|place (?:my )?order(?: now)?|go ahead(?: and place (?:my )?order)?|proceed(?: with (?:my )?order)?)[.! ]*$/i
    .test(normalizedMessage);
    
    const highValueConfirmation =
      /\b(yes|confirm|confirmed|approve|approved|proceed|go ahead)\b/i
        .test(normalizedMessage) &&
      /\b(high value|extra confirmation|additional confirmation|extra approval|above 2000|over 2000)\b/i
        .test(normalizedMessage);

    // A valid pending confirmation is required.
    const pendingConfirmation = activeCart
      ? [...confirmations.entries()]
          .reverse()
          .find(([id, item]) =>
            item.cartId === activeCart.id &&
            item.userId === userId &&
            !item.used &&
            item.expiresAt > Date.now()
          )
      : null;

    // Direct checkout avoids an unnecessary second Gemini tool round.
    if (explicitConfirmation && pendingConfirmation) {
      const [confirmationId, confirmation] = pendingConfirmation;

      if (
        confirmation.total > HIGH_VALUE_LIMIT &&
        !highValueConfirmation
      ) {
        return res.json({
          reply:
            "This order is above ₹2,000. Please explicitly confirm the high-value order before I place it.",
          orderPlaced: false,
          requiresExtraConfirmation: true
        });
      }

      const result = placeOrderForUser({
        cartId: activeCart.id,
        confirmationId,
        userId,
        highValueConfirmed: highValueConfirmation
      });

      if (result.status !== 201) {
        return res.status(result.status).json({
          reply: result.body.error,
          orderPlaced: false
        });
      }

      console.log("Order placed through explicit AI confirmation.");

      return res.json({
        reply:
          `Your order has been placed successfully! Order ID: ${result.body.order.id}. Total: ₹${result.body.order.total}. Status: ${result.body.order.status}.`,
        orderPlaced: true,
        order: result.body.order,
        cart: null
      });
    }

    // ---------------- MCP CONNECTION ----------------

    mcpClient = await connectMcp(token);

    const toolList = await mcpClient.listTools();
    const mcpTools = toolList.tools || [];

    console.log("MCP tools available:", mcpTools.length);

    
const allowedTools = new Set([
  "search_dishes",
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order"
]);


    const geminiTools = mcpTools
      .filter(tool => allowedTools.has(tool.name))
      .map(tool => ({
        name: tool.name,
        description: tool.description || "",
        parameters: tool.inputSchema
      }));

    const systemInstruction = `
You are Twiggy Genie, a helpful AI food ordering assistant.

User profile:
- Diet: ${req.user.diet || "not specified"}
- Allergens: ${JSON.stringify(req.user.allergens || [])}
- City: ${req.user.city || "not specified"}
- Budget: ${req.user.budget || "not specified"}

Active cart:
${JSON.stringify(activeCartSnapshot || "No active cart")}

Important rules:

1. Always use search_dishes to find real dishes before recommending or adding dishes.
2. Never invent dish IDs, restaurant IDs, prices, restaurant names or availability.
3. Use search_restaurants to find restaurants and get_menu to inspect a restaurant's menu.
4. When the user requests a dish by name, search the real catalog first.
5. If multiple variants match, show their actual names, restaurants and prices and ask the user which one they want.
6. Only add a dish when the user clearly asks to add it.
7. Only use a dish ID returned by search_dishes or get_menu.
8. Check restaurantOpen and respect the user's dietary and allergen restrictions.
9. Use the active cart ID for cart operations.
10. Never add the same dish twice in one request.
11. If the dish is already in the cart, explain that before adding it again.
12. Use preview_order when the user asks to checkout or review the order.
13. After previewing, show the actual items and total, then ask for confirmation.
14. Never call place_order without clear user confirmation.
15. When the user asks to track an existing order, use track_order.
16. When the user asks to cancel an order, use cancel_order.
17. Never invent an order ID or order status.
18. Only report tracking information returned by track_order.
19. Explain clearly if an order cannot be cancelled because its status does not permit cancellation.
20. For track_order and cancel_order, use the exact order ID supplied by the user.
21. Tracking and cancellation do not require an active cart.
22. Never ask the user to create a new cart just to track an existing order.
`;

  
    const safeHistory = Array.isArray(history)
      ? history.slice(-12)
      : [];

    const contents = safeHistory
      .filter(item =>
        item &&
        typeof item.text === "string" &&
        ["user", "assistant", "model"].includes(item.role)
      )
      .map(item => ({
        role: item.role === "assistant" ? "model" : item.role,
        parts: [{ text: item.text }]
      }));

    contents.push({
      role: "user",
      parts: [{ text: message }]
    });

    let currentContents = contents;
    let finalReply = "";
    let totalToolCalls = 0;

    const addedDishIdsThisRequest = new Set();

    // ---------------- GEMINI TOOL LOOP ----------------

    for (let turn = 0; turn < 5; turn++) {
      const request = {
        contents: currentContents,
        config: {
          systemInstruction,
          temperature: 0.4,
          tools: geminiTools.length
            ? [{ functionDeclarations: geminiTools }]
            : []
        }
      };

      const generated = await generateWithFallback(request);
      const response = generated.response;

      const candidate = response.candidates?.[0];
      const parts = candidate?.content?.parts || [];

      const functionCalls = parts.filter(part =>
        part.functionCall
      );

      const textParts = parts
        .filter(part => typeof part.text === "string")
        .map(part => part.text);

      if (!functionCalls.length) {
        finalReply = textParts.join("\n").trim();
        break;
      }

      // Keep Gemini's function-call message in the conversation.
      currentContents.push(candidate.content);

      const functionResponses = [];

      for (const part of functionCalls) {
        const call = part.functionCall;
        const toolName = call.name;
        const args = { ...(call.args || {}) };

        totalToolCalls++;

        if (totalToolCalls > 8) {
          functionResponses.push({
            functionResponse: {
              name: toolName,
              response: {
                error: "Tool call limit reached. Please continue with a simpler request."
              }
            }
          });

          break;
        }

        if (!allowedTools.has(toolName)) {
          functionResponses.push({
            functionResponse: {
              name: toolName,
              response: {
                error: "This tool is not allowed."
              }
            }
          });

          continue;
        }

        // Always use the authenticated user's active cart.
        
        // Cart tools require the authenticated user's active cart.
        if (
          [
            "add_to_cart",
            "view_cart",
            "preview_order",
            "place_order"
          ].includes(toolName)
        ) {
          if (!activeCart) {
            functionResponses.push({
              functionResponse: {
                name: toolName,
                response: {
                  error: "There is no active cart. Create a cart first."
                }
              }
            });

            continue;
          }

          args.cartId = activeCart.id;
        }

        // Tracking and cancellation use orderId, not cartId.
        if (toolName === "track_order" || toolName === "cancel_order") {
          if (!args.orderId) {
            functionResponses.push({
              functionResponse: {
                name: toolName,
                response: {
                  error: "Please provide a valid order ID."
                }
              }
            });

            continue;
          }

          args.orderId = String(args.orderId).trim();
        }


        // Prevent duplicate tool calls for the same dish in one AI request.
        if (toolName === "add_to_cart") {
          const dishKey = String(args.dishId || "");

          if (!dishKey || !Number.isInteger(Number(args.quantity || 1))) {
            functionResponses.push({
              functionResponse: {
                name: toolName,
                response: {
                  error: "Invalid dish ID or quantity."
                }
              }
            });

            continue;
          }

          if (addedDishIdsThisRequest.has(dishKey)) {
            functionResponses.push({
              functionResponse: {
                name: toolName,
                response: {
                  error: "This dish was already added during this request. Do not add it again."
                }
              }
            });

            continue;
          }

          // Record only after a successful tool call.
          try {
            const result = await mcpClient.callTool({
              name: toolName,
              arguments: args
            });

            if (result.isError) {
              functionResponses.push({
                functionResponse: {
                  name: toolName,
                  response: {
                    error: extractMcpText(result)
                  }
                }
              });

              continue;
            }

            addedDishIdsThisRequest.add(dishKey);

            functionResponses.push({
              functionResponse: {
                name: toolName,
                response: parseMcpResult(result)
              }
            });

            continue;
          } catch (error) {
            console.error(`MCP ${toolName} failed:`, error.message);

            functionResponses.push({
              functionResponse: {
                name: toolName,
                response: {
                  error: error.message
                }
              }
            });

            continue;
          }
        }

        // Do not let Gemini place orders without explicit confirmation.
        if (toolName === "place_order") {
          functionResponses.push({
            functionResponse: {
              name: toolName,
              response: {
                error: "Do not place the order yet. Ask the user for explicit confirmation first."
              }
            }
          });

          continue;
        }

        try {
          const result = await mcpClient.callTool({
            name: toolName,
            arguments: args
          });

          functionResponses.push({
            functionResponse: {
              name: toolName,
              response: result.isError
                ? { error: extractMcpText(result) }
                : parseMcpResult(result)
            }
          });
        } catch (error) {
          console.error(`MCP ${toolName} failed:`, error.message);

          functionResponses.push({
            functionResponse: {
              name: toolName,
              response: {
                error: error.message
              }
            }
          });
        }
      }

      currentContents.push({
        role: "user",
        parts: functionResponses
      });
    }

    if (!finalReply) {
      finalReply =
        "I processed your request, but could not generate a final response. Please try again.";
    }

    const updatedCart = activeCart
      ? carts.has(activeCart.id)
        ? getCartSnapshot(activeCart)
        : null
      : null;

    res.json({
      reply: finalReply,
      cart: updatedCart,
      toolCalls: totalToolCalls
    });

  } catch (error) {
    console.error("AI chat error:", error);

    res.status(500).json({
      error: "AI assistant encountered an error.",
      details: error.message
    });

  } finally {
    if (mcpClient) {
      try {
        await mcpClient.close();
      } catch (error) {
        console.error("MCP close error:", error.message);
      }
    }
  }
});

// ---------------- UNKNOWN API ROUTE ----------------

app.use("/api", (req, res) => {
  res.status(404).json({
    error: "API endpoint not found"
  });
});

// ---------------- ERROR HANDLER ----------------

app.use((error, req, res, next) => {
  console.error("Server error:", error.message);

  if (res.headersSent) {
    return next(error);
  }

  res.status(500).json({
    error: "Internal server error"
  });
});

// ---------------- START SERVER ----------------

app.listen(PORT, () => {
  console.log(`Twiggy Genie API running at http://localhost:${PORT}`);
  console.log(`Gemini model: ${GEMINI_MODEL}`);
  console.log(`MCP endpoint: ${MCP_URL}`);
  console.log(`Restaurants loaded: ${restaurants.length}`);
  console.log(`Dishes loaded: ${dishes.length}`);
});
