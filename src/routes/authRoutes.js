const express = require('express');
const {
  registerAdmin,
  login,
  getMe,
  updateMe,
} = require('../controllers/authController');
const {
  checkMobile,
  sendOtp,
  verifyOtp,
  registerCustomerWithOtp,
} = require('../controllers/otpAuthController');
const { protect } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const sendOtpRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many OTP requests. Please try again after a few minutes.',
  keyGenerator: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const mobile = String(req.body?.mobile || '').replace(/\D/g, '').slice(-10);
    return `send-otp:${ip}:${mobile}`;
  },
});

const verifyOtpRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many OTP verification attempts. Please try again later.',
  keyGenerator: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const mobile = String(req.body?.mobile || '').replace(/\D/g, '').slice(-10);
    return `verify-otp:${ip}:${mobile}`;
  },
});

/**
 * Unified registration endpoint:
 * - Admin registration: when `password` is provided (legacy/admin setup flow)
 * - Customer OTP registration: when registering with `mobile` & `verificationToken`
 */
const handleRegister = (req, res, next) => {
  if (req.body && req.body.password !== undefined) {
    return registerAdmin(req, res, next);
  }
  return registerCustomerWithOtp(req, res, next);
};

router.get('/check-mobile', checkMobile);
router.post('/send-otp', sendOtpRateLimiter, sendOtp);
router.post('/verify-otp', verifyOtpRateLimiter, verifyOtp);
router.post('/register', handleRegister);
router.post('/login', login);
router.get('/me', protect, getMe);
router.put('/me', protect, updateMe);

module.exports = router;
