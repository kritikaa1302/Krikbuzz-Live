import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { User } from "../models/User";
import { env } from "../config/env";

const router = Router();

const signupSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(72),
  name: z.string().trim().min(2).max(50)
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

function createToken(user: { id: string; email: string; name: string; role: "fan" | "admin" }) {
  return jwt.sign(
    { email: user.email, name: user.name, role: user.role },
    env.jwtSecret,
    { subject: user.id, expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"] }
  );
}

router.post("/signup", async (req, res, next) => {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid signup details", errors: parsed.error.flatten() });

    const email = parsed.data.email.toLowerCase();
    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ message: "Email is already registered" });

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    // Public signup always creates a fan. Admin accounts are seeded from server env.
    const user = await User.create({ name: parsed.data.name, email, passwordHash, role: "fan" });
    const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role as "fan" | "admin" };
    return res.status(201).json({ token: createToken(safeUser), user: safeUser });
  } catch (error) {
    next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid login details" });

    const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select("+passwordHash");
    if (!user) return res.status(401).json({ message: "Invalid email or password" });

    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) return res.status(401).json({ message: "Invalid email or password" });

    const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role as "fan" | "admin" };
    return res.json({ token: createToken(safeUser), user: safeUser });
  } catch (error) {
    next(error);
  }
});

export default router;
