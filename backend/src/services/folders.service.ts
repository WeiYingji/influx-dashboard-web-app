import { DataSource } from "typeorm";
import { Folder } from "../entities/Folder";
import { User } from "../entities/User";
import { AppError } from "../middlewares/error.middleware";


const MAX_NAME = 255; // adjust if your column length differs
export class FoldersService {
  constructor(private ds: DataSource) {}

  private folderRepo = () => this.ds.getRepository(Folder);
  private userRepo = () => this.ds.getRepository(User);

  /** Return the user's root (parent IS NULL). Create it if missing. */
  async getOrCreateRoot(userId: string): Promise<Folder> {
    
    const repo = this.folderRepo();

    // 1) find virtualRoot first（owner_id + is_root）
    const existing = await repo.findOne({
      where: { owner: { id: userId }, isRoot: true },
      relations: ["owner"],
    });
    if (existing) return existing;

    
    const ownerRef = this.userRepo().create({ id: userId }); 
    const draft = repo.create({
      name: "Root",
      owner: ownerRef,
      parent: null,
      sortOrder: 0,
      isRoot: true, 
    });


    try {
      return await repo.save(draft);
    } catch (err) {
      const winner = await repo.findOne({
        where: { owner: { id: userId }, isRoot: true },
        relations: ["owner"],
      });
      if (winner) return winner;
      throw new Error("Failed to create or retrieve virtual root.");
    }

  }


  /** Create a child under parent (ownership enforced). */
  async createChild(userId: string, parentId?: string | null, name?: string): Promise<Folder> {
    const repo = this.folderRepo();
    
    // console.log("userId is ",userId, "parentId is ",parentId)
    // if (parentId === null) {
    //   console.log("parentId is null, ready to search virtual root")
    //     parent = await repo.findOne({
    //   where: {owner: { id: userId }, isRoot:true },
    //   relations: ["owner"]
    // });
    // }

    // console.log("parent is" + parent)

    //  parent = await repo.findOne({
    //   where: { id: parentId, owner: { id: userId } },
    // });
    const pid =
    parentId == null ||
    (typeof parentId === "string" && ["", "null", "undefined"].includes(parentId.trim().toLowerCase()))
      ? null
      : parentId;
    
    const where = pid === null ? { owner: { id: userId }, isRoot: true }
      : { id: pid, owner: { id: userId } };
      const parent = await repo.findOne({ where, relations: ["owner"] });
    console.log("parentId(raw)=", parentId, " → pid=", pid, " parent=", parent);
  
  if (!parent) {
      throw new AppError(
        404,
        pid === null
          ? "Root folder not found for this user."
          : "Parent folder does not exist or is not owned by this user.",
        pid === null ? "ROOT_NOT_FOUND" : "PARENT_NOT_FOUND"
      )
    }
  const trimmedName = (name ?? "New Folder").trim();
  if (!trimmedName) {
    throw new Error("Folder name cannot be empty.");
  }

  if (trimmedName.length > MAX_NAME) {
    throw new Error(`Folder name is too long (max ${MAX_NAME} characters).`);
  }

  const duplicate = await repo.exists({
    where: { owner: { id: userId }, parent: { id: parent.id }, name: trimmedName },
  });
  if (duplicate) {
    throw new AppError(409, `A folder named “${trimmedName}” already exists in this directory.`, "DUPLICATE_FOLDER_NAME");
  }

  //Calculate there are how many subfolders inside virtual root, and put the new folder in the end
    const siblingCount = await repo.count({
      where: { owner: { id: userId }, parent: { id: parent.id } },
    });

    const ownerRef = this.userRepo().create({ id: userId });
    const folder = repo.create({
      name: (name ?? "New Folder").trim(),
      owner: ownerRef,
      parent,
      sortOrder: siblingCount,
    });

    return repo.save(folder);
  }

  /** List direct children of a folder (ownership enforced). */
  async listChildren(userId: string, folderId: string): Promise<Folder[]> {
    
    const repo = this.folderRepo();

    const id =
    folderId == null ||
    (typeof folderId === "string" && ["", "null", "undefined"].includes(folderId.trim().toLowerCase()))
      ? null
      : folderId;

    const where = id === null ? { owner: { id: userId }, isRoot: true }
      : { id: id, owner: { id: userId } };

    const parentExists = await repo.findOne({ where, relations: ["owner"] });

    if (!parentExists) throw new Error("Folder not found or not owned by user");

    return repo.find({
      where: { owner: { id: userId }, parent: { id: folderId } },
      order: { sortOrder: "ASC" },
    });
  }

  /** List direct children of the user's root. */
  async listRootChildren(userId: string): Promise<{ root: Folder; children: Folder[] }> {
    
    const root = await this.getOrCreateRoot(userId);
    const children = await this.folderRepo().find({
      where: { owner: { id: userId }, parent: { id: root.id } },
      order: { sortOrder: "ASC" },
    });
    return { root, children };
  }

  /** Rename a folder (ownership enforced). */
  async rename(userId: string, folderId: string, newName: string): Promise<Folder> {
    const repo = this.folderRepo();

    const folder = await repo.findOne({
      where: { id: folderId, owner: { id: userId } },
    });
    if (!folder) throw new Error("Folder not found or not owned by user");

    const name = (newName ?? "").trim();
    if (!name) throw new Error("Invalid name");

    folder.name = name;
    return repo.save(folder);
  }

  /** Delete a folder (and subtree via FK cascade). Prevents deleting root. */
  async remove(userId: string, folderId: string): Promise<void> {
    const repo = this.folderRepo();

    const folder = await repo.findOne({
      where: { id: folderId, owner: { id: userId } },
      relations: ["parent"],
    });
    if (!folder) throw new Error("Folder not found or not owned by user");
    console.log("folder is ",folder)    
    if (folder.parent === null) {
      throw new Error("Cannot delete root folder");
    }

    await repo.remove(folder);
  }

  /** Move a folder under a new parent (same owner), append to end. */
//  import { AppError } from "../middlewares/error.middleware";
// import { Folder } from "../entities/Folder";

// async move(
//   userId: string,
//   folderId: string,
//   newParentId: string,
//   targetIndex?: number
// ): Promise<Folder> {
//   const repo = this.folderRepo();

//   // 1) Load current folder (with parent) and basic guards
//   const folder = await repo.findOne({
//     where: { id: folderId, owner: { id: userId } },
//     relations: ["parent"],
//   });
//   if (!folder) throw new AppError(404, "Folder not found or not owned by user");
//   if (folder.parent === null) throw new AppError(400, "Cannot move root folder");
//   if (folder.id === newParentId) throw new AppError(400, "Cannot move a folder into itself");

//   const oldParentId = folder.parent.id;
//   const oldIndex = folder.sortOrder;

//   // 2) Load new parent
//   const newParent = await repo.findOne({
//     where: { id: newParentId, owner: { id: userId } },
//     relations: ["parent"],
//   });
//   if (!newParent) throw new AppError(404, "New parent not found or not owned by user");

//   const sameParent = oldParentId === newParent.id;
//   if (sameParent && targetIndex === undefined) {
//     // no change requested and same parent? keep current position
//     return folder;
//   }

//   // 3) Prevent cycles: climb up newParent’s ancestor chain
//   {
//     let cur: Folder | null = newParent;
//     while (cur) {
//       if (cur.id === folder.id) {
//         throw new AppError(400, "Cannot move a folder into its descendant");
//       }
//       cur = cur.parent
//         ? await repo.findOne({
//             where: { id: cur.parent.id, owner: { id: userId } },
//             relations: ["parent"],
//           })
//         : null;
//     }
//   }

//   // 4) Name conflict check in target directory (exclude self)
//   const dupCount = await repo
//     .createQueryBuilder("f")
//     .where(
//       "f.ownerId = :userId AND f.parentId = :pid AND f.name = :name AND f.id <> :id",
//       { userId, pid: newParent.id, name: folder.name, id: folder.id }
//     )
//     .getCount();
//   if (dupCount > 0) {
//     throw new AppError(409, `A folder named “${folder.name}” already exists in the target directory`);
//   }

//   // 5) Clamp targetIndex
//   const destCount = await repo.count({
//     where: { owner: { id: userId }, parent: { id: newParent.id } },
//   });
//   // same parent: valid [0, destCount-1]; cross parent: valid [0, destCount]
//   const maxIndex = sameParent ? Math.max(0, destCount - 1) : destCount;
//   const wantIndex =
//     targetIndex == null || Number.isNaN(targetIndex)
//       ? maxIndex
//       : Math.max(0, Math.min(targetIndex, maxIndex));

//   // 6) Reorder
//   if (sameParent) {
//     if (wantIndex === oldIndex) return folder; // no-op

//     if (wantIndex < oldIndex) {
//       // move up: shift [wantIndex, oldIndex-1] +1
//       await repo
//         .createQueryBuilder()
//         .update(Folder)
//         .set({ sortOrder: () => "sortOrder + 1" })
//         .where(
//           "ownerId = :userId AND parentId = :pid AND sortOrder BETWEEN :a AND :b",
//           { userId, pid: oldParentId, a: wantIndex, b: oldIndex - 1 }
//         )
//         .execute();
//     } else {
//       // move down: shift [oldIndex+1, wantIndex] -1
//       await repo
//         .createQueryBuilder()
//         .update(Folder)
//         .set({ sortOrder: () => "sortOrder - 1" })
//         .where(
//           "ownerId = :userId AND parentId = :pid AND sortOrder BETWEEN :a AND :b",
//           { userId, pid: oldParentId, a: oldIndex + 1, b: wantIndex }
//         )
//         .execute();
//     }
//     folder.sortOrder = wantIndex;
//   } else {
//     // cross-parent: close hole in old parent, make room in new parent
//     await repo
//       .createQueryBuilder()
//       .update(Folder)
//       .set({ sortOrder: () => "sortOrder - 1" })
//       .where(
//         "ownerId = :userId AND parentId = :oldPid AND sortOrder > :oldIdx",
//         { userId, oldPid: oldParentId, oldIdx: oldIndex }
//       )
//       .execute();

//     await repo
//       .createQueryBuilder()
//       .update(Folder)
//       .set({ sortOrder: () => "sortOrder + 1" })
//       .where(
//         "ownerId = :userId AND parentId = :newPid AND sortOrder >= :idx",
//         { userId, newPid: newParent.id, idx: wantIndex }
//       )
//       .execute();

//     folder.parent = newParent;
//     folder.sortOrder = wantIndex;
//   }

//   // 7) Save
//   try {
//     return await repo.save(folder);
//   } catch (e: unknown) {
    
//     throw  new AppError(400,"Unknown Problems");
//   }
// }
  
//   import { AppError } from "../middlewares/error.middleware";
// import { DataSource } from "typeorm";
// import { Folder } from "../entities/Folder";
// import { throwMappedDbError } from "../errors/map-db-error"; // if you have it

  async move(
  userId: string,
  folderId: string,
  newParentId: string,
  targetIndex?: number
): Promise<Folder> {
  const baseRepo = this.folderRepo();

  return baseRepo.manager.transaction(async (tm) => {
    const repo = tm.getRepository(Folder);

    // 1) Load current folder
    const folder = await repo.findOne({
      where: { id: folderId, owner: { id: userId } },
      relations: ["parent"],
    });
    if (!folder) throw new AppError(404, "Folder not found or not owned by user");
    if (folder.parent === null) throw new AppError(400, "Cannot move root folder");
    if (folder.id === newParentId) throw new AppError(400, "Cannot move a folder into itself");

    const oldParentId = folder.parent.id;
    const oldIndex = folder.sortOrder;

    // 2) Load target parent
    const newParent = await repo.findOne({
      where: { id: newParentId, owner: { id: userId } },
      relations: ["parent"],
    });
    if (!newParent) throw new AppError(404, "New parent not found or not owned by user");

    const sameParent = oldParentId === newParent.id;
    if (sameParent && typeof targetIndex !== "number") {
      // same parent & no new position requested → no-op
      return folder;
    }

    // 3) Prevent cycles (walk ancestors of newParent)
    {
      let cur: Folder | null = newParent;
      while (cur) {
        if (cur.id === folder.id) {
          throw new AppError(400, "Cannot move a folder into its descendant");
        }
        cur = cur.parent
          ? await repo.findOne({
              where: { id: cur.parent.id, owner: { id: userId } },
              relations: ["parent"],
            })
          : null;
      }
    }

    // 4) Name conflict in target (exclude self)
    const dup = await repo
      .createQueryBuilder("f")
      .where(
        "f.ownerId = :u AND f.parentId = :p AND f.name = :n AND f.id <> :id",
        { u: userId, p: newParent.id, n: folder.name, id: folder.id }
      )
      .getCount();
    if (dup > 0) {
      throw new AppError(409, `A folder named “${folder.name}” already exists in the target directory`);
    }

    // 5) Clamp targetIndex
    const destCount = await repo.count({
      where: { owner: { id: userId }, parent: { id: newParent.id } },
    });
    // same-parent: [0, destCount-1], cross-parent: [0, destCount]
    const maxIndex = sameParent ? Math.max(0, destCount - 1) : destCount;
    const wantIndex =
      typeof targetIndex === "number"
        ? Math.max(0, Math.min(targetIndex, maxIndex))
        : maxIndex;

    // 6) Reorder & move
    if (sameParent) {
      if (wantIndex !== oldIndex) {
        if (wantIndex < oldIndex) {
          // shift [wantIndex, oldIndex-1] +1
          await repo
            .createQueryBuilder()
            .update(Folder)
            .set({ sortOrder: () => "sortOrder + 1" })
            .where(
              "ownerId = :u AND parentId = :p AND sortOrder BETWEEN :a AND :b",
              { u: userId, p: oldParentId, a: wantIndex, b: oldIndex - 1 }
            )
            .execute();
        } else {
          // shift [oldIndex+1, wantIndex] -1
          await repo
            .createQueryBuilder()
            .update(Folder)
            .set({ sortOrder: () => "sortOrder - 1" })
            .where(
              "ownerId = :u AND parentId = :p AND sortOrder BETWEEN :a AND :b",
              { u: userId, p: oldParentId, a: oldIndex + 1, b: wantIndex }
            )
            .execute();
        }
        folder.sortOrder = wantIndex;
      }
    } else {
      // close hole in old parent
      await repo
        .createQueryBuilder()
        .update(Folder)
        .set({ sortOrder: () => "sortOrder - 1" })
        .where("ownerId = :u AND parentId = :op AND sortOrder > :oi", {
          u: userId,
          op: oldParentId,
          oi: oldIndex,
        })
        .execute();

      // make room in new parent
      await repo
        .createQueryBuilder()
        .update(Folder)
        .set({ sortOrder: () => "sortOrder + 1" })
        .where("ownerId = :u AND parentId = :np AND sortOrder >= :i", {
          u: userId,
          np: newParent.id,
          i: wantIndex,
        })
        .execute();

      folder.parent = newParent;
      folder.sortOrder = wantIndex;
    }

    // 7) Save (let middleware format DB errors)
    return repo.save(folder);
  });
}

}
