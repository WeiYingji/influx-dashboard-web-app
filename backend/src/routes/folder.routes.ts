// src/routes/folder.routes.ts
import { Router, Request, Response, NextFunction } from "express";
import { AppDataSource } from "../data-source";
import { In } from "typeorm";
import { Folder } from "../entities/Folder";
import { Query as QueryEntity } from "../entities/Query";
import { AppError } from "../middlewares/error.middleware";

/** JWT Claims attached to req.user by the auth middleware */
export type AuthJwtClaims = { sub: string; role?: string };
type AuthedRequest = Request & { user?: AuthJwtClaims };

const router = Router();

/* ------------------------- Helpers ------------------------- */
/** Convert any error to a string message */
function toMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  try { return JSON.stringify(err); } catch { return String(err); }
}

/** Parse a query parameter as boolean */
function asBool(q: unknown, def = false): boolean {
  if (q === undefined || q === null) return def;
  const s = String(q).trim().toLowerCase();
  return s === "true" || s === "1";
}

// success response helpers (统一 {data: ...})
function ok<T>(res: Response, payload: T, status = 200) {
  return res.status(status).json({ data: payload });
}
function created<T>(res: Response, payload: T) {
  return ok(res, payload, 201);
}
function noContent(res: Response) {
  return res.status(204).end(); // 204 不能带 body
}

/** Ensure single virtual root (isRoot = true) per user, create if not exists */
async function ensureVirtualRoot(ownerId: string): Promise<Folder> {
  const repo = AppDataSource.getRepository(Folder);
  let root = await repo.findOne({ where: { ownerId, isRoot: true } });
  if (!root) {
    root = repo.create({
      name: "__ROOT__",
      isRoot: true,
      ownerId,
      parentId: null,
      sortOrder: 0,
    });
    root = await repo.save(root);
  }
  if (!root) throw new AppError(500, "Failed to ensure virtual root", "server_error");
  return root;
}
async function getRootId(ownerId: string): Promise<string> {
  const root = await ensureVirtualRoot(ownerId);
  return root.id;
}

/* ------------------------- DTOs ------------------------- */
export interface QueryDTO {
  id: string;
  name: string;
  description: string | null;
  sql: string;
  params: Record<string, unknown>;
  folderId: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}
export interface FolderNodeDTO {
  id: string;
  name: string;
  isRoot: boolean;
  parentId: string | null;
  sortOrder: number;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  children: FolderNodeDTO[];
  queries: QueryDTO[];
}
function toQueryDTO(q: QueryEntity): QueryDTO {
  return {
    id: q.id,
    name: q.name,
    description: q.description,
    sql: q.sql,
    params: q.params,
    folderId: q.folderId,
    ownerId: q.ownerId,
    createdAt: q.createdAt.toISOString(),
    updatedAt: q.updatedAt.toISOString(),
  };
}
function toFolderNodeBase(f: Folder): Omit<FolderNodeDTO, "children" | "queries"> {
  return {
    id: f.id,
    name: f.name,
    isRoot: f.isRoot,
    parentId: f.parentId,
    sortOrder: f.sortOrder,
    ownerId: f.ownerId,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  };
}

/* ------------------------ Folders ------------------------- */

/**
 * @openapi
 * components:
 *   schemas:
 *     Response:
 *       type: object
 *       properties:
 *         data: {}
 *     Query:
 *       type: object
 *       properties:
 *         id: { type: string, format: uuid }
 *         name: { type: string }
 *         description: { type: string, nullable: true }
 *         sql: { type: string }
 *         params: { type: object }
 *         folderId: { type: string, format: uuid }
 *         ownerId: { type: string }
 *         createdAt: { type: string, format: date-time }
 *         updatedAt: { type: string, format: date-time }
 *     QueryResponse:
 *       allOf:
 *         - $ref: '#/components/schemas/Response'
 *         - type: object
 *           properties:
 *             data: { $ref: '#/components/schemas/Query' }
 *     QueryListResponse:
 *       allOf:
 *         - $ref: '#/components/schemas/Response'
 *         - type: object
 *           properties:
 *             data:
 *               type: array
 *               items: { $ref: '#/components/schemas/Query' }
 *     Folder:
 *       type: object
 *       properties:
 *         id: { type: string, format: uuid }
 *         name: { type: string }
 *         isRoot: { type: boolean }
 *         parentId: { type: string, format: uuid, nullable: true }
 *         sortOrder: { type: integer }
 *         ownerId: { type: string }
 *         createdAt: { type: string, format: date-time }
 *         updatedAt: { type: string, format: date-time }
 *     FolderResponse:
 *       allOf:
 *         - $ref: '#/components/schemas/Response'
 *         - type: object
 *           properties:
 *             data: { $ref: '#/components/schemas/Folder' }
 *     FolderNode:
 *       allOf:
 *         - $ref: '#/components/schemas/Folder'
 *         - type: object
 *           properties:
 *             children:
 *               type: array
 *               items: { $ref: '#/components/schemas/FolderNode' }
 *             queries:
 *               type: array
 *               items: { $ref: '#/components/schemas/Query' }
 *     FolderNodeResponse:
 *       allOf:
 *         - $ref: '#/components/schemas/Response'
 *         - type: object
 *           properties:
 *             data: { $ref: '#/components/schemas/FolderNode' }
 *     FolderChildrenResponse:
 *       allOf:
 *         - $ref: '#/components/schemas/Response'
 *         - type: object
 *           properties:
 *             data:
 *               type: object
 *               properties:
 *                 folder: { $ref: '#/components/schemas/Folder' }
 *                 children:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/FolderNode' }
 *                 queries:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Query' }
 */

/**
 * @openapi
 * /folders:
 *   post:
 *     summary: Create a new folder
 *     description: Creates a new folder. If no parentId is provided, it will be created under virtual root
 *     tags: [Folders]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string }
 *               parentId: { type: string, format: uuid }
 *               sortOrder: { type: integer, default: 0 }
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       201:
 *         description: Folder created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/FolderResponse'
 * 
 */
router.post("/", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    const { name, parentId, sortOrder = 0 } =
      (req.body ?? {}) as { name?: string; parentId?: string | null; sortOrder?: number };
    if (!name || !name.trim()) return next(new AppError(400, "name is required", "validation_error"));

    const root = await ensureVirtualRoot(userId);
    if (!root) return next(new AppError(500, "Failed to create virtual root", "server_error"));

    const pid = (!parentId || (typeof parentId === "string" && parentId.trim() === "")) ? root.id : parentId as string;

    const parent = await AppDataSource.getRepository(Folder).findOne({
      where: { id: pid, ownerId: userId },
    });

    if (!parent) {
      if (pid === root.id) {
        return next(new AppError(500, "Virtual root not found", "server_error"));
      } else {
        return next(new AppError(404, "Specified parent folder does not exist", "not_found"));
      }
    }

    const repo = AppDataSource.getRepository(Folder);
    const f = repo.create({
      name: name.trim(),
      isRoot: false,
      ownerId: userId,
      parentId: pid,
      sortOrder: Number.isFinite(sortOrder) ? Number(sortOrder) : 0,
    });
    const saved = await repo.save(f);
    return created(res, saved);
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});

/**
 * @openapi
 * /folders/{id}:
 *   patch:
 *     summary: Update folder name or sort order
 *     tags: [Folders]
 *     security: [ { BearerAuth: [] } ]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               sortOrder: { type: integer }
 *     responses:
 *       200:
 *         description: Updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/FolderResponse'
 */
router.patch("/:id", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    const { id } = req.params as { id: string };
    const { name, sortOrder } = (req.body ?? {}) as { name?: string; sortOrder?: number };

    const repo = AppDataSource.getRepository(Folder);
    const folder = await repo.findOne({ where: { id, ownerId: userId } });
    if (!folder) return next(new AppError(404, "Folder not found", "not_found"));

    if (name !== undefined) folder.name = name.trim();
    if (sortOrder !== undefined) folder.sortOrder = Number(sortOrder);

    const saved = await repo.save(folder);
    return ok(res, saved);
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});

/**
 * @openapi
 * /folders/{id}:
 *   delete:
 *     summary: Delete a folder (cascade). Virtual root cannot be deleted.
 *     tags: [Folders]
 *     security: [ { BearerAuth: [] } ]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       204: { description: Deleted }
 */
router.delete("/:id", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    const { id } = req.params as { id: string };
    const repo = AppDataSource.getRepository(Folder);
    const folder = await repo.findOne({ where: { id, ownerId: userId } });
    if (!folder) return next(new AppError(404, "Folder not found", "not_found"));
    if (folder.isRoot) return next(new AppError(400, "Cannot delete virtual root", "validation_error"));

    await repo.remove(folder);
    return noContent(res);
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});

/**
 * @openapi
 * /folders/{id}/move:
 *   put:
 *     summary: Move a folder to a new parent (prevents cycles)
 *     tags: [Folders]
 *     security: [ { BearerAuth: [] } ]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [newParentId]
 *             properties:
 *               newParentId: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Moved
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/Folder'
 */
router.put("/:id/move", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    const { id } = req.params as { id: string };
    const { newParentId } = (req.body ?? {}) as { newParentId?: string };
    if (!newParentId) return next(new AppError(400, "newParentId is required", "validation_error"));

    const repo = AppDataSource.getRepository(Folder);
    const folder = await repo.findOne({ where: { id, ownerId: userId } });
    if (!folder) return next(new AppError(404, "Folder not found", "not_found"));
    if (folder.isRoot) return next(new AppError(400, "Cannot move virtual root", "validation_error"));

    const newParent = await repo.findOne({ where: { id: newParentId, ownerId: userId } });
    if (!newParent) return next(new AppError(404, "New parent not found", "not_found"));

    // cycle check
    const all = await repo.find({ where: { ownerId: userId } });
    const childrenByParent = new Map<string | null, string[]>();
    for (const f of all) {
      const key = f.parentId ?? null;
      const list = childrenByParent.get(key);
      if (list) list.push(f.id);
      else childrenByParent.set(key, [f.id]);
    }
    const stack: string[] = [id];
    const descendants = new Set<string>();
    while (stack.length) {
      const cur = stack.pop() as string;
      const kids = childrenByParent.get(cur) ?? [];
      for (const cid of kids) {
        if (!descendants.has(cid)) {
          descendants.add(cid);
          stack.push(cid);
        }
      }
    }
    if (descendants.has(newParentId)) {
      return next(new AppError(400, "Cannot move a folder into its own descendant", "validation_error"));
    }

    // Start a transaction to ensure all updates succeed or fail together
    await AppDataSource.transaction(async (transactionalEntityManager) => {
      // Update folder's parent
      folder.parentId = newParentId;
      const saved = await transactionalEntityManager.save(folder);

      // Find all descendant folders recursively (we already have them in descendants Set)
      const allFolderIds = [...descendants, folder.id];

      // Update all queries under the moved folders
      await transactionalEntityManager
        .getRepository(QueryEntity)
        .createQueryBuilder()
        .update()
        .set({ updatedAt: new Date() }) // Touch updatedAt to trigger change events
        .where("folderId IN (:...folderIds)", { folderIds: allFolderIds })
        .execute();

      return saved;
    }).then((saved) => {
      return ok(res, saved);
    });
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});

/**
 * @openapi
 * /folders/{id}/children:
 *   get:
 *     summary: Get folder's children (lazy)
 *     tags: [Folders]
 *     security: [ { BearerAuth: [] } ]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: includeQueries
 *         schema: { type: boolean, default: true }
 *     responses:
 *       200:
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/FolderChildrenResponse'
 */
router.get("/:id/children", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    let { id } = req.params as { id: string };
    const includeQueries = asBool(req.query.includeQueries, true);

    const folderRepo = AppDataSource.getRepository(Folder);
    const queryRepo = AppDataSource.getRepository(QueryEntity);

    // For any invalid folder id, empty string, or "root", use virtual root
    let folder: Folder;
    try {
      if (!id || id === "" || id === "root") {
        folder = await ensureVirtualRoot(userId);
      } else {
        const found = await folderRepo.findOne({ where: { id, ownerId: userId } });
        if (!found) {
          // If folder not found, fallback to virtual root
          folder = await ensureVirtualRoot(userId);
        } else {
          folder = found;
        }
      }
      id = folder.id; // Use the resolved folder id for subsequent queries
    } catch (_err) {
      return next(new AppError(500, "Failed to resolve folder", "server_error"));
    }

    const children = await folderRepo.find({
      where: { ownerId: userId, parentId: id },
      order: { sortOrder: "ASC", name: "ASC" },
    });

    // Get queries for all child folders in one query if includeQueries is true
    const childQueries = includeQueries
      ? await queryRepo.find({
        where: {
          ownerId: userId,
          folderId: In(children.map(c => c.id))
        },
        order: { createdAt: "DESC" },
      })
      : [];

    // Group queries by folderId for easy lookup
    const queriesByFolder = new Map<string, QueryEntity[]>();
    for (const q of childQueries) {
      const list = queriesByFolder.get(q.folderId) || [];
      list.push(q);
      queriesByFolder.set(q.folderId, list);
    }

    const nodeChildren: FolderNodeDTO[] = children.map((c) => ({
      ...toFolderNodeBase(c),
      children: [],
      queries: (queriesByFolder.get(c.id) || []).map(toQueryDTO),
    }));

    const queries = includeQueries
      ? await queryRepo.find({
        where: { ownerId: userId, folderId: id },
        order: { createdAt: "DESC" },
      })
      : [];

    const payload = {
      folder: toFolderNodeBase(folder),
      children: nodeChildren,
      queries: queries.map(toQueryDTO),
    };
    return ok(res, payload);
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});

/* ------------------------- Queries ------------------------ */

/**
 * @openapi
 * /folders/{folderId}/queries:
 *   post:
 *     summary: Create a query in a folder (use 'root' for virtual root)
 *     tags: [Queries]
 *     security: [ { BearerAuth: [] } ]
 *     parameters:
 *       - in: path
 *         name: folderId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, sql]
 *             properties:
 *               name: { type: string }
 *               description: { type: string, nullable: true }
 *               sql: { type: string }
 *               params: { type: object }
 *     responses:
 *       201:
 *         description: Query created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/QueryResponse'
 *   get:
 *     summary: List queries directly under a folder
 *     tags: [Queries]
 *     security: [ { BearerAuth: [] } ]
 *     parameters:
 *       - in: path
 *         name: folderId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/QueryListResponse'
 */
router.post("/:folderId/queries", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    let { folderId } = req.params as { folderId: string };
    const { name, description, sql, params } =
      (req.body ?? {}) as {
        name?: string;
        description?: string | null;
        sql?: string;
        params?: Record<string, unknown>;
      };

    if (!name || !name.trim() || !sql) {
      return next(new AppError(400, "name and sql are required", "validation_error"));
    }

    if (!folderId || folderId === "root") folderId = await getRootId(userId);

    const folder = await AppDataSource.getRepository(Folder).findOne({
      where: { id: folderId, ownerId: userId },
    });
    if (!folder) return next(new AppError(404, "Folder not found", "not_found"));

    const qRepo = AppDataSource.getRepository(QueryEntity);
    const q = qRepo.create({
      name: name.trim(),
      description: description ? description.trim() : null,
      sql,
      params: params ?? {},
      ownerId: userId,
      folderId: folder.id,
    });
    const saved = await qRepo.save(q);
    return created(res, toQueryDTO(saved));
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});
router.get("/:folderId/queries", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    const { folderId } = req.params as { folderId: string };
    const folder = await AppDataSource.getRepository(Folder).findOne({
      where: { id: folderId, ownerId: userId },
    });
    if (!folder) return next(new AppError(404, "Folder not found", "not_found"));

    const queries = await AppDataSource.getRepository(QueryEntity).find({
      where: { ownerId: userId, folderId },
      order: { createdAt: "DESC" },
    });
    return ok(res, queries.map(toQueryDTO));
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});

/**
 * @openapi
 * /folders/queries:
 *   post:
 *     summary: Create a query directly under virtual root
 *     tags: [Queries]
 *     security: [ { BearerAuth: [] } ]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, sql]
 *             properties:
 *               name: { type: string }
 *               description: { type: string, nullable: true }
 *               sql: { type: string }
 *               params: { type: object }
 *     responses:
 *       201:
 *         description: Query created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/QueryResponse'
 */
router.post("/queries", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    const { name, description, sql, params } =
      (req.body ?? {}) as {
        name?: string;
        description?: string | null;
        sql?: string;
        params?: Record<string, unknown>;
      };
    if (!name || !name.trim() || !sql) {
      return next(new AppError(400, "name and sql are required", "validation_error"));
    }

    const folderId = await getRootId(userId);
    const qRepo = AppDataSource.getRepository(QueryEntity);
    const q = qRepo.create({
      name: name.trim(),
      description: description ? description.trim() : null,
      sql,
      params: params ?? {},
      ownerId: userId,
      folderId,
    });
    const saved = await qRepo.save(q);
    return created(res, toQueryDTO(saved));
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});

/**
 * @openapi
 * /folders/queries/{queryId}:
 *   get:
 *     summary: Get single query by ID
 *     tags: [Queries]
 *     security: [ { BearerAuth: [] } ]
 *     parameters:
 *       - in: path
 *         name: queryId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/QueryResponse'
 *   delete:
 *     summary: Delete query
 *     tags: [Queries]
 *     security: [ { BearerAuth: [] } ]
 *     parameters:
 *       - in: path
 *         name: queryId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       204:
 *         description: Deleted
 */
router.get("/queries/:queryId", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    const { queryId } = req.params as { queryId: string };
    const repo = AppDataSource.getRepository(QueryEntity);
    const q = await repo.findOne({ where: { id: queryId, ownerId: userId } });
    if (!q) return next(new AppError(404, "Query not found", "not_found"));
    return ok(res, toQueryDTO(q));
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});
router.delete("/queries/:queryId", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    const { queryId } = req.params as { queryId: string };
    const repo = AppDataSource.getRepository(QueryEntity);
    const q = await repo.findOne({ where: { id: queryId, ownerId: userId } });
    if (!q) return next(new AppError(404, "Query not found", "not_found"));
    await repo.remove(q);
    return noContent(res);
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});

/**
 * @openapi
 * /folders/queries/{queryId}/move:
 *   put:
 *     summary: Move a query to another folder (use "root" for virtual root)
 *     tags: [Queries]
 *     security: [ { BearerAuth: [] } ]
 *     parameters:
 *       - in: path
 *         name: queryId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [newFolderId]
 *             properties:
 *               newFolderId: { type: string }
 *     responses:
 *       200:
 *         description: Query moved
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/QueryResponse'
 */
router.put("/queries/:queryId/move", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));

    const { queryId } = req.params as { queryId: string };
    let { newFolderId } = (req.body ?? {}) as { newFolderId?: string };
    if (!newFolderId) return next(new AppError(400, "newFolderId is required", "validation_error"));

    if (newFolderId === "root") {
      newFolderId = await getRootId(userId);
    }

    const folder = await AppDataSource.getRepository(Folder).findOne({
      where: { id: newFolderId, ownerId: userId },
    });
    if (!folder) return next(new AppError(404, "Destination folder not found", "not_found"));

    const qRepo = AppDataSource.getRepository(QueryEntity);
    const query = await qRepo.findOne({ where: { id: queryId, ownerId: userId } });
    if (!query) return next(new AppError(404, "Query not found", "not_found"));

    query.folderId = newFolderId;
    const saved = await qRepo.save(query);
    return ok(res, toQueryDTO(saved));
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});

/**
 * @openapi
 * /folders/{folderId}/queries/{queryId}:
 *   put:
 *     summary: Update query in folder
 *     tags: [Queries]
 *     security: [ { BearerAuth: [] } ]
 *     parameters:
 *       - in: path
 *         name: folderId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: queryId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               description: { type: string, nullable: true }
 *               sql: { type: string }
 *               params: { type: object }
 *     responses:
 *       200:
 *         description: Query updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/QueryResponse'
 */
router.put("/:folderId/queries/:queryId", async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.sub;
    if (!userId) return next(new AppError(401, "Unauthorized", "unauthorized"));


    const { folderId, queryId } = req.params as { folderId: string; queryId: string };
    const { name, description, sql, params } =
      (req.body ?? {}) as {
        name?: string;
        description?: string | null;
        sql?: string;
        params?: Record<string, unknown>;
      };

    const folder = await AppDataSource.getRepository(Folder).findOne({
      where: { id: folderId, ownerId: userId },
    });
    if (!folder) return next(new AppError(404, "Folder not found", "not_found"));

    const qRepo = AppDataSource.getRepository(QueryEntity);
    const q = await qRepo.findOne({ where: { id: queryId, ownerId: userId, folderId } });
    if (!q) return next(new AppError(404, "Query not found", "not_found"));

    if (name !== undefined) q.name = name.trim();
    if (description !== undefined) q.description = description ? description.trim() : null;
    if (sql !== undefined) q.sql = sql;
    if (params !== undefined) q.params = params;

    const saved = await qRepo.save(q);
    return ok(res, toQueryDTO(saved));
  } catch (err) {
   if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(400, toMessage(err)));
  }
});

export default router;
