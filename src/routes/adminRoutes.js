const express = require("express");
const {
  createUserByRole,
  listUsersByRole,
  getUserByRole,
  updateUserByRole,
  deleteUserByRole,
} = require("../controllers/userController");
const { protect, adminOnly } = require("../middleware/auth");

const router = express.Router();

router.use(protect, adminOnly);

/**
 * @swagger
 * /api/admins:
 *   post:
 *     summary: Create a new Admin (Admin only)
 *     tags: [Admins]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UserCreateInput'
 *     responses:
 *       201:
 *         description: Admin created successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (Admin role required)
 *       409:
 *         description: Email already exists
 */
router.post("/", createUserByRole("admin"));

/**
 * @swagger
 * /api/admins:
 *   get:
 *     summary: List all Admins (Admin only)
 *     tags: [Admins]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by name, email, or phone
 *       - in: query
 *         name: isActive
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *     responses:
 *       200:
 *         description: Paginated list of admins
 */
router.get("/", listUsersByRole("admin"));

/**
 * @swagger
 * /api/admins/{id}:
 *   get:
 *     summary: Get single Admin by ID (Admin only)
 *     tags: [Admins]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Admin details
 *       404:
 *         description: Admin not found
 */
router.get("/:id", getUserByRole("admin"));

/**
 * @swagger
 * /api/admins/{id}:
 *   put:
 *     summary: Update an Admin by ID (Admin only)
 *     tags: [Admins]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UserUpdateInput'
 *     responses:
 *       200:
 *         description: Admin updated successfully
 *       404:
 *         description: Admin not found
 */
router.put("/:id", updateUserByRole("admin"));

/**
 * @swagger
 * /api/admins/{id}:
 *   patch:
 *     summary: Partially update an Admin by ID (Admin only)
 *     tags: [Admins]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UserUpdateInput'
 *     responses:
 *       200:
 *         description: Admin updated successfully
 *       404:
 *         description: Admin not found
 */
router.patch("/:id", updateUserByRole("admin"));

/**
 * @swagger
 * /api/admins/{id}:
 *   delete:
 *     summary: Delete an Admin by ID (Admin only)
 *     tags: [Admins]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Admin deleted successfully
 *       400:
 *         description: Cannot delete own admin account
 *       404:
 *         description: Admin not found
 */
router.delete("/:id", deleteUserByRole("admin"));

module.exports = router;
