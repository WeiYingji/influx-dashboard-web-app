// src/swagger.ts
import swaggerJSDoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";
import { Express } from "express";

export function registerSwagger(app: Express) {
  const swaggerOptions: swaggerJSDoc.Options = {
    definition: {
      openapi: "3.0.0",
      info: {
        title: "Influx No-Code Backend API",
        version: "1.0.0",
        description: "Generated from JSDoc @openapi comments"
      },
      servers: [{ url: "http://localhost:4000" }],
      components: {
        securitySchemes: {
          BearerAuth: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
            description: "Enter JWT token without 'Bearer ' prefix",
          },
        },
        security: [{ BearerAuth: [] }],
        schemas: {
          LoginRequest: {
            type: "object",
            required: ["username", "password"],
            properties: {
              username: { type: "string", example: "admin" },
              password: { type: "string", example: "adminpassword" }
            }
          }, LoginSuccessResponse: {
            type: "object",
            required: ["code", "message", "data"],
            properties: {
              data: {
                type: "object",
                required: ["token", "user"],
                properties: {
                  token: {
                    type: "string",
                    description: "JWT token",
                    example:
                      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI4ZTY0YWZjNS0wZjU5LTQ1NDYtYWQwOC1mMDQ0MTE1N2ExYTIiLCJkZWZhdWx0T3JnSWQiOiIxMTI4ZDQwOTE0MDIyMWJkIiwiaW5mbHV4VXNlcklkIjoiMGY3MDhjMjI4NDQ5NTAwMCIsImluZmx1eFVzZXJOYW1lIjoidGVzdHVzZXIiLCJ2IjoxMSwiaWF0IjoxNzU3MDAwODkwLCJleHAiOjE3NTcwMDQ0OTB9.Ddc2_jccywFANbL7J6OPqeoW8i7ge5HHcP48eN2JpPw",
                  },
                  user: {
                    type: "object",
                    properties: {
                      id: { type: "string", example: "0f708c22..." },
                      name: { type: "string", example: "testuser" },
                      orgId: { type: "string", example: "1128d409..." },
                    },
                  },
                },
              },
            },
          },
          ErrorResponse: {   // shared error schema
            type: "object",
            properties: {
              code: { type: "integer", example: 400 },
              message: { type: "string", example: "Bad Request" }
            }
          }, Node: {
            type: "object",
            properties: {
              id: { type: "string", format: "uuid", example: "e1309d79-15b2-406f-9bc1-c0cdffc9eb8c" },
              name: { type: "string", example: "Australia" },
              type: { type: "string", enum: ["folder", "query"], example: "folder" },
              parentId: { type: "string", nullable: true, example: null },
              sortOrder: { type: "integer", example: 0 },
              createdAt: { type: "string", format: "date-time", example: "2025-09-23T12:34:56.000Z" },
              updatedAt: { type: "string", format: "date-time", example: "2025-09-23T12:40:10.000Z" },
            },
          },
          VirtualRoot: {
            type: "object",
            properties: {
              id: { type: "string", example: "ROOT" },
              name: { type: "string", example: "Root" },
              type: { type: "string", enum: ["folder"], example: "folder" },
              parentId: { type: "string", nullable: true, example: null },
              sortOrder: { type: "integer", example: 0 },
              children: {
                type: "array",
                items: { $ref: "#/components/schemas/Node" },
              },
            }
          }
        }
      }
      

    },
    apis: [
      "src/routes/**/*.ts",   // local dev
      "src/**/*.ts",
      "dist/routes/**/*.js",  // Docker dev
      "dist/**/*.js"
    ],
  };

  const spec = swaggerJSDoc(swaggerOptions);
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(spec));
  app.get("/docs.json", (_req, res) => res.json(spec));
}
