const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Role-Based Customer Register System API',
      version: '1.0.0',
      description:
        'Backend API for a two-role (Admin & Employee) Customer Register System.\n\n' +
        '**Workflow:**\n' +
        '1. Register an Admin via `POST /api/auth/register` (or log in via `POST /api/auth/login`).\n' +
        '2. Click **Authorize** and paste only the JWT `token` value (Swagger automatically adds `Bearer `).\n' +
        '3. **Admin only**: Create, list, view, update, and delete Employees via `/api/employees` (requires Admin JWT).\n' +
        '4. **Employee & Admin**: Add Customer entries via `POST /api/customers`.\n' +
        '5. **Admin** can view, filter, update, and delete **all** customers across all employees; **Employees** can view and manage **their own** customer entries.',
    },
    servers: [
      {
        url: 'http://localhost:{port}',
        description: 'Local development server',
        variables: {
          port: {
            default: process.env.PORT || '5000',
          },
        },
      },
    ],
    tags: [
      { name: 'Auth', description: 'Admin registration, login, and profile endpoints' },
      { name: 'Admins', description: 'Admin account CRUD (Admin only)' },
      { name: 'Employees', description: 'Employee account CRUD (Admin only)' },
      { name: 'Customers', description: 'Customer register entry CRUD (Employee & Admin)' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Paste only the JWT token from /api/auth/login or /api/auth/register (without "Bearer ")',
        },
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            _id: { type: 'string', example: '665f1b2c3d4e5f6a7b8c9d0e' },
            name: { type: 'string', example: 'Sagar Shah' },
            email: { type: 'string', format: 'email', example: 'sagar@example.com' },
            phone: { type: 'string', example: '+91 9876543210' },
            role: { type: 'string', enum: ['admin', 'employee'], example: 'employee' },
            isActive: { type: 'boolean', example: true },
            createdBy: {
              oneOf: [
                { type: 'string', nullable: true },
                {
                  type: 'object',
                  properties: {
                    _id: { type: 'string' },
                    name: { type: 'string' },
                    email: { type: 'string' },
                    role: { type: 'string' },
                  },
                },
              ],
            },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        Customer: {
          type: 'object',
          properties: {
            _id: { type: 'string', example: '665f1b2c3d4e5f6a7b8c9d11' },
            name: { type: 'string', example: 'Rahul Sharma' },
            email: { type: 'string', format: 'email', example: 'rahul@example.com' },
            phone: { type: 'string', example: '+91 9988776655' },
            refName: { type: 'string', example: 'Mahesh Patel' },
            village: { type: 'string', example: 'Sanand' },
            address: { type: 'string', example: '123 MG Road, Ahmedabad' },
            company: { type: 'string', example: 'Acme Pvt Ltd' },
            purpose: { type: 'string', example: 'Product inquiry' },
            notes: { type: 'string', example: 'Follow up on Monday' },
            status: {
              type: 'string',
              enum: ['active', 'pending', 'completed', 'inactive'],
              example: 'active',
            },
            createdBy: {
              type: 'object',
              properties: {
                _id: { type: 'string' },
                name: { type: 'string' },
                email: { type: 'string' },
                role: { type: 'string' },
              },
            },
            updatedBy: {
              type: 'object',
              nullable: true,
              properties: {
                _id: { type: 'string' },
                name: { type: 'string' },
                email: { type: 'string' },
                role: { type: 'string' },
              },
            },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        RegisterAdminInput: {
          type: 'object',
          required: ['name', 'email', 'password'],
          properties: {
            name: { type: 'string', example: 'Admin User' },
            email: { type: 'string', format: 'email', example: 'admin@example.com' },
            phone: { type: 'string', example: '+91 9876543210' },
            password: { type: 'string', minLength: 6, example: 'Admin@123' },
          },
        },
        LoginInput: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', format: 'email', example: 'admin@example.com' },
            password: { type: 'string', example: 'Admin@123' },
          },
        },
        UserCreateInput: {
          type: 'object',
          required: ['name', 'email', 'password'],
          properties: {
            name: { type: 'string', example: 'John Doe' },
            email: { type: 'string', format: 'email', example: 'employee@example.com' },
            phone: { type: 'string', example: '+91 9123456789' },
            password: { type: 'string', minLength: 6, example: 'Emp@123' },
            isActive: { type: 'boolean', default: true },
          },
        },
        UserUpdateInput: {
          type: 'object',
          properties: {
            name: { type: 'string', example: 'John Updated' },
            email: { type: 'string', format: 'email', example: 'john.updated@example.com' },
            phone: { type: 'string', example: '+91 9123456789' },
            password: { type: 'string', minLength: 6, example: 'NewPass@123' },
            isActive: { type: 'boolean', example: true },
          },
        },
        CustomerCreateInput: {
          type: 'object',
          required: ['name', 'phone'],
          properties: {
            name: { type: 'string', example: 'Rahul Sharma' },
            email: { type: 'string', format: 'email', example: 'rahul@example.com' },
            phone: { type: 'string', example: '+91 9988776655' },
            refName: { type: 'string', example: 'Mahesh Patel' },
            village: { type: 'string', example: 'Sanand' },
            address: { type: 'string', example: '123 MG Road, Ahmedabad' },
            company: { type: 'string', example: 'Acme Pvt Ltd' },
            purpose: { type: 'string', example: 'New registration' },
            notes: { type: 'string', example: 'Walk-in customer' },
            status: {
              type: 'string',
              enum: ['active', 'pending', 'completed', 'inactive'],
              default: 'active',
            },
          },
        },
        CustomerUpdateInput: {
          type: 'object',
          properties: {
            name: { type: 'string', example: 'Rahul Sharma' },
            email: { type: 'string', format: 'email', example: 'rahul@example.com' },
            phone: { type: 'string', example: '+91 9988776655' },
            refName: { type: 'string', example: 'Mahesh Patel' },
            village: { type: 'string', example: 'Sanand' },
            address: { type: 'string', example: '456 SG Highway, Ahmedabad' },
            company: { type: 'string', example: 'Acme Pvt Ltd' },
            purpose: { type: 'string', example: 'Follow-up' },
            notes: { type: 'string', example: 'Verified documents' },
            status: {
              type: 'string',
              enum: ['active', 'pending', 'completed', 'inactive'],
            },
          },
        },
        Pagination: {
          type: 'object',
          properties: {
            total: { type: 'integer', example: 25 },
            page: { type: 'integer', example: 1 },
            limit: { type: 'integer', example: 20 },
            totalPages: { type: 'integer', example: 2 },
          },
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string', example: 'Error message description' },
          },
        },
      },
    },
  },
  apis: ['./src/routes/*.js'],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
