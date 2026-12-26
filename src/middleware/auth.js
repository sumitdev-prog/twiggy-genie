
const { getUserFromToken } = require("../services/authStore");

function authenticate(req, res, next) {
  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Bearer token required"
    });
  }

  const token = authorization.slice(7).trim();
  const user = getUserFromToken(token);

  if (!user) {
    return res.status(401).json({
      error: "Invalid bearer token"
    });
  }

  req.user = user;
  next();
}

module.exports = authenticate;
