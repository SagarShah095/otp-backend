const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AppError = require("../utils/AppError");

const extractBearerToken = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;

  let token = authHeader.trim();
  while (/^Bearer\s+/i.test(token)) {
    token = token.replace(/^Bearer\s+/i, "").trim();
  }
  return token || null;
};

const protect = async (req, res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    return next(
      new AppError(
        "Authentication required. Please provide a valid Bearer JWT token.",
        401,
      ),
    );
  }

  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(decoded.id);

  if (!user) {
    return next(
      new AppError("The user belonging to this token no longer exists.", 401),
    );
  }

  if (!user.isActive) {
    return next(
      new AppError(
        "Your account has been deactivated. Please contact an admin.",
        403,
      ),
    );
  }

  req.user = user;
  next();
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Only ${roles.join(" or ")} can access this resource.`,
          403,
        ),
      );
    }
    next();
  };
};

const adminOnly = authorize("admin");

module.exports = { protect, authorize, adminOnly };
