const express = require("express");
const {
  createCustomer,
  getAllCustomers,
  getCustomerStats,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
} = require("../controllers/customerController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();

router.use(protect, authorize("admin", "employee"));

/**
 * @swagger
 * /api/customers/stats:
 *   get:
 *     summary: Get customer entry statistics
 *     description: Admin gets overall counts and breakdown by employee; Employee gets their own counts.
 *     tags: [Customers]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Customer statistics
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/stats", getCustomerStats);

/**
 * @swagger
 * /api/customers:
 *   post:
 *     summary: Add a new customer entry (Employee & Admin)
 *     tags: [Customers]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CustomerCreateInput'
 *     responses:
 *       201:
 *         description: Customer entry created successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.post("/", createCustomer);

/**
 * @swagger
 * /api/customers:
 *   get:
 *     summary: Get customer entries
 *     description: Admin sees ALL customers from all employees (with optional createdBy filter). Employee sees only entries they created.
 *     tags: [Customers]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by name, email, phone, company, address, or purpose
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [active, pending, completed, inactive]
 *       - in: query
 *         name: createdBy
 *         schema:
 *           type: string
 *         description: (Admin only) Filter customers created by a specific employee ID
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
 *         description: Paginated list of customer entries
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/", getAllCustomers);

/**
 * @swagger
 * /api/customers/{id}:
 *   get:
 *     summary: Get single customer entry by ID
 *     description: Admin can view any customer; Employee can only view entries they created.
 *     tags: [Customers]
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
 *         description: Customer entry details
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer not found
 */
router.get("/:id", getCustomerById);

/**
 * @swagger
 * /api/customers/{id}:
 *   put:
 *     summary: Update a customer entry by ID
 *     description: Admin can update any customer; Employee can only update entries they created.
 *     tags: [Customers]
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
 *             $ref: '#/components/schemas/CustomerUpdateInput'
 *     responses:
 *       200:
 *         description: Customer entry updated successfully
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer not found
 */
router.put("/:id", updateCustomer);

/**
 * @swagger
 * /api/customers/{id}:
 *   patch:
 *     summary: Partially update a customer entry by ID
 *     description: Admin can update any customer; Employee can only update entries they created.
 *     tags: [Customers]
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
 *             $ref: '#/components/schemas/CustomerUpdateInput'
 *     responses:
 *       200:
 *         description: Customer entry updated successfully
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer not found
 */
router.patch("/:id", updateCustomer);

/**
 * @swagger
 * /api/customers/{id}:
 *   delete:
 *     summary: Delete a customer entry by ID
 *     description: Admin can delete any customer; Employee can only delete entries they created.
 *     tags: [Customers]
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
 *         description: Customer entry deleted successfully
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer not found
 */
router.delete("/:id", deleteCustomer);

module.exports = router;
