const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const AppError = require('../utils/AppError');
const { normalizeIndianMobile } = require('../utils/mobile');
const { consumeVerifiedOtpToken } = require('../utils/otpVerification');

const CUSTOMER_FIELDS = [
  'name',
  'email',
  'phone',
  'refName',
  'village',
  'city',
  'address',
  'company',
  'purpose',
  'notes',
  'status',
];

const pickCustomerPayload = (body) => {
  const payload = {};
  for (const field of CUSTOMER_FIELDS) {
    if (body[field] !== undefined) {
      payload[field] = body[field];
    }
  }
  return payload;
};

const checkCustomerAccess = (customer, user) => {
  if (user.role === 'admin') return true;
  if (!customer.createdBy) return false;
  return customer.createdBy._id
    ? customer.createdBy._id.equals(user._id)
    : customer.createdBy.equals(user._id);
};

/**
 * Create a new customer register entry (Employee or Admin).
 */
const createCustomer = async (req, res, next) => {
  const payload = pickCustomerPayload(req.body);

  if (!payload.name || !payload.phone) {
    return next(new AppError('Customer name and phone are required.', 400));
  }

  const parsedPhone = normalizeIndianMobile(payload.phone);
  if (!parsedPhone.valid) {
    return next(new AppError(parsedPhone.message, 400));
  }
  payload.phone = parsedPhone.formatted;

  const withOtp = Boolean(req.body.withOtp);
  const verificationToken = req.body.verificationToken;

  if (withOtp && !verificationToken) {
    return next(
      new AppError(
        'Mobile OTP verification is required when With OTP mode is selected.',
        403
      )
    );
  }

  let otpFields = {
    otpVerified: false,
    otpVerifiedAt: null,
    registrationSource: 'staff',
  };

  if (withOtp || verificationToken) {
    const { parsed, verifiedAt, registrationId } = await consumeVerifiedOtpToken({
      verificationToken,
      mobileInput: payload.phone,
    });
    payload.phone = parsed.formatted;
    otpFields = {
      mobile: parsed.mobile10,
      otpVerified: true,
      otpVerifiedAt: verifiedAt,
      registrationId,
      registrationSource: 'staff',
    };
  }

  const customer = await Customer.create({
    ...payload,
    ...otpFields,
    createdBy: req.user._id,
  });

  await customer.populate('createdBy', 'name email role');

  res.status(201).json({
    success: true,
    message: otpFields.otpVerified
      ? 'Customer registered and OTP verified successfully.'
      : 'Customer entry created successfully.',
    data: customer,
  });
};

/**
 * Get customer entries.
 * - Admin sees ALL customers across all employees (with optional ?createdBy= filter).
 * - Employee sees only the customer entries they added.
 */
const getAllCustomers = async (req, res, next) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const filter = {};

  if (req.user.role === 'employee') {
    filter.createdBy = req.user._id;
  } else if (req.query.createdBy) {
    if (!mongoose.Types.ObjectId.isValid(req.query.createdBy)) {
      return next(new AppError('Invalid createdBy employee ID.', 400));
    }
    filter.createdBy = req.query.createdBy;
  }

  if (req.query.status) {
    filter.status = req.query.status;
  }

  if (req.query.search) {
    const regex = new RegExp(req.query.search.trim(), 'i');
    filter.$or = [
      { name: regex },
      { email: regex },
      { phone: regex },
      { mobile: regex },
      { refName: regex },
      { village: regex },
      { city: regex },
      { company: regex },
      { address: regex },
      { purpose: regex },
      { registrationId: regex },
    ];
  }

  const [customers, total] = await Promise.all([
    Customer.find(filter)
      .populate('createdBy', 'name email role')
      .populate('updatedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Customer.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
    data: customers,
  });
};

/**
 * Get customer statistics.
 * - Admin sees overall stats and entries grouped by employee.
 * - Employee sees their own entry counts.
 */
const getCustomerStats = async (req, res) => {
  const matchStage =
    req.user.role === 'employee' ? { createdBy: req.user._id } : {};

  const [statusCounts, byEmployee] = await Promise.all([
    Customer.aggregate([
      { $match: matchStage },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    req.user.role === 'admin'
      ? Customer.aggregate([
          { $group: { _id: '$createdBy', count: { $sum: 1 } } },
          {
            $lookup: {
              from: 'users',
              localField: '_id',
              foreignField: '_id',
              as: 'user',
            },
          },
          { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 0,
              userId: '$_id',
              name: '$user.name',
              email: '$user.email',
              role: '$user.role',
              count: 1,
            },
          },
          { $sort: { count: -1 } },
        ])
      : Promise.resolve([]),
  ]);

  const totalCustomers = statusCounts.reduce((sum, item) => sum + item.count, 0);

  res.status(200).json({
    success: true,
    data: {
      totalCustomers,
      byStatus: statusCounts.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
      ...(req.user.role === 'admin' && { byEmployee }),
    },
  });
};

/**
 * Get a single customer entry by ID.
 */
const getCustomerById = async (req, res, next) => {
  const customer = await Customer.findById(req.params.id)
    .populate('createdBy', 'name email role')
    .populate('updatedBy', 'name email role');

  if (!customer) {
    return next(new AppError('Customer entry not found.', 404));
  }

  if (!checkCustomerAccess(customer, req.user)) {
    return next(new AppError('You do not have permission to view this customer entry.', 403));
  }

  res.status(200).json({
    success: true,
    data: customer,
  });
};

/**
 * Update a customer entry by ID.
 */
const updateCustomer = async (req, res, next) => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) {
    return next(new AppError('Customer entry not found.', 404));
  }

  if (!checkCustomerAccess(customer, req.user)) {
    return next(new AppError('You do not have permission to update this customer entry.', 403));
  }

  const updates = pickCustomerPayload(req.body);
  if (updates.phone !== undefined) {
    const parsedPhone = normalizeIndianMobile(updates.phone);
    if (!parsedPhone.valid) {
      return next(new AppError(parsedPhone.message, 400));
    }
    updates.phone = parsedPhone.formatted;
  }
  Object.assign(customer, updates, { updatedBy: req.user._id });

  await customer.save();
  await customer.populate([
    { path: 'createdBy', select: 'name email role' },
    { path: 'updatedBy', select: 'name email role' },
  ]);

  res.status(200).json({
    success: true,
    message: 'Customer entry updated successfully.',
    data: customer,
  });
};

/**
 * Delete a customer entry by ID.
 */
const deleteCustomer = async (req, res, next) => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) {
    return next(new AppError('Customer entry not found.', 404));
  }

  if (!checkCustomerAccess(customer, req.user)) {
    return next(new AppError('You do not have permission to delete this customer entry.', 403));
  }

  await customer.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Customer entry deleted successfully.',
    data: { id: customer._id },
  });
};

module.exports = {
  createCustomer,
  getAllCustomers,
  getCustomerStats,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
};
