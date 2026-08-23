import express from 'express';
import bcrypt from 'bcryptjs';
import { query, getOne, run } from '../db/database.js';
import { generateToken, authenticate } from '../middleware/auth.js';

const router = express.Router();

// Register Patient
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }

    const existing = await getOne(`SELECT id FROM users WHERE email = ?`, [email]);
    if (existing) {
      return res.status(400).json({ error: 'User with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    const userRole = role && ['PATIENT', 'DOCTOR', 'ADMIN'].includes(role) ? role : 'PATIENT';

    const result = await run(
      `INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)`,
      [name, email, passwordHash, userRole, phone || '']
    );

    const user = { id: result.lastID, name, email, role: userRole, phone };
    const token = generateToken(user);

    res.status(201).json({ message: 'Registration successful', token, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await getOne(`SELECT * FROM users WHERE email = ?`, [email]);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials. User not found.' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials. Password incorrect.' });
    }

    const token = generateToken(user);
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, phone: user.phone }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get current user profile
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await getOne(`SELECT id, name, email, role, phone FROM users WHERE id = ?`, [req.user.id]);
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Demo login switch helper (allows instant demo login for evaluation)
router.get('/demo-accounts', async (req, res) => {
  try {
    const users = await query(`
      SELECT u.id, u.name, u.email, u.role, dp.specialization 
      FROM users u
      LEFT JOIN doctor_profiles dp ON u.id = dp.user_id
      ORDER BY u.role, u.id
    `);
    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
