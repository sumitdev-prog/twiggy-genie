
const express = require("express");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const {
  StreamableHTTPServerTransport
} = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const { z } = require("zod");
const crypto = require("crypto");

const PORT = process.env.PORT || 3001;
const API_URL = process.env.API_URL || "http://localhost:3000";

const app = express();
app.use(express.json());

const transports = new Map();

async function apiRequest(path, token, method = "GET", body) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || data.message || `API error ${response.status}`);
  }

  return data;
}

function createMcpServer(token) {
  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0"
  });

  server.registerTool("search_dishes", {
    title: "Search dishes in the real catalog",
    description:
      "Search the actual Twiggy Genie dish dataset by dish name. Always use this tool before adding a dish. Returns real dish IDs, prices, restaurant names and availability.",
    inputSchema: {
      query: z.string(),
      city: z.string().optional(),
      veg: z.boolean().optional(),
      maxPrice: z.number().optional(),
      restaurantId: z.string().optional()
    }
  }, async ({ query, city, veg, maxPrice, restaurantId }) => {
    const params = new URLSearchParams({ query });

    if (city) params.set("city", city);
    if (veg !== undefined) params.set("veg", String(veg));
    if (maxPrice !== undefined) {
      params.set("maxPrice", String(maxPrice));
    }
    if (restaurantId) params.set("restaurantId", restaurantId);

    const result = await apiRequest(
      `/api/dishes/search?${params.toString()}`,
      token
    );

    return {
      content: [{
        type: "text",
        text: JSON.stringify(result)
      }]
    };
  });


  server.registerTool("search_restaurants", {
    title: "Search restaurants",
    description: "Search restaurants by city, cuisine, rating and price.",
    inputSchema: {
      city: z.string().optional(),
      cuisine: z.string().optional(),
      minRating: z.number().optional(),
      maxPrice: z.number().optional()
    }
  }, async (args) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(args)) {
      if (value !== undefined) params.set(key, String(value));
    }
    const result = await apiRequest(`/api/restaurants?${params}`, token);
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  });

  server.registerTool("get_menu", {
    title: "Get restaurant menu",
    description: "Get dishes available at a restaurant.",
    inputSchema: { restaurantId: z.string() }
  }, async ({ restaurantId }) => {
    const result = await apiRequest(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu`, token
    );
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  });

  server.registerTool("add_to_cart", {
    title: "Add dish to cart",
    description: "Add a dish to the authenticated user's cart.",
    inputSchema: {
      cartId: z.string(),
      dishId: z.string(),
      quantity: z.number().int().min(1).max(50)
    }
  }, async ({ cartId, dishId, quantity }) => {
    const result = await apiRequest(
      `/api/cart/${encodeURIComponent(cartId)}/items`,
      token,
      "POST",
      { dishId, quantity }
    );
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  });

  server.registerTool("view_cart", {
    title: "View cart",
    description: "View the authenticated user's cart.",
    inputSchema: { cartId: z.string() }
  }, async ({ cartId }) => {
    const result = await apiRequest(
      `/api/cart/${encodeURIComponent(cartId)}`, token
    );
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  });

  server.registerTool("preview_order", {
    title: "Preview order",
    description: "Create an order preview and confirmation ID.",
    inputSchema: { cartId: z.string() }
  }, async ({ cartId }) => {
    const result = await apiRequest(
      "/api/orders/preview", token, "POST", { cartId }
    );
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  });

  server.registerTool("place_order", {
    title: "Place order",
    description: "Place an order using a valid confirmation ID. Require explicit user confirmation before calling.",
    inputSchema: {
      cartId: z.string(),
      confirmationId: z.string(),
      highValueConfirmed: z.boolean().optional()
    }
  }, async ({ cartId, confirmationId, highValueConfirmed = false }) => {
    const result = await apiRequest(
      "/api/orders",
      token,
      "POST",
      { cartId, confirmationId, highValueConfirmed }
    );
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  });

  server.registerTool("track_order", {
    title: "Track order",
    description: "Get the current status of an order.",
    inputSchema: { orderId: z.string() }
  }, async ({ orderId }) => {
    const result = await apiRequest(
      `/api/orders/${encodeURIComponent(orderId)}`, token
    );
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  });

  server.registerTool("cancel_order", {
    title: "Cancel order",
    description: "Cancel an eligible order.",
    inputSchema: { orderId: z.string() }
  }, async ({ orderId }) => {
    const result = await apiRequest(
      `/api/orders/${encodeURIComponent(orderId)}/cancel`,
      token,
      "POST",
      {}
    );
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  });

  return server;
}

app.post("/mcp", async (req, res) => {
  const authorization = req.headers.authorization || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";

  if (!token) {
    return res.status(401).json({ error: "Bearer token required" });
  }

  const sessionId = req.headers["mcp-session-id"];
  let transport;

  try {
    if (sessionId && transports.has(sessionId)) {
      transport = transports.get(sessionId);
      return await transport.handleRequest(req, res, req.body);
    }

    if (sessionId) {
      return res.status(404).json({ error: "MCP session not found" });
    }

    const server = createMcpServer(token);

    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => crypto.randomUUID()
    });

    transport.onclose = () => {
      if (transport.sessionId) {
        transports.delete(transport.sessionId);
      }
    };

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);

    if (transport.sessionId) {
      transports.set(transport.sessionId, transport);
    }
  } catch (error) {
    console.error("MCP error:", error.message);
    if (!res.headersSent) {
      res.status(500).json({ error: "MCP request failed" });
    }
  }
});

app.get("/mcp", (req, res) => {
  res.status(405).set("Allow", "POST").send("Use MCP POST requests.");
});

app.delete("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"];
  const transport = transports.get(sessionId);

  if (!transport) {
    return res.status(404).json({ error: "MCP session not found" });
  }

  await transport.handleRequest(req, res);
});

app.listen(PORT, () => {
  console.log(`Twiggy Genie MCP server running at http://localhost:${PORT}/mcp`);
});
