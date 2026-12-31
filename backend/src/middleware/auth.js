import jwt from "jsonwebtoken";

function verifyHeader(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;

  try {
    const payload = jwt.verify(
      token,
      process.env.JWT_SECRET || "dev_secret"
    );
    return { id: payload.id, email: payload.email, name: payload.name };
  } catch {
    return null;
  }
}

export function optionalAuth(req, _res, next) {
  req.user = verifyHeader(req);
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) req.user = verifyHeader(req);
  if (!req.user) {
    return res.status(401).json({ error: "Please login first" });
  }
  next();
}