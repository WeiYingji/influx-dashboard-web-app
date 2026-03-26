import 'express';

declare module 'express-serve-static-core' {
  interface Request {
    user?: (AuthJwtClaims & {
      // JWT standard fields (added by your verifier)
      iat?: number;
      exp?: number;
      // Accept any legacy/alt keys some code might set:
      orgId?: string;        // if some handlers still use orgId
      influxOrgId?: string;  // if some handlers still use influxOrgId
    }) | undefined;
  }
}
