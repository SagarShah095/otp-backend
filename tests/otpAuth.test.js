const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "test_jwt_secret_for_otp_suite";
process.env.MSG91_WIDGET_ID = "366c64695865303231383138";
process.env.MSG91_AUTH_KEY = "test_msg91_authkey";
process.env.OTP_RESEND_COOLDOWN_SECONDS = "30";

const Customer = require("../src/models/Customer");
const OtpSession = require("../src/models/OtpSession");
const User = require("../src/models/User");
const app = require("../src/app");

function newObjectId() {
  return crypto.randomBytes(12).toString("hex");
}

// In-memory mock stores backing Mongoose models for isolated Express API testing
const customersStore = [];
const sessionsStore = [];
const usersStore = [];

function matchQuery(doc, query) {
  if (!query) return true;
  if (query.$or) {
    return query.$or.some((sub) => matchQuery(doc, sub));
  }
  for (const [k, v] of Object.entries(query)) {
    if (k === "$or") continue;
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      !(v instanceof Date)
    ) {
      if (v.$in && !v.$in.includes(doc[k])) return false;
      if (v.$gt && !(new Date(doc[k]).getTime() > new Date(v.$gt).getTime()))
        return false;
    } else if (String(doc[k]) !== String(v)) {
      return false;
    }
  }
  return true;
}

function makeQueryResult(itemOrNull) {
  return {
    sort() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(itemOrNull).then(resolve, reject);
    },
  };
}

// Stub Customer model methods
Customer.findOne = (query) => {
  const found = customersStore.find((c) => matchQuery(c, query)) || null;
  return makeQueryResult(found);
};
Customer.create = async (data) => {
  if (data.mobile && customersStore.some((c) => c.mobile === data.mobile)) {
    const err = new Error("Duplicate mobile");
    err.code = 11000;
    err.keyValue = { mobile: data.mobile };
    throw err;
  }
  const doc = {
    _id: newObjectId(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
    async populate() {
      return this;
    },
  };
  customersStore.push(doc);
  return doc;
};

// Stub OtpSession model methods
OtpSession.findOne = (query) => {
  const matches = sessionsStore.filter((s) => matchQuery(s, query));
  const latest = matches.length ? matches[matches.length - 1] : null;
  return {
    sort() {
      return makeQueryResult(latest);
    },
    then(resolve, reject) {
      return Promise.resolve(latest).then(resolve, reject);
    },
  };
};

OtpSession.create = async (data) => {
  const doc = {
    _id: newObjectId(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
    async save() {
      this.updatedAt = new Date();
      return this;
    },
  };
  sessionsStore.push(doc);
  return doc;
};

OtpSession.findOneAndUpdate = async (query, update) => {
  const matches = sessionsStore.filter((s) => matchQuery(s, query));
  const doc = matches.length ? matches[matches.length - 1] : null;
  if (!doc) return null;
  if (update && update.$set) {
    Object.assign(doc, update.$set);
  }
  doc.updatedAt = new Date();
  return doc;
};

// Stub User model for backward-compatibility test of Admin registration & auth middleware
User.findOne = (query) =>
  makeQueryResult(usersStore.find((u) => matchQuery(u, query)) || null);
User.findById = (id) =>
  makeQueryResult(usersStore.find((u) => String(u._id) === String(id)) || null);
User.create = async (data) => {
  const doc = { _id: newObjectId(), isActive: true, ...data };
  delete doc.password;
  usersStore.push(doc);
  return doc;
};

const originalFetch = global.fetch;
let msg91MockHandler = null;

global.fetch = async (url, options) => {
  if (String(url).startsWith("https://api.msg91.com/")) {
    if (!msg91MockHandler) {
      throw new Error("Unexpected MSG91 network call without mock handler");
    }
    return msg91MockHandler(url, options);
  }
  return originalFetch(url, options);
};

let server;
let baseUrl;

test.before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  global.fetch = originalFetch;
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test.beforeEach(() => {
  customersStore.length = 0;
  sessionsStore.length = 0;
  usersStore.length = 0;
  process.env.MSG91_AUTH_KEY = "test_msg91_authkey";
  process.env.OTP_RESEND_COOLDOWN_SECONDS = "30";
  msg91MockHandler = null;
});

async function apiJson(path, { method = "GET", body, token } = {}) {
  const res = await originalFetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json();
  return { status: res.status, data };
}

test("Scenario 1 & 7: Valid Indian mobile, MSG91 OTP verification, and successful registration", async () => {
  const mobile = "9876543210";

  const check = await apiJson(`/api/auth/check-mobile?mobile=${mobile}`);
  assert.equal(check.status, 200);
  assert.equal(check.data.available, true);
  assert.equal(check.data.identifier, "919876543210");

  const sendRes = await apiJson("/api/auth/send-otp", {
    method: "POST",
    body: { mobile },
  });
  assert.equal(sendRes.status, 200);
  assert.equal(sendRes.data.identifier, "919876543210");

  msg91MockHandler = async (url, options) => {
    assert.equal(options.headers.authkey, "test_msg91_authkey");
    const parsedBody = JSON.parse(options.body);
    assert.equal(parsedBody["access-token"], "msg91-jwt-token-valid-1");
    return new Response(
      JSON.stringify({ type: "success", message: "919876543210" }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    );
  };

  const verifyRes = await apiJson("/api/auth/verify-otp", {
    method: "POST",
    body: { mobile, accessToken: "msg91-jwt-token-valid-1" },
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.verified, true);
  assert.ok(verifyRes.data.verificationToken);

  const regRes = await apiJson("/api/auth/register", {
    method: "POST",
    body: {
      fullName: "Rahul Patel",
      mobile,
      email: "rahul@example.com",
      city: "Ahmedabad",
      verificationToken: verifyRes.data.verificationToken,
    },
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.data.success, true);
  assert.match(regRes.data.data.registrationId, /^REG-\d{8}-[A-F0-9]{6}$/);
  assert.equal(regRes.data.data.otpVerified, true);
  assert.equal(regRes.data.data.city, "Ahmedabad");

  // Same verificationToken cannot be reused
  const replayReg = await apiJson("/api/auth/register", {
    method: "POST",
    body: {
      fullName: "Rahul Patel",
      mobile,
      verificationToken: verifyRes.data.verificationToken,
    },
  });
  assert.equal(replayReg.status, 409);
});

test("Scenario 2: Incorrect OTP rejected by MSG91", async () => {
  const mobile = "9876543211";
  await apiJson("/api/auth/send-otp", { method: "POST", body: { mobile } });

  msg91MockHandler = async () =>
    new Response(
      JSON.stringify({ type: "error", message: "Invalid Access Token" }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    );

  const verifyRes = await apiJson("/api/auth/verify-otp", {
    method: "POST",
    body: { mobile, accessToken: "wrong-otp-token" },
  });
  assert.equal(verifyRes.status, 401);
  assert.equal(verifyRes.data.success, false);
});

test("Scenario 3: Expired OTP token and expired session rejected", async () => {
  const mobile = "9876543212";
  await apiJson("/api/auth/send-otp", { method: "POST", body: { mobile } });

  msg91MockHandler = async () =>
    new Response(
      JSON.stringify({ type: "error", message: "Token has expired" }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    );

  const verifyRes = await apiJson("/api/auth/verify-otp", {
    method: "POST",
    body: { mobile, accessToken: "expired-msg91-token" },
  });
  assert.equal(verifyRes.status, 401);
  assert.match(verifyRes.data.message, /expired/i);

  // Also test expired verificationToken JWT on /register
  const expiredJwt = jwt.sign(
    { purpose: "customer_otp_register", sessionId: newObjectId(), mobile },
    process.env.JWT_SECRET,
    { expiresIn: -10 },
  );
  const regRes = await apiJson("/api/auth/register", {
    method: "POST",
    body: { fullName: "Expired User", mobile, verificationToken: expiredJwt },
  });
  assert.equal(regRes.status, 401);
});

test("Scenario 4: Resend OTP enforces cooldown and allows resend after cooldown", async () => {
  const mobile = "9876543213";

  const first = await apiJson("/api/auth/send-otp", {
    method: "POST",
    body: { mobile },
  });
  assert.equal(first.status, 200);
  assert.equal(first.data.sendCount, 1);

  // Immediate resend should be blocked by 30s cooldown
  const tooFast = await apiJson("/api/auth/send-otp", {
    method: "POST",
    body: { mobile },
  });
  assert.equal(tooFast.status, 429);

  // Simulate cooldown elapsed
  sessionsStore[sessionsStore.length - 1].lastSentAt = new Date(
    Date.now() - 31_000,
  );

  const resend = await apiJson("/api/auth/send-otp", {
    method: "POST",
    body: { mobile },
  });
  assert.equal(resend.status, 200);
  assert.equal(resend.data.sendCount, 2);
});

test("Scenario 5: Duplicate mobile number prevented across check-mobile, send-otp, and register", async () => {
  const mobile = "9876543214";
  customersStore.push({
    _id: newObjectId(),
    name: "Existing Customer",
    mobile,
    phone: `+91 ${mobile}`,
    otpVerified: true,
  });

  const check = await apiJson(`/api/auth/check-mobile?mobile=+91${mobile}`);
  assert.equal(check.status, 200);
  assert.equal(check.data.available, false);
  assert.equal(check.data.exists, true);

  const sendRes = await apiJson("/api/auth/send-otp", {
    method: "POST",
    body: { mobile },
  });
  assert.equal(sendRes.status, 409);

  const regRes = await apiJson("/api/auth/register", {
    method: "POST",
    body: {
      fullName: "Duplicate User",
      mobile,
      verificationToken: jwt.sign(
        { purpose: "customer_otp_register", sessionId: newObjectId(), mobile },
        process.env.JWT_SECRET,
        { expiresIn: "5m" },
      ),
    },
  });
  assert.equal(regRes.status, 409);
});

test("Scenario 6: Invalid Indian mobile numbers rejected", async () => {
  for (const invalid of [
    "12345",
    "1234567890",
    "5555555555",
    "abcde12345",
    "",
  ]) {
    const check = await apiJson(
      `/api/auth/check-mobile?mobile=${encodeURIComponent(invalid)}`,
    );
    assert.equal(check.status, 400);

    const sendRes = await apiJson("/api/auth/send-otp", {
      method: "POST",
      body: { mobile: invalid },
    });
    assert.equal(sendRes.status, 400);
  }
});

test("Scenario 8: Backend verification failures & spoofing protection", async () => {
  const mobile = "9876543215";
  await apiJson("/api/auth/send-otp", { method: "POST", body: { mobile } });

  // 8a. Spoofed frontend flag without verificationToken must fail
  const spoofRes = await apiJson("/api/auth/register", {
    method: "POST",
    body: { fullName: "Spoof User", mobile, otpVerified: true },
  });
  assert.equal(spoofRes.status, 403);

  // 8b. MSG91 verified a different mobile number -> 403 mismatch
  msg91MockHandler = async () =>
    new Response(JSON.stringify({ type: "success", message: "919999988888" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  const mismatchRes = await apiJson("/api/auth/verify-otp", {
    method: "POST",
    body: { mobile, accessToken: "token-for-other-number" },
  });
  assert.equal(mismatchRes.status, 403);

  // 8c. MSG91 server unreachable / throws -> 502
  msg91MockHandler = async () => {
    throw new Error("ECONNREFUSED");
  };
  const netErrRes = await apiJson("/api/auth/verify-otp", {
    method: "POST",
    body: { mobile, accessToken: "some-token" },
  });
  assert.equal(netErrRes.status, 502);

  // 8d. Missing MSG91_AUTH_KEY -> 503
  process.env.MSG91_AUTH_KEY = "";
  const missingKeyRes = await apiJson("/api/auth/verify-otp", {
    method: "POST",
    body: { mobile, accessToken: "some-token" },
  });
  assert.equal(missingKeyRes.status, 503);
});

test("Backward compatibility: Existing Admin registration with password still works on POST /api/auth/register", async () => {
  const adminRes = await apiJson("/api/auth/register", {
    method: "POST",
    body: {
      name: "System Admin",
      email: "admin-compat@example.com",
      phone: "+91 9876543200",
      password: "Password@123",
      role: "admin",
    },
  });
  assert.equal(adminRes.status, 201);
  assert.equal(adminRes.data.success, true);
  assert.ok(adminRes.data.token);
});

test("Staff Customer creation: supports both Without OTP and With OTP modes", async () => {
  const empId = newObjectId();
  usersStore.push({
    _id: empId,
    name: "Staff Employee",
    email: "emp@example.com",
    role: "employee",
    isActive: true,
  });
  const empToken = jwt.sign(
    { id: empId, role: "employee" },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );

  // 1. Without OTP mode saves directly with otpVerified: false
  const withoutOtpRes = await apiJson("/api/customers", {
    method: "POST",
    token: empToken,
    body: {
      name: "Walk-in Customer",
      phone: "9876500001",
      refName: "Ramesh",
      village: "Sanand",
      withOtp: false,
    },
  });
  assert.equal(withoutOtpRes.status, 201);
  assert.equal(withoutOtpRes.data.data.otpVerified, false);

  // 1b. Invalid mobile number in Without OTP mode must fail with 400
  const invalidPhoneRes = await apiJson("/api/customers", {
    method: "POST",
    token: empToken,
    body: {
      name: "Bad Phone Customer",
      phone: "12345abc",
      withOtp: false,
    },
  });
  assert.equal(invalidPhoneRes.status, 400);

  // 2. With OTP mode without verificationToken must fail with 403
  const missingTokenRes = await apiJson("/api/customers", {
    method: "POST",
    token: empToken,
    body: {
      name: "Unverified Customer",
      phone: "9876500002",
      withOtp: true,
    },
  });
  assert.equal(missingTokenRes.status, 403);

  // 3. With OTP mode with verified MSG91 token saves otpVerified: true & registrationId
  await apiJson("/api/auth/send-otp", {
    method: "POST",
    body: { mobile: "9876500002" },
  });
  msg91MockHandler = async () =>
    new Response(JSON.stringify({ type: "success", message: "919876500002" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  const verifyRes = await apiJson("/api/auth/verify-otp", {
    method: "POST",
    body: { mobile: "9876500002", accessToken: "staff-msg91-jwt" },
  });
  assert.equal(verifyRes.status, 200);

  const withOtpRes = await apiJson("/api/customers", {
    method: "POST",
    token: empToken,
    body: {
      name: "Verified Customer",
      phone: "9876500002",
      refName: "Mahesh",
      village: "Kalol",
      withOtp: true,
      verificationToken: verifyRes.data.verificationToken,
    },
  });
  assert.equal(withOtpRes.status, 201);
  assert.equal(withOtpRes.data.data.otpVerified, true);
  assert.match(
    withOtpRes.data.data.registrationId,
    /^REG-\d{8}-[A-F0-9]{6}$/
  );
});
