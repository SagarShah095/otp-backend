const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Customer = require('../models/Customer');
const OtpSession = require('../models/OtpSession');
const AppError = require('./AppError');
const { normalizeIndianMobile, getMobileVariants } = require('./mobile');

function generateRegistrationId() {
  const now = new Date();
  const datePart = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `REG-${datePart}-${randPart}`;
}

async function findExistingCustomerByMobile(mobile10, excludeCustomerId = null) {
  const variants = getMobileVariants(mobile10);
  const query = {
    $or: [{ mobile: mobile10 }, { phone: { $in: variants } }],
  };
  if (excludeCustomerId) {
    query._id = { $ne: excludeCustomerId };
  }
  return Customer.findOne(query);
}

/**
 * Validates a server-signed verificationToken JWT and atomically consumes
 * the corresponding MongoDB OtpSession so the token cannot be replayed.
 */
async function consumeVerifiedOtpToken({
  verificationToken,
  mobileInput,
  excludeCustomerId = null,
}) {
  const parsed = normalizeIndianMobile(mobileInput);
  if (!parsed.valid) {
    throw new AppError(parsed.message, 400);
  }

  if (!verificationToken || typeof verificationToken !== 'string') {
    throw new AppError(
      'Mobile OTP verification is required before completing registration.',
      403
    );
  }

  let decoded;
  try {
    decoded = jwt.verify(verificationToken, process.env.JWT_SECRET);
  } catch (err) {
    const msg =
      err.name === 'TokenExpiredError'
        ? 'OTP verification session has expired. Please verify the mobile number again.'
        : 'Invalid OTP verification proof. Please verify the mobile number again.';
    throw new AppError(msg, 401);
  }

  if (
    decoded.purpose !== 'customer_otp_register' ||
    decoded.mobile !== parsed.mobile10 ||
    !decoded.sessionId
  ) {
    throw new AppError(
      'Verification proof does not match the provided mobile number.',
      403
    );
  }

  const existingCustomer = await findExistingCustomerByMobile(
    parsed.mobile10,
    excludeCustomerId
  );
  if (existingCustomer) {
    throw new AppError(
      'This mobile number is already registered. Duplicate registrations are not allowed.',
      409
    );
  }

  const now = new Date();
  const consumedSession = await OtpSession.findOneAndUpdate(
    {
      _id: decoded.sessionId,
      mobile: parsed.mobile10,
      status: 'verified',
      expiresAt: { $gt: now },
    },
    {
      $set: {
        status: 'used',
        usedAt: now,
      },
    },
    { new: true }
  );

  if (!consumedSession) {
    throw new AppError(
      'OTP verification session is invalid, expired, or has already been used.',
      403
    );
  }

  return {
    parsed,
    verifiedAt: consumedSession.verifiedAt || now,
    registrationId: generateRegistrationId(),
  };
}

module.exports = {
  generateRegistrationId,
  findExistingCustomerByMobile,
  consumeVerifiedOtpToken,
};
