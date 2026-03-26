import jwt, { SignOptions, Secret, JwtPayload as JwtStdPayload } from 'jsonwebtoken';

type Org = { orgId: string; orgName: string }; 

export interface AuthJwtClaims {
  sub: string;             // app user id
  orgObject?: Org;        
  influxUserId?: string;   // Influx userId
  influxUserName:string;
  JWTversion?: number;   //version for JWT
}

export type AuthenticatedJwt = AuthJwtClaims & JwtStdPayload;

const JWT_SECRET: Secret = (process.env.JWT_SECRET ?? 'change_me') as Secret;
const JWT_EXPIRES: SignOptions['expiresIn'] =
  (process.env.JWT_EXPIRES ?? '1h') as SignOptions['expiresIn'];

export function signToken(payload: AuthJwtClaims): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

export function verifyToken(token: string): AuthenticatedJwt {
  return jwt.verify(token, JWT_SECRET) as AuthenticatedJwt;
}
