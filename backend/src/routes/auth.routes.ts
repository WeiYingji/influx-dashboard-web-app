// FIXME: user auth and influxdb integration

import express, { type Request, type Response, type NextFunction } from 'express';
import { AppError } from '../middlewares/error.middleware';
import {authMiddleware} from '../middlewares/auth.middleware';
import axios, { AxiosRequestConfig } from "axios";
import { AppDataSource } from '../data-source';
import { User } from '../entities/User';
import { signToken, AuthJwtClaims,verifyToken } from '../utils/jwt';


const router = express.Router();


const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) =>
      Promise.resolve(fn(req, res, next)).catch(next);


/**
 * @openapi
 * /auth/login:
 *   post:
 *     summary: User login
 *     description: Authenticate a user and return a JWT along with user/org info.
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, password]
 *             properties:
 *               username:
 *                 type: string
 *                 example: admin
 *               password:
 *                 type: string
 *                 format: password
 *                 example: adminpassword
 *           example:
 *             username: admin
 *             password: adminpassword
 *     responses:
 *       '200':
 *         description: Successful login
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data]
 *               properties:
 *                 data:
 *                   type: object
 *                   required: [token, user]
 *                   properties:
 *                     token:
 *                       type: string
 *                       description: JWT token
 *                     user:
 *                       type: object
 *                       required: [id, influxUserId, influxUserName, defaultOrg]
 *                       properties:
 *                         id:
 *                           type: string
 *                         influxUserId:
 *                           type: string
 *                         influxUserName:
 *                           type: string
 *                         defaultOrg:
 *                           type: object
 *                           required: [orgId, orgName]
 *                           properties:
 *                             orgId:
 *                               type: string
 *                             orgName:
 *                               type: string
 *             example:
 *               data:
 *                 token: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *                 user:
 *                   id: 8e64afc5-0f59-4546-ad08-f0441157a1a2
 *                   influxUserId: 0f7b52f01ca91000
 *                   influxUserName: admin
 *                   defaultOrg:
 *                     orgId: 8230af517b721029
 *                     orgName: myorg
 *       '400':
 *         description: Bad request (missing fields, invalid body, etc.)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [status, code, message]
 *               properties:
 *                 status: { type: integer, example: 400 }
 *                 code: { type: string, example: BAD_REQUEST }
 *                 message: { type: string, example: Missing username or password }
 *             examples:
 *               missingFields:
 *                 value: { status: 400, code: "BAD_REQUEST", message: "Missing username or password" }
 *       '401':
 *         description: Unauthorized (invalid username or password)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [status, code, message]
 *               properties:
 *                 status: { type: integer, example: 401 }
 *                 code: { type: string, example: INVALID_PASSWORD }
 *                 message: { type: string, example: Invalid password }
 *             examples:
 *               invalidPassword:
 *                 value: { status: 401, code: "INVALID_PASSWORD", message: "Invalid password" }
 *               inactive:
 *                 value: { status: 401, code: "INVALID_ACCOUNT_STATUS", message: "your account is inactive, please concat your manager" }
 *       '500':
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [status, code, message]
 *               properties:
 *                 status: { type: integer, example: 500 }
 *                 code: { type: string, example: SERVER_ERROR }
 *                 message: { type: string, example: Unexpected server error }
 *             examples:
 *               misconfig:
 *                 value: { status: 500, code: "SERVER_MISCONFIG", message: "Server misconfigured" }
 *               signinFailed:
 *                 value: { status: 500, code: "INFLUX_SIGNIN_FAILED", message: "Signin failed: Unknown error" }
 *               lookupFailed:
 *                 value: { status: 500, code: "USER_LOOKUP_FAILED", message: "User lookup failed after signin" }
 */

router.post('/login', asyncHandler(async (req, res, next) => {

  const { username, password } = req.body;
  const user = new User()
  if (!username || !password) {
    return next (new AppError(400, 'Missing username or password', 'BAD_REQUEST'));
  }
  const BASE_URL = process.env.INFLUXDB_URL!; // http://influxdb:8086
  const ADMIN_TOKEN = process.env.DOCKER_INFLUXDB_INIT_ADMIN_TOKEN! || process.env.INFLUXDB_TOKEN;


  const influxConfig: AxiosRequestConfig = {
    headers: { Authorization: `Token ${ADMIN_TOKEN}` },
    timeout: 5000,
    proxy: false,
    validateStatus: () => true,
  };

  if (!BASE_URL || !ADMIN_TOKEN) {
    return next(new AppError(500, 'Server misconfigured', 'SERVER_MISCONFIG'));
  }

  const signin = await axios.post(
    `${BASE_URL}/api/v2/signin`,
    {},
    {
      auth: { username, password }, //auth basic
      timeout: 5000,
      proxy: false, //do not use system proxy
      validateStatus: () => true,  //catch exe by ourselves
    }
  );
  if (signin.status === 204) {
    //do it later
  } else if (signin.status === 401) {
    console.log("\n 401 ---------------\n");
    //get users
    const userResp = await axios.get(
      `${BASE_URL}/api/v2/users?name=${encodeURIComponent(username)}`,
      { ...influxConfig }

    );
    // data: { links: { self: '/api/v2/users' }, users: [ [Object] ] }
    const users: Array<{ id: string; name: string; status: string }> =
      (userResp.data && userResp.data.users) || [];

    const exists = Array.isArray(users) && users.some(u => u.name === username);
    if (exists) {
      console.log(users[0])
      if (users[0].status !== 'active') {
        return next(new AppError(401, 'your account is inactive, please concat your manager', 'INVALID_ACCOUNT_STATUS'));
      }
      return next(new AppError(401, 'Invalid password', 'INVALID_PASSWORD'));
    } else {
      return next(new AppError(404, 'User not found, please concat your manager', 'USER_NOT_FOUND'));
    }
  }else{
      return next(new AppError(signin.status, `Signin failed: ${signin.statusText || 'Unknown error'}`, 'INFLUX_SIGNIN_FAILED'));
  }
  //login successfully and start build context here.
  // GET orgs?userId=xxx, to check orgIDs specified to userId
  console.log("starting building context");
  const userRespByName = await axios.get(
    `${BASE_URL}/api/v2/users?name=${encodeURIComponent(username)}`,
    {
      ...influxConfig
    }
  );
  // const userID = (userRespByName.data && userRespByName.data.users)[0];
  const { id: userID, name: userName } = (userRespByName.data?.users ?? [])[0] ?? {};
  if (!userID) {
    return next(new AppError(500, 'User lookup failed after signin', 'USER_LOOKUP_FAILED'));
  }
  user.influxUserId = userID
  user.influxUserName = userName
  console.log("starting to get orgs")
  const orgListRes = await axios.get(
    `${BASE_URL}/api/v2/orgs?userID=${userID}`,
    {
      ...influxConfig
    }
  );
    type Org = { id: string; name: string };


  const orgs = (orgListRes.data?.orgs as Org[] ?? []).map(o => ({
    orgId: o.id,
    orgName: o.name,
  }));
  console.log("orgs is ", orgs)
  if (!orgs) {
    return next(new AppError(500, 'you are not belong to any organizations, please concat to your manager', 'ORG_BELONG_FAILED'));
  }
  user.orgObject = orgs[0]
  const userRepo = AppDataSource.getRepository(User);
  await userRepo.upsert(
    {
      influxUserId: user.influxUserId,
      influxUserName: user.influxUserName,
      orgObject: user.orgObject
    },
    { conflictPaths: ['influxUserId'] }
  );

  const saved = await userRepo.findOneOrFail({ where: { influxUserId: user.influxUserId, } });
  const claims: AuthJwtClaims = {
    sub: saved.id,
    orgObject: user.orgObject,
    influxUserId: user.influxUserId,
    influxUserName: user.influxUserName,
    JWTversion: saved.tokenVersion,
  };
  const token = signToken(claims);

  return res.status(200).json({
    data: {
      token,  // Bearer 
      user: {
        id: saved.id,
        influxUserId: saved.influxUserId,
        influxUserName: saved.influxUserName,
        defaultOrg: saved.orgObject,
      },
    },
  });
}));



/**
 * @openapi
* /auth/logout:
 *   post:
 *     summary: Logout current user
 *     description: Invalidate all existing JWTs by incrementing the user's tokenVersion (global logout). Requires Bearer token.
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Successfully logged out
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LogoutSuccessResponse'
 *             examples:
 *               success:
 *                 value:
 *                   data:
 *                     loggedOut: true
 *                     scope: all
 *                     tokenVersion: 12
 *       '401':
 *         description: Unauthorized (missing/invalid token)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               unauth:
 *                 value: { status: 401, code: "UNAUTHORIZED", message: "Unauthorized" }
 *       '500':
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               serverErr:
 *                 value: { status: 500, code: "INTERNAL_ERROR", message: "Unexpected server error" }
 */
router.post('/logout', authMiddleware, asyncHandler(async (req, res, next) => {
  
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
  if (!token) return next(new AppError(401, "No token provided", 'NO_TOKEN_PROVIDED'));
  

  let claims: AuthJwtClaims;
  try {
    claims = verifyToken(token);
  } catch {
    return next(new AppError(401, "Invalid token", 'INVALID_TOKEN'));
  }

  const userRepo = AppDataSource.getRepository(User);
  await userRepo.increment({ id: claims.sub }, 'tokenVersion', 1); // plus one after exiting, so compare two tokens

  // res.clearCookie('token', { path: '/', httpOnly: true, sameSite: 'lax', secure: true });

  return res.status(204).json();
}));

export default router;
