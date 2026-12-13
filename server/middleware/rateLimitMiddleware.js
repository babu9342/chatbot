const rateLimit = require('express-rate-limit');
const User = require('../models/User');

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests from this IP. Please try again shortly.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please wait 15 minutes.' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'AI request rate limit reached. Please slow down.' },
});

const enforceDailyUsageLimit = async (req, res, next) => {
  try {
    const maxDaily = parseInt(process.env.MAX_DAILY_REQUESTS_PER_USER || '200', 10);
    const user = req.user;
    if (!user) return next();

    const now = new Date();
    const resetAt = user.tokenUsage?.dailyResetAt ? new Date(user.tokenUsage.dailyResetAt) : now;
    const isNewDay =
      now.getUTCFullYear() !== resetAt.getUTCFullYear() ||
      now.getUTCMonth() !== resetAt.getUTCMonth() ||
      now.getUTCDate() !== resetAt.getUTCDate();

    if (isNewDay) {
      user.tokenUsage.dailyRequests = 0;
      user.tokenUsage.dailyResetAt = now;
      await User.updateOne(
        { _id: user._id },
        { 'tokenUsage.dailyRequests': 0, 'tokenUsage.dailyResetAt': now }
      );
    }

    if ((user.tokenUsage?.dailyRequests || 0) >= maxDaily) {
      return res.status(429).json({
        message: `Daily usage limit of ${maxDaily} AI requests reached. Resets at 00:00 UTC.`,
      });
    }

    next();
  } catch (err) {
    next(err);
  }
};

module.exports = {
  apiLimiter,
  authLimiter,
  aiLimiter,
  enforceDailyUsageLimit,
};
