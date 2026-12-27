import { useEffect, useRef, useState } from "react";
import "./App.css";

const API = "https://twiggy-genie-1-2uli.onrender.com";
const restaurantImages = [
  "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800",
  "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800",
  "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=800",
  "https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=800",
  "https://images.unsplash.com/photo-1559339352-11d035aa65de?w=800"
];

const dishImages = {
  dosa: "https://images.unsplash.com/photo-1630383249896-424e482df921?w=600",
  idli: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=600",
  biryani: "https://images.unsplash.com/photo-1563379091339-03246963d96c?w=600",
  rice: "https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600",
  paneer: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600",
  chicken: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600",
  fish: "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=600",
  prawn: "https://images.unsplash.com/photo-1625944525533-473f1a3d54e7?w=600",
  mutton: "https://images.unsplash.com/photo-1544025162-d76694265947?w=600",
  noodles: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=600",
  manchurian: "https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600",
  pizza: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600",
  burger: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600",
  pasta: "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=600",
  sandwich: "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=600",
  paratha: "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=600",
  chaat: "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600",
  chole: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600",
  pav: "https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=600",
  vada: "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600",
  sweet: "https://commons.wikimedia.org/wiki/Special:FilePath/Indian%20sweet%20delight.jpg?width=600",
  rasmalai: "https://commons.wikimedia.org/wiki/Special:FilePath/Bengali%20sweet%20Rasmalai.jpg?width=600",
  gulab: "https://commons.wikimedia.org/wiki/Special:FilePath/Gulab%20Jamun%20from%20West%20Bengal%2C%20India%2C%20photographed%20by%20Yogabrata%20Chakraborty%2C%20on%20December%2026%2C%202022.jpg?width=600",
  custard: "https://commons.wikimedia.org/wiki/Special:FilePath/Fruit%20Custard.jpg?width=600",
  chikki: "https://commons.wikimedia.org/wiki/Special:FilePath/Peanut%20chikki%2C%20a%20popular%20foodstuff%20of%20jaggery%20and%20peanut%20is%20available%20commercially%20all%20over%20India.jpg?width=600",
  bhel: "https://commons.wikimedia.org/wiki/Special:FilePath/Bhel_Puri.jpg?width=600",
  paniPuri: "https://commons.wikimedia.org/wiki/Special:FilePath/Pani_Puri-Street_food.jpg?width=600",
  dabeli: "https://commons.wikimedia.org/wiki/Special:FilePath/Dabeli.jpg?width=600",
  kathiRoll: "https://commons.wikimedia.org/wiki/Special:FilePath/Chicken_Kathi_Roll_(5646735923).jpg?width=600",
  vadaPav: "https://commons.wikimedia.org/wiki/Special:FilePath/Vada_Pav-Indian_street_food.JPG?width=600",
  pavBhaji: "https://commons.wikimedia.org/wiki/Special:FilePath/Bhaji_pav.jpg?width=600",
  brownie: "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=600",
  
  salad: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600",
  soup: "https://images.unsplash.com/photo-1547592180-85f173990554?w=600",
  khichdi: "https://images.unsplash.com/photo-1547592180-85f173990554?w=600",
  thali: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600",
  default: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600",
};

// Remove size and combo suffixes before matching
function normalizeDishName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(regular|large|small|medium|combo|special|mini)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getDishImage(dish) {
  const name = normalizeDishName(dish?.name);
  const description = normalizeDishName(dish?.description);
  const text = `${name} ${description}`;

  // Specific dishes must be checked before general ingredients.
  
  const imageRules = [
    // Specific dishes first
    ["chicken kathi roll", "kathiRoll"],
    ["bhel puri", "bhel"],
    ["pani puri", "paniPuri"],
    ["dabeli", "dabeli"],
    ["vada pav", "vadaPav"],
    ["pav bhaji", "pavBhaji"],

    ["gulab jamun", "gulab"],
    ["rasmalai", "rasmalai"],
    ["fruit custard", "custard"],
    ["custard", "custard"],
    ["peanut chikki", "chikki"],
    ["chikki", "chikki"],
    ["brownie", "brownie"],

    // Biryani
    ["paneer biryani", "biryani"],
    ["egg biryani", "biryani"],
    ["chicken biryani", "biryani"],
    ["hyderabadi biryani", "biryani"],
    ["mutton biryani", "biryani"],
    ["veg dum biryani", "biryani"],
    ["biryani", "biryani"],

    // South Indian
    ["mysore masala dosa", "dosa"],
    ["masala dosa", "dosa"],
    ["plain dosa", "dosa"],
    ["rava dosa", "dosa"],
    ["dosa", "dosa"],
    ["idli sambar", "idli"],
    ["idli", "idli"],
    ["medu vada", "vada"],

    // North Indian
    ["paneer butter masala", "paneer"],
    ["kadai paneer", "paneer"],
    ["chilli paneer", "paneer"],
    ["paneer tikka", "paneer"],
    ["paneer", "paneer"],
    ["chole bhature", "chole"],
    ["chole", "chole"],
    ["aloo paratha", "paratha"],
    ["paratha", "paratha"],
    ["veg thali", "thali"],
    ["thali", "thali"],

    // Chicken and meat
    ["butter chicken", "chicken"],
    ["chettinad chicken", "chicken"],
    ["grilled chicken", "chicken"],
    ["chicken", "chicken"],
    ["crab masala", "fish"],
    ["fish fry", "fish"],
    ["prawn curry", "prawn"],
    ["prawn", "prawn"],
    ["rogan josh", "mutton"],
    ["mutton", "mutton"],

    // Rice and Chinese
    ["schezwan fried rice", "rice"],
    ["egg fried rice", "rice"],
    ["lemon rice", "rice"],
    ["jeera rice", "rice"],
    ["fried rice", "rice"],
    ["kung pao", "noodles"],
    ["veg hakka noodles", "noodles"],
    ["noodles", "noodles"],
    ["veg manchurian", "manchurian"],
    ["manchurian", "manchurian"],

    // Fast food
    ["pizza", "pizza"],
    ["burger", "burger"],
    ["pasta", "pasta"],
    ["sandwich", "sandwich"],

    // Other dishes
    ["sprouts chaat", "chaat"],
    ["chaat", "chaat"],
    ["pav", "pav"],
    ["salad", "salad"],
    ["millet khichdi", "khichdi"],
    ["khichdi", "khichdi"],
  ];

   
    

  const match = imageRules.find(([keyword]) =>
    name.includes(keyword) || description.includes(keyword)
  );


  return dishImages[match?.[1]] || dishImages.default;
}

function App() {
  const [token, setToken] = useState(
    () => localStorage.getItem("twiggy_genie_token") || ""
  );

  const [cart, setCart] = useState(null);
  const [city, setCity] = useState("Bengaluru");
  const [restaurants, setRestaurants] = useState([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState(null);
  const [menu, setMenu] = useState([]);

  const [loading, setLoading] = useState(false);
  const [menuLoading, setMenuLoading] = useState(false);
  const [cartLoading, setCartLoading] = useState(false);

  const [preview, setPreview] = useState(null);
  const [order, setOrder] = useState(null);
  const [orderId, setOrderId] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);

  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);

  const chatEndRef = useRef(null);
  const menuRef = useRef(null);

  async function request(path, options = {}, authToken = token) {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...options.headers,
      },
    });

    const responseText = await response.text();
    let data = {};

    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      data = { message: responseText };
    }

    if (!response.ok) {
      throw new Error(
        data.error || data.message || `Request failed: ${response.status}`
      );
    }

    return data;
  }

  // Initialize user and cart

  // Initialize user and cart
  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        setMessage("Connecting to Twiggy Genie...");

        const TOKEN_KEY = "twiggy_genie_token";

        let authToken = localStorage.getItem(TOKEN_KEY);
        let cartData = null;

        if (authToken) {
          try {
            cartData = await request(
              "/api/cart",
              {
                method: "POST",
                body: JSON.stringify({}),
              },
              authToken
            );
          } catch (error) {
            localStorage.removeItem(TOKEN_KEY);
            authToken = "";
          }
        }

        if (!authToken) {
          const authData = await request(
            "/api/eval/token",
            {
              method: "POST",
              body: JSON.stringify({
                diet: "veg",
                allergens: [],
                city: "Bengaluru",
                budget: 500,
              }),
            },
            ""
          );

          if (!authData.token) {
            throw new Error("Could not create user.");
          }

          authToken = authData.token;

          localStorage.setItem(TOKEN_KEY, authToken);

          cartData = await request(
            "/api/cart",
            {
              method: "POST",
              body: JSON.stringify({}),
            },
            authToken
          );
        }

        const newCart = cartData.cart || cartData;

        if (!newCart.cartId) {
          throw new Error("Cart ID missing from server response.");
        }

        if (active) {
          localStorage.setItem("twiggy_genie_token", authToken);
          setToken(authToken);
          setCart(newCart);
          setMessage("Welcome to Twiggy Genie!");
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(err.message);
          setMessage("");
        }
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, []);
    // Scroll chat to latest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [chatHistory, chatLoading]);

  // Scroll to menu when opened
  useEffect(() => {
    if (selectedRestaurant && !menuLoading) {
      menuRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [selectedRestaurant, menuLoading]);

  // Refresh the current cart from the backend
  async function refreshCart(cartId = cart?.cartId, authToken = token) {
    if (!cartId || !authToken) return;

    const data = await request(
      `/api/cart/${encodeURIComponent(cartId)}`,
      {},
      authToken
    );

    const latestCart = data.cart || data;

    if (latestCart.cartId) {
      setCart(latestCart);
    }

    return latestCart;
  }

  // Gemini AI chat with active cart integration
  async function sendChatMessage(event) {
    event.preventDefault();

    const userMessage = chatInput.trim();

    if (!userMessage || chatLoading) return;

    if (!token || !cart?.cartId) {
      setError("Please wait until your account and cart are ready.");
      return;
    }

    const activeCartId = cart.cartId;
    const activeToken = token;
    const previousHistory = chatHistory;

    const updatedHistory = [
      ...previousHistory,
      { role: "user", content: userMessage },
    ];

    setChatHistory(updatedHistory);
    setChatInput("");
    setChatLoading(true);
    setError("");

    try {
      const data = await request(
        "/api/assistant/chat",
        {
          method: "POST",
          body: JSON.stringify({
            message: userMessage,
            history: previousHistory,
            cartId: activeCartId,
          }),
        },
        activeToken
      );

      if (!data.reply) {
        throw new Error("Gemini returned an empty response.");
      }

      setChatHistory([
        ...updatedHistory,
        { role: "assistant", content: data.reply },
      ]);

      // Refresh cart after an AI tool call
      try {
        await refreshCart(activeCartId, activeToken);
      } catch (refreshError) {
        console.error("Cart refresh failed:", refreshError);
      }
    } catch (err) {
      setError(`AI chat error: ${err.message}`);
      setChatHistory(previousHistory);
      setChatInput(userMessage);
    } finally {
      setChatLoading(false);
    }
  }

  // Search restaurants
  async function searchRestaurants() {
    try {
      setLoading(true);
      setError("");
      setMessage("");
      setSelectedRestaurant(null);
      setMenu([]);

      const data = await request(
        `/api/restaurants?city=${encodeURIComponent(city)}`
      );

      const results = Array.isArray(data)
        ? data
        : data.restaurants || data.value || [];

      setRestaurants(results);

      if (!results.length) {
        setMessage("No restaurants found in this city.");
      } else {
        setMessage(`${results.length} restaurants found in ${city}.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Open restaurant menu
  async function openMenu(restaurant) {
    try {
      setSelectedRestaurant(restaurant);
      setMenu([]);
      setMenuLoading(true);
      setError("");
      setMessage(`Loading menu for ${restaurant.name}...`);

      const data = await request(
        `/api/restaurants/${restaurant.id}/menu`
      );

      const dishes = Array.isArray(data)
        ? data
        : data.menu || data.dishes || [];

      setMenu(dishes);

      setMessage(
        dishes.length
          ? `${dishes.length} dishes available at ${restaurant.name}.`
          : "No dishes found."
      );
    } catch (err) {
      setError(err.message);
      setMessage("");
    } finally {
      setMenuLoading(false);
    }
  }

  // Add dish to cart manually
  async function addToCart(dish) {
    if (!cart?.cartId || !token) {
      setError("Cart is not ready. Please wait.");
      return;
    }

    if (!dish?.id) {
      setError("Dish ID is missing.");
      return;
    }

    try {
      setCartLoading(true);
      setError("");
      setMessage("");

      const data = await request(
        `/api/cart/${encodeURIComponent(cart.cartId)}/items`,
        {
          method: "POST",
          body: JSON.stringify({
            dishId: dish.id,
            quantity: 1,
          }),
        }
      );

      const updatedCart = data.cart || data;
      setCart(updatedCart);
      setMessage(`${dish.name} added to your cart!`);
    } catch (err) {
      setError(`Could not add item: ${err.message}`);
    } finally {
      setCartLoading(false);
    }
  }

  // Preview order
  async function previewOrder() {
    if (!cart?.cartId) {
      setError("Cart is not ready.");
      return;
    }

    if (!cart.items?.length) {
      setError("Your cart is empty.");
      return;
    }

    try {
      setCartLoading(true);
      setError("");

      const data = await request("/api/orders/preview", {
        method: "POST",
        body: JSON.stringify({
          cartId: cart.cartId,
        }),
      });

      setPreview(data);
      setHighValueConfirmed(false);
      setMessage("Review your order before placing it.");
    } catch (err) {
      setError(`Order preview failed: ${err.message}`);
    } finally {
      setCartLoading(false);
    }
  }

  // Place order
  async function placeOrder() {
    if (!preview?.confirmationId || !cart?.cartId) {
      setError("Please preview your order again.");
      return;
    }

    try {
      setCartLoading(true);
      setError("");

      const data = await request("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          cartId: cart.cartId,
          confirmationId: preview.confirmationId,
          confirmed: true,
          highValueConfirmed,
        }),
      });

      const placedOrder = data.order || data;

      setOrder(placedOrder);
      setOrderId(placedOrder.id || "");
      setPreview(null);
      setHighValueConfirmed(false);

      try {
        const newCartData = await request("/api/cart", {
          method: "POST",
          body: JSON.stringify({}),
        });

        const newCart = newCartData.cart || newCartData;

        if (!newCart.cartId) {
          throw new Error("New cart ID missing.");
        }

        setCart(newCart);
        setMessage("Order placed successfully! Your new cart is ready.");
      } catch {
        setCart(null);
        setMessage("Order placed successfully!");
        setError(
          "Order was placed, but a new cart could not be created. Refresh the page."
        );
      }
    } catch (err) {
      setError(`Could not place order: ${err.message}`);
    } finally {
      setCartLoading(false);
    }
  }

  // Track order
  async function trackOrder() {
    if (!orderId.trim()) {
      setError("Enter an order ID.");
      return;
    }

    try {
      setCartLoading(true);
      setError("");

      const data = await request(
        `/api/orders/${encodeURIComponent(orderId.trim())}`
      );

      setOrder(data.order || data);
      setMessage("Order details updated.");
    } catch (err) {
      setError(`Order tracking failed: ${err.message}`);
    } finally {
      setCartLoading(false);
    }
  }

  const cartItems = cart?.items || [];

  const cartTotal =
    cart?.total ??
    cart?.totalAmount ??
    cartItems.reduce(
      (sum, item) =>
        sum +
        Number(item.price || item.dish?.price || 0) *
          Number(item.quantity || 1),
      0
    );

  const previewTotal = Number(
    preview?.total ?? preview?.totalAmount ?? cartTotal
  );
    return (
    <div className="app">
      <header className="header">
        <div>
          <h1>🍽️ Twiggy Genie</h1>
          <p>Your AI-powered food ordering assistant</p>
        </div>
        <span className="status">● Online</span>
      </header>

      <main className="main">
        <section className="hero">
          <div className="hero-content">
            <span className="hero-tag">
              ✨ YOUR PERSONAL AI FOOD ASSISTANT
            </span>

            <h1>
              Hungry?
              <br />
              Let AI find your <span>perfect meal.</span>
            </h1>

            <p>
              Discover delicious food, explore restaurants and order
              your favourites with the help of Twiggy Genie.
            </p>

            <div className="hero-buttons">
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById("restaurant-search")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              >
                Explore Restaurants →
              </button>
              <span>🍕 🥗 🍔 🍜</span>
            </div>
          </div>

          <div className="hero-visual">
            <div className="hero-food-circle">
              <span>🍛</span>
            </div>

            <div className="hero-floating-card">
              <span>⭐</span>
              <div>
                <strong>Smart food choices</strong>
                <small>Powered by AI</small>
              </div>
            </div>
          </div>
        </section>

        {message && <div className="message">{message}</div>}
        {error && <div className="error">{error}</div>}

        <section className="panel chat-panel">
          <h2>✨ Chat with Twiggy Genie AI</h2>
          <p>
            Tell me what you want to eat. I can help you explore
            vegetarian food and suggestions within your budget.
          </p>

          <div className="chat-messages">
            {chatHistory.length === 0 && (
              <div className="chat-welcome">
                <h3>Namaste! 👋</h3>
                <p>
                  I'm Twiggy Genie, your AI food assistant.
                  What would you like to eat today?
                </p>

                <div className="chat-suggestions">
                  <button
                    type="button"
                    onClick={() =>
                      setChatInput("Suggest vegetarian dishes under ₹500.")
                    }
                  >
                    🥗 Veg food under ₹500
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setChatInput("I want something spicy for dinner.")
                    }
                  >
                    🌶️ Spicy dinner
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setChatInput(
                        "Suggest some popular South Indian dishes."
                      )
                    }
                  >
                    🥞 South Indian food
                  </button>
                </div>
              </div>
            )}

            {chatHistory.map((chat, index) => (
              <div
                key={index}
                className={`chat-bubble ${
                  chat.role === "user" ? "user-message" : "ai-message"
                }`}
              >
                <strong>
                  {chat.role === "user" ? "You" : "✨ Twiggy Genie"}
                </strong>
                <p>{chat.content}</p>
              </div>
            ))}

            {chatLoading && (
              <div className="chat-bubble ai-message">
                <strong>✨ Twiggy Genie</strong>
                <p>Thinking... Please wait.</p>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          <form className="chat-input-row" onSubmit={sendChatMessage}>
            <input
              type="text"
              placeholder="Ask me what you want to eat..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={chatLoading || !token || !cart?.cartId}
            />

            <button
              type="submit"
              disabled={
                chatLoading ||
                !token ||
                !cart?.cartId ||
                !chatInput.trim()
              }
            >
              {chatLoading ? "Thinking..." : "Send"}
            </button>
          </form>

          <button
            type="button"
            className="clear-chat-button"
            disabled={chatLoading || chatHistory.length === 0}
            onClick={() => setChatHistory([])}
          >
            Clear conversation
          </button>
        </section>

        <section className="panel" id="restaurant-search">
          <h2>Find Restaurants</h2>

          <div className="search-row">
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
            >
              <option>Bengaluru</option>
              <option>Mumbai</option>
              <option>Delhi</option>
              <option>Hyderabad</option>
              <option>Pune</option>
              <option>Chennai</option>
            </select>

            <button
              type="button"
              onClick={searchRestaurants}
              disabled={loading || !token}
            >
              {loading ? "Searching..." : "Search Restaurants"}
            </button>
          </div>

          <div className="restaurant-grid">
            {restaurants.map((restaurant, index) => (
              <article className="restaurant-card" key={restaurant.id}>
                <div className="restaurant-image-wrapper">
                  <img
                    src={restaurantImages[index % restaurantImages.length]}
                    alt={`${restaurant.name} restaurant`}
                    className="restaurant-image"
                    loading="lazy"
                  />

                  <span className="restaurant-image-tag">
                    Popular choice
                  </span>
                </div>

                <div className="restaurant-card-content">
                  <h3>{restaurant.name}</h3>

                  <p className="restaurant-cuisine">
                    🍴 {restaurant.cuisine || "Multi-cuisine"}
                  </p>

                  <div className="restaurant-meta">
                    <span>⭐ {restaurant.rating ?? "New"}</span>
                    <span>📍 {restaurant.city || city}</span>
                  </div>

                  <button
                    type="button"
                    disabled={menuLoading}
                    onClick={() => openMenu(restaurant)}
                  >
                    {selectedRestaurant?.id === restaurant.id && menuLoading
                      ? "Loading..."
                      : "Explore Menu →"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {selectedRestaurant && (
          <section className="panel" ref={menuRef}>
            <h2>🍽️ Menu: {selectedRestaurant.name}</h2>

            {menuLoading && <p>Loading dishes...</p>}

            {!menuLoading && menu.length === 0 && (
              <p>No dishes available. Please try another restaurant.</p>
            )}
                        <div className="dish-grid">
              {menu.map((dish) => (
                <article className="dish-card" key={dish.id}>
                  <div className="dish-image-wrapper">
                    <img
                      src={getDishImage(dish)}
                      alt={dish.name}
                      className="dish-image"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = dishImages.default;
                      }}
                    />

                    <span className="dish-image-tag">
                      Fresh & Delicious
                    </span>
                  </div>

                  <div className="dish-card-content">
                    <h3>{dish.name}</h3>

                    <p>
                      {dish.description ||
                        "Freshly prepared and delicious."}
                    </p>

                    <div className="dish-card-bottom">
                      <strong className="price">₹{dish.price}</strong>

                      <button
                        type="button"
                        disabled={
                          cartLoading || !cart?.cartId || !token
                        }
                        onClick={() => addToCart(dish)}
                      >
                        {cartLoading ? "Adding..." : "+ Add to Cart"}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="panel">
          <h2>🛒 Your Cart</h2>

          {cart?.cartId && (
            <p className="cart-status">● Cart connected and ready</p>
          )}

          {!cart && <p>Preparing your cart...</p>}

          {cart && cartItems.length === 0 && (
            <p>Your cart is empty. Add some delicious food!</p>
          )}

          {cartItems.length > 0 && (
            <>
              {cartItems.map((item, index) => (
                <div
                  className="cart-item"
                  key={item.dishId || item.id || index}
                >
                  <span>
                    {item.name || item.dish?.name || item.dishId}
                    {" × "}
                    {item.quantity || 1}
                  </span>

                  <strong>
                    ₹
                    {Number(item.price || item.dish?.price || 0) *
                      Number(item.quantity || 1)}
                  </strong>
                </div>
              ))}

              <h3 className="total">Total: ₹{cartTotal}</h3>

              <button
                type="button"
                onClick={previewOrder}
                disabled={cartLoading}
              >
                {cartLoading ? "Please wait..." : "Preview Order"}
              </button>
            </>
          )}
        </section>

        {preview && (
          <section className="panel">
            <h2>Review Your Order</h2>

            <p>
              Restaurant:{" "}
              {preview.restaurant?.name ||
                (typeof preview.restaurant === "string"
                  ? preview.restaurant
                  : "Selected restaurant")}
            </p>

            <p>Total: ₹{previewTotal}</p>

            <p>
              {preview.message || "Please review before confirming."}
            </p>

            {preview.expiresInMinutes && (
              <p>
                Confirmation expires in {preview.expiresInMinutes} minutes.
              </p>
            )}

            {preview.requiresExtraConfirmation && (
              <label className="confirmation">
                <input
                  type="checkbox"
                  checked={highValueConfirmed}
                  onChange={(e) =>
                    setHighValueConfirmed(e.target.checked)
                  }
                />
                I explicitly confirm this high-value order.
              </label>
            )}

            <button
              type="button"
              onClick={placeOrder}
              disabled={
                cartLoading ||
                (preview.requiresExtraConfirmation &&
                  !highValueConfirmed)
              }
            >
              {cartLoading
                ? "Processing..."
                : "Confirm and Place Order"}
            </button>
          </section>
        )}

        <section className="panel">
          <h2>📦 Track Your Order</h2>

          <div className="search-row">
            <input
              type="text"
              placeholder="Enter your order ID"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
            />

            <button
              type="button"
              onClick={trackOrder}
              disabled={cartLoading || !token}
            >
              Track Order
            </button>
          </div>

          {order && (
            <div className="order-details">
              <p>
                <strong>Order ID:</strong> {order.id || orderId}
              </p>

              <p>
                <strong>Status:</strong> {order.status || "Unknown"}
              </p>

              <p>
                <strong>Total:</strong> ₹
                {order.total ?? order.totalAmount ?? "—"}
              </p>
            </div>
          )}
        </section>
      </main>

      <footer>Twiggy Genie · AI-powered food ordering</footer>
    </div>
  );

}
export default App;
