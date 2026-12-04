const User = require('../models/User');
const Customer = require('../models/Customer');
const AppError = require('../utils/AppError');

const capitalize = (str) => str.charAt(0).toUpperCase() + str.slice(1);

const createUserByRole = (role) => async (req, res, next) => {
  const { name, email, phone, password, isActive } = req.body;

  if (!name || !email || !password) {
    return next(new AppError('Name, email, and password are required.', 400));
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return next(new AppError('A user with this email already exists.', 409));
  }

  const user = await User.create({
    name,
    email,
    phone: phone || '',
    password,
    role,
    isActive: isActive !== undefined ? isActive : true,
    createdBy: req.user._id,
  });

  res.status(201).json({
    success: true,
    message: `${capitalize(role)} created successfully.`,
    data: user,
  });
};

const listUsersByRole = (role) => async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const filter = { role };

  if (req.query.isActive !== undefined) {
    filter.isActive = req.query.isActive === 'true';
  }

  if (req.query.search) {
    const regex = new RegExp(req.query.search.trim(), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .populate('createdBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
    data: users,
  });
};

const getUserByRole = (role) => async (req, res, next) => {
  const user = await User.findOne({ _id: req.params.id, role }).populate(
    'createdBy',
    'name email role'
  );

  if (!user) {
    return next(new AppError(`${capitalize(role)} not found.`, 404));
  }

  const customerEntriesCount = await Customer.countDocuments({ createdBy: user._id });

  res.status(200).json({
    success: true,
    data: {
      ...user.toJSON(),
      customerEntriesCount,
    },
  });
};

const updateUserByRole = (role) => async (req, res, next) => {
  const { name, email, phone, password, isActive } = req.body;

  const user = await User.findOne({ _id: req.params.id, role }).select('+password');
  if (!user) {
    return next(new AppError(`${capitalize(role)} not found.`, 404));
  }

  if (email && email.toLowerCase() !== user.email) {
    const duplicate = await User.findOne({
      email: email.toLowerCase(),
      _id: { $ne: user._id },
    });
    if (duplicate) {
      return next(new AppError('Another user with this email already exists.', 409));
    }
    user.email = email;
  }

  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;
  if (password !== undefined) user.password = password;
  if (isActive !== undefined) {
    if (role === 'admin' && user._id.equals(req.user._id) && isActive === false) {
      return next(new AppError('You cannot deactivate your own admin account.', 400));
    }
    user.isActive = isActive;
  }

  await user.save();

  res.status(200).json({
    success: true,
    message: `${capitalize(role)} updated successfully.`,
    data: user,
  });
};

const deleteUserByRole = (role) => async (req, res, next) => {
  const user = await User.findOne({ _id: req.params.id, role });
  if (!user) {
    return next(new AppError(`${capitalize(role)} not found.`, 404));
  }

  if (role === 'admin' && user._id.equals(req.user._id)) {
    return next(new AppError('You cannot delete your own admin account.', 400));
  }

  await user.deleteOne();

  res.status(200).json({
    success: true,
    message: `${capitalize(role)} deleted successfully.`,
    data: { id: user._id },
  });
};

module.exports = {
  createUserByRole,
  listUsersByRole,
  getUserByRole,
  updateUserByRole,
  deleteUserByRole,
};
