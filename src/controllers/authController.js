const User = require("../models/User");
const AppError = require("../utils/AppError");
const { generateToken } = require("../utils/token");

/**
 * Register an Admin user.
 */
const registerAdmin = async (req, res, next) => {
  const { name, email, phone, password, role } = req.body;

  if (role && role !== "admin") {
    return next(
      new AppError(
        "Public registration is for Admin only. Employees must be created by an authenticated Admin via POST /api/employees.",
        403,
      ),
    );
  }

  if (!name || !email || !password) {
    return next(new AppError("Name, email, and password are required.", 400));
  }

  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    return next(
      new AppError("An account with this email already exists.", 409),
    );
  }

  const admin = await User.create({
    name,
    email,
    phone: phone || "",
    password,
    role: "admin",
    createdBy: null,
  });

  const token = generateToken(admin);

  res.status(201).json({
    success: true,
    message: "Admin registered successfully.",
    token,
    data: admin,
  });
};

/**
 * Login for both Admin and Employee accounts.
 */
const login = async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new AppError("Email and password are required.", 400));
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select(
    "+password",
  );
  if (!user || !(await user.comparePassword(password))) {
    return next(new AppError("Invalid email or password.", 401));
  }

  if (!user.isActive) {
    return next(
      new AppError("Your account is inactive. Please contact an admin.", 403),
    );
  }

  const token = generateToken(user);

  res.status(200).json({
    success: true,
    message: "Logged in successfully.",
    token,
    data: user,
  });
};

/**
 * Get current authenticated user profile.
 */
const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    data: req.user,
  });
};

/**
 * Update current authenticated user profile.
 */
const updateMe = async (req, res, next) => {
  const { name, phone, password } = req.body;

  const user = await User.findById(req.user._id).select("+password");
  if (!user) {
    return next(new AppError("User not found.", 404));
  }

  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;
  if (password !== undefined) user.password = password;

  await user.save();

  res.status(200).json({
    success: true,
    message: "Profile updated successfully.",
    data: user,
  });
};

module.exports = {
  registerAdmin,
  login,
  getMe,
  updateMe,
};
