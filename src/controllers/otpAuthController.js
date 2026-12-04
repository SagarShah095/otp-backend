const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Customer = require('../models/Customer');
const OtpSession = require('../models/OtpSession');
const AppError = require('../utils/AppError');
const { normalizeIndianMobile } = require('../utils/mobile');
const { verifyMsg91AccessToken } = require('../services/msg91Service');
const {
  findExistingCustomerByMobile,
  consumeVerifiedOtpToken,
} = require('../utils/otpVerification');

const OTP_SESSION_TTL_MS = 15 * 60 * 1000;

function getResendCooldownMs() {
  const seconds = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '30', 10);
  if (Number.isNaN(seconds) || seconds < 0) return 30_000;
  return seconds * 1000;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * GET /api/auth/check-mobile?mobile=9876543210
 * Validates Indian mobile number and checks whether it is already registered.
 */
const checkMobile = async (req, res, next) => {
  const rawMobile = req.query.mobile;
  const parsed = normalizeIndianMobile(rawMobile);

  if (!parsed.valid) {
    return next(new AppError(parsed.message, 400));
  }

  const existing = await findExistingCustomerByMobile(parsed.mobile10);

  res.status(200).json({
    success: true,
    exists: Boolean(existing),
    available: !existing,
    mobile: parsed.mobile10,
    formattedMobile: parsed.formatted,
    identifier: parsed.msg91Identifier,
    message: existing
      ? 'This mobile number is already registered.'
      : 'Mobile number is available for registration.',
  });
};

/**
 * POST /api/auth/send-otp
 * Pre-flight validation, duplicate check, and cooldown tracking before
 * triggering the MSG91 OTP Widget on the client.
 */
const sendOtp = async (req, res, next) => {
  const parsed = normalizeIndianMobile(req.body.mobile);
  if (!parsed.valid) {
    return next(new AppError(parsed.message, 400));
  }

  const existingCustomer = await findExistingCustomerByMobile(parsed.mobile10);
  if (existingCustomer) {
    return next(
      new AppError(
        'This mobile number is already registered. Duplicate registrations are not allowed.',
        409
      )
    );
  }

  const now = new Date();
  const cooldownMs = getResendCooldownMs();

  const recentSession = await OtpSession.findOne({
    mobile: parsed.mobile10,
    status: { $in: ['pending', 'verified'] },
    expiresAt: { $gt: now },
  }).sort({ createdAt: -1 });

  if (recentSession && cooldownMs > 0) {
    const elapsedMs = now.getTime() - new Date(recentSession.lastSentAt).getTime();
    if (elapsedMs < cooldownMs) {
      const waitSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
      return next(
        new AppError(
          `Please wait ${waitSeconds} second${waitSeconds === 1 ? '' : 's'} before requesting another OTP.`,
          429
        )
      );
    }
  }

  const ipAddress = req.ip || req.socket?.remoteAddress || '';
  const expiresAt = new Date(now.getTime() + OTP_SESSION_TTL_MS);

  let session;
  if (recentSession && recentSession.status === 'pending') {
    recentSession.sendCount += 1;
    recentSession.lastSentAt = now;
    recentSession.expiresAt = expiresAt;
    recentSession.ipAddress = ipAddress;
    session = await recentSession.save();
  } else {
    session = await OtpSession.create({
      mobile: parsed.mobile10,
      identifier: parsed.msg91Identifier,
      ipAddress,
      status: 'pending',
      sendCount: 1,
      lastSentAt: now,
      expiresAt,
    });
  }

  res.status(200).json({
    success: true,
    message: 'Mobile number validated. Proceed with MSG91 OTP verification.',
    mobile: parsed.mobile10,
    formattedMobile: parsed.formatted,
    identifier: parsed.msg91Identifier,
    sessionId: session._id,
    cooldownSeconds: Math.round(cooldownMs / 1000),
    sendCount: session.sendCount,
  });
};

/**
 * POST /api/auth/verify-otp
 * Verifies the JWT access token returned by the MSG91 OTP Widget using
 * MSG91's official server-side verifyAccessToken API.
 */
const verifyOtp = async (req, res, next) => {
  const parsed = normalizeIndianMobile(req.body.mobile);
  if (!parsed.valid) {
    return next(new AppError(parsed.message, 400));
  }

  const accessToken = req.body.accessToken || req.body['access-token'];
  if (!accessToken || typeof accessToken !== 'string' || !accessToken.trim()) {
    return next(
      new AppError('MSG91 accessToken is required for OTP verification.', 400)
    );
  }

  const existingCustomer = await findExistingCustomerByMobile(parsed.mobile10);
  if (existingCustomer) {
    return next(
      new AppError('This mobile number is already registered.', 409)
    );
  }

  const tokenDigest = hashToken(accessToken.trim());
  const replayedSession = await OtpSession.findOne({
    msg91TokenHash: tokenDigest,
    status: 'used',
  });
  if (replayedSession) {
    return next(
      new AppError('This OTP verification token has already been used.', 400)
    );
  }

  const msg91Result = await verifyMsg91AccessToken(accessToken.trim());

  if (msg91Result.mobile10 !== parsed.mobile10) {
    return next(
      new AppError(
        'Verified mobile number does not match the mobile number entered in the form.',
        403
      )
    );
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_SESSION_TTL_MS);

  const session = await OtpSession.findOneAndUpdate(
    {
      mobile: parsed.mobile10,
      status: { $in: ['pending', 'verified'] },
      expiresAt: { $gt: now },
    },
    {
      $set: {
        mobile: parsed.mobile10,
        identifier: parsed.msg91Identifier,
        status: 'verified',
        verifiedAt: now,
        msg91TokenHash: tokenDigest,
        expiresAt,
      },
    },
    { new: true, sort: { createdAt: -1 } }
  );

  const activeSession =
    session ||
    (await OtpSession.create({
      mobile: parsed.mobile10,
      identifier: parsed.msg91Identifier,
      ipAddress: req.ip || req.socket?.remoteAddress || '',
      status: 'verified',
      verifiedAt: now,
      msg91TokenHash: tokenDigest,
      expiresAt,
    }));

  const verificationToken = jwt.sign(
    {
      purpose: 'customer_otp_register',
      sessionId: activeSession._id.toString(),
      mobile: parsed.mobile10,
    },
    process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );

  res.status(200).json({
    success: true,
    verified: true,
    message: 'Mobile number verified successfully via MSG91.',
    mobile: parsed.mobile10,
    formattedMobile: parsed.formatted,
    verificationToken,
    verifiedAt: now.toISOString(),
  });
};

/**
 * POST /api/auth/register (OTP Customer Registration branch)
 * Never trusts frontend verification flags; validates server-signed
 * verificationToken + MongoDB OtpSession before saving customer.
 */
const registerCustomerWithOtp = async (req, res, next) => {
  const fullName = (req.body.fullName || req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const city = (req.body.city || req.body.village || '').trim();

  if (!fullName || fullName.length < 2) {
    return next(
      new AppError('Full name is required and must be at least 2 characters.', 400)
    );
  }

  if (email && !/^\S+@\S+\.\S+$/.test(email)) {
    return next(new AppError('Please provide a valid email address.', 400));
  }

  const { parsed, verifiedAt, registrationId } = await consumeVerifiedOtpToken({
    verificationToken: req.body.verificationToken,
    mobileInput: req.body.mobile,
  });

  const customer = await Customer.create({
    name: fullName,
    mobile: parsed.mobile10,
    phone: parsed.formatted,
    email,
    city,
    village: city,
    purpose: 'Self Registration (OTP Verified)',
    status: 'active',
    otpVerified: true,
    otpVerifiedAt: verifiedAt,
    registrationId,
    registrationSource: 'otp-self',
    createdBy: null,
  });

  res.status(201).json({
    success: true,
    message: 'Registration completed successfully.',
    data: {
      _id: customer._id,
      registrationId: customer.registrationId,
      fullName: customer.name,
      mobile: customer.mobile,
      formattedMobile: customer.phone,
      email: customer.email,
      city: customer.city,
      otpVerified: customer.otpVerified,
      otpVerifiedAt: customer.otpVerifiedAt,
      registeredAt: customer.createdAt,
    },
  });
};

module.exports = {
  checkMobile,
  sendOtp,
  verifyOtp,
  registerCustomerWithOtp,
};
