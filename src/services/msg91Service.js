const AppError = require("../utils/AppError");
const { normalizeIndianMobile } = require("../utils/mobile");

const MSG91_VERIFY_URL =
  "https://api.msg91.com/api/v5/widget/verifyAccessToken";

/**
 * Verifies an access token returned by the MSG91 OTP Widget using MSG91's
 * official server-side verifyAccessToken API.
 *
 * Official docs:
 * POST https://api.msg91.com/api/v5/widget/verifyAccessToken
 * Headers: { authkey: <MSG91_AUTH_KEY>, 'content-type': 'application/json' }
 * Body: { 'access-token': <JWT_FROM_WIDGET> }
 */
async function verifyMsg91AccessToken(accessToken) {
  const authKey = process.env.MSG91_AUTH_KEY;
  if (!authKey || !authKey.trim()) {
    throw new AppError(
      "MSG91 server configuration missing. Please set MSG91_AUTH_KEY in the backend .env file.",
      503,
    );
  }

  if (!accessToken || typeof accessToken !== "string" || !accessToken.trim()) {
    throw new AppError("MSG91 access token is required for verification.", 400);
  }

  let response;
  try {
    response = await fetch(MSG91_VERIFY_URL, {
      method: "POST",
      headers: {
        authkey: authKey.trim(),
        "content-type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        "access-token": accessToken.trim(),
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    throw new AppError(
      `Failed to contact MSG91 verification service: ${err.message}`,
      502,
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    throw new AppError(
      "Invalid response received from MSG91 verification API.",
      502,
    );
  }

  // MSG91 often returns HTTP 200 even for invalid/expired tokens with type === 'error'
  if (!response.ok || !data || data.type !== "success") {
    const rawMsg =
      (data && (data.message || data.error)) ||
      `MSG91 verification failed with status ${response.status}`;
    const lower = String(rawMsg).toLowerCase();

    if (lower.includes("expired")) {
      throw new AppError(
        "OTP verification token has expired. Please request a new OTP.",
        401,
      );
    }
    if (lower.includes("already verified")) {
      throw new AppError(
        "This OTP token was already used. Please request a fresh OTP.",
        400,
      );
    }
    if (lower.includes("invalid") || lower.includes("auth")) {
      throw new AppError(`OTP verification failed: ${rawMsg}`, 401);
    }

    throw new AppError(`MSG91 verification failed: ${rawMsg}`, 400);
  }

  // MSG91 returns verified identifier in data.message (e.g. "919876543210")
  const rawIdentifier =
    typeof data.message === "string" && data.message.trim()
      ? data.message.trim()
      : data.data?.identifier || "";

  const parsed = normalizeIndianMobile(rawIdentifier);
  if (!parsed.valid) {
    throw new AppError(
      "Verified identifier returned by MSG91 is not a valid Indian mobile number.",
      400,
    );
  }

  return {
    verified: true,
    mobile10: parsed.mobile10,
    identifier: parsed.msg91Identifier,
    raw: data,
  };
}

module.exports = {
  MSG91_VERIFY_URL,
  verifyMsg91AccessToken,
};
