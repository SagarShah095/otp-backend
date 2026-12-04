const express = require('express');
const {
  createUserByRole,
  listUsersByRole,
  getUserByRole,
  updateUserByRole,
  deleteUserByRole,
} = require('../controllers/userController');
const { protect, adminOnly } = require('../middleware/auth');

const router = express.Router();

// All Employee CRUD endpoints require a valid JWT token AND role === 'admin'
router.use(protect, adminOnly);

/**
 * @swagger
 * /api/employees:
 *   post:
 *     summary: Create a new Employee (Admin only)
 *     description: Requires Admin JWT authentication. Only Admin can create Employee accounts.
 *     tags: [Employees]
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
 *         description: Employee created successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized (missing or invalid JWT token)
 *       403:
 *         description: Forbidden (Admin role required)
 *       409:
 *         description: Email already exists
 */
router.post('/', createUserByRole('employee'));

/**
 * @swagger
 * /api/employees:
 *   get:
 *     summary: Get all Employees (Admin only)
 *     description: Requires Admin JWT authentication. Only Admin can view the list of all employees.
 *     tags: [Employees]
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
 *         description: Paginated list of employees
 *       401:
 *         description: Unauthorized (missing or invalid JWT token)
 *       403:
 *         description: Forbidden (Admin role required)
 */
router.get('/', listUsersByRole('employee'));

/**
 * @swagger
 * /api/employees/{id}:
 *   get:
 *     summary: Get single Employee by ID (Admin only)
 *     tags: [Employees]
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
 *         description: Employee details with total customer entries count
 *       401:
 *         description: Unauthorized (missing or invalid JWT token)
 *       403:
 *         description: Forbidden (Admin role required)
 *       404:
 *         description: Employee not found
 */
router.get('/:id', getUserByRole('employee'));

/**
 * @swagger
 * /api/employees/{id}:
 *   put:
 *     summary: Update an Employee by ID (Admin only)
 *     tags: [Employees]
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
 *         description: Employee updated successfully
 *       401:
 *         description: Unauthorized (missing or invalid JWT token)
 *       403:
 *         description: Forbidden (Admin role required)
 *       404:
 *         description: Employee not found
 */
router.put('/:id', updateUserByRole('employee'));

/**
 * @swagger
 * /api/employees/{id}:
 *   patch:
 *     summary: Partially update an Employee by ID (Admin only)
 *     tags: [Employees]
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
 *         description: Employee updated successfully
 *       401:
 *         description: Unauthorized (missing or invalid JWT token)
 *       403:
 *         description: Forbidden (Admin role required)
 *       404:
 *         description: Employee not found
 */
router.patch('/:id', updateUserByRole('employee'));

/**
 * @swagger
 * /api/employees/{id}:
 *   delete:
 *     summary: Delete an Employee by ID (Admin only)
 *     tags: [Employees]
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
 *         description: Employee deleted successfully
 *       401:
 *         description: Unauthorized (missing or invalid JWT token)
 *       403:
 *         description: Forbidden (Admin role required)
 *       404:
 *         description: Employee not found
 */
router.delete('/:id', deleteUserByRole('employee'));

module.exports = router;
